import { Page } from 'playwright';
import { Issue } from '../types';
import axios from 'axios';

// Only check same-domain links — external links give too many false positives
// (Akamai, Cloudflare, auth walls all return 403 which is NOT a broken link)
// Treat 403/401/429 as "protected" (skip), only 404/410 = truly broken

export async function checkLinks(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  const base = new URL(pageUrl);

  const links = await page.$$eval('a[href]', (anchors) =>
    anchors
      .map((a) => ({
        href: (a as HTMLAnchorElement).href || '',
        text: ((a as HTMLAnchorElement).innerText || '').trim().substring(0, 80),
      }))
      .filter((l) => !!l.href)
  );

  const checked = new Set<string>();
  let checkedCount = 0;
  const MAX_LINKS_PER_PAGE = 30;

  for (const { href, text } of links) {
    if (checkedCount >= MAX_LINKS_PER_PAGE) break;
    if (
      !href ||
      href.startsWith('mailto:') ||
      href.startsWith('tel:') ||
      href.startsWith('javascript:') ||
      href.includes('#') ||
      checked.has(href)
    ) continue;

    // Only check same-domain links
    try {
      const linkUrl = new URL(href);
      if (linkUrl.hostname !== base.hostname) continue;
    } catch {
      continue;
    }

    checked.add(href);
    checkedCount++;

    try {
      const redirects: string[] = [];
      let currentUrl = href;

      for (let i = 0; i < 10; i++) {
        try {
          const res = await axios.get(currentUrl, {
            maxRedirects: 0,
            timeout: 5000,
            validateStatus: () => true,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
            },
          });

          if (res.status >= 300 && res.status < 400 && res.headers.location) {
            redirects.push(currentUrl);
            const next = res.headers.location;
            currentUrl = next.startsWith('http') ? next : new URL(next, currentUrl).href;
          } else if (res.status === 404 || res.status === 410) {
            // Only flag actual "not found" — ignore 403 (auth/bot block), 429 (rate limit), 5xx (server error)
            issues.push({
              type: 'broken-link',
              severity: 'critical',
              url: pageUrl,
              description: `Broken link (${res.status} Not Found)`,
              detail: `"${text}" → ${href}`,
            });
            break;
          } else {
            // 200, 403, 401, 429, 5xx → not a broken link
            break;
          }
        } catch {
          break;
        }
      }

      if (redirects.length >= 3) {
        issues.push({
          type: 'redirect-chain',
          severity: 'warning',
          url: pageUrl,
          description: `Redirect chain (${redirects.length} hops)`,
          detail: `${href} → ... → ${currentUrl}`,
        });
      }
    } catch {}
  }

  return issues;
}
