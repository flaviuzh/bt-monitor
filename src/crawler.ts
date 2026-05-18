import { chromium } from 'playwright';
import { Config } from './types';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchSitemapUrls(config: Config): Promise<string[]> {
  const base = new URL(config.baseUrl);
  const sitemapCandidates = [
    `${base.origin}/sitemap.xml`,
    `${base.origin}/sitemap_index.xml`,
    `${base.origin}/sitemap/sitemap.xml`,
  ];

  const browser = await chromium.launch({
    headless: !config.headed,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'],
  });
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    locale: 'ro-RO',
    timezoneId: 'Europe/Bucharest',
    extraHTTPHeaders: { 'Accept-Language': 'ro-RO,ro;q=0.9,en-US;q=0.8' },
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  const page = await context.newPage();
  const urls: string[] = [];

  for (const sitemapUrl of sitemapCandidates) {
    try {
      const response = await page.goto(sitemapUrl, {
        timeout: config.timeout,
        waitUntil: 'domcontentloaded',
      });

      if (!response || response.status() !== 200) continue;

      const content = await page.content();

      // Check if it's a sitemap index (points to other sitemaps)
      const sitemapIndexMatches = [...content.matchAll(/<loc>(.*?)<\/loc>/g)]
        .map((m) => m[1].trim())
        .filter((u) => u.endsWith('.xml'));

      if (sitemapIndexMatches.length > 0) {
        console.log(`   Found sitemap index with ${sitemapIndexMatches.length} sub-sitemaps`);
        // Fetch each sub-sitemap (limit to first 5)
        for (const subSitemap of sitemapIndexMatches.slice(0, 5)) {
          try {
            await page.goto(subSitemap, { timeout: config.timeout, waitUntil: 'networkidle' });
            const subContent = await page.content();
            const subUrls = [...subContent.matchAll(/<loc>(.*?)<\/loc>/g)]
              .map((m) => m[1].trim())
              .filter((u) => !u.endsWith('.xml') && u.includes(base.hostname));
            urls.push(...subUrls);
          } catch {}
        }
        break;
      }

      // Regular sitemap
      const pageUrls = [...content.matchAll(/<loc>(.*?)<\/loc>/g)]
        .map((m) => m[1].trim())
        .filter((u) => u.includes(base.hostname));

      if (pageUrls.length > 0) {
        console.log(`   Found sitemap at ${sitemapUrl} with ${pageUrls.length} URLs`);
        urls.push(...pageUrls);
        break;
      }
    } catch {}
  }

  await browser.close();
  return [...new Set(urls)].slice(0, config.maxPages);
}

async function crawlFallback(config: Config): Promise<string[]> {
  const visited = new Set<string>();
  const queue: string[] = [config.baseUrl];
  const found: string[] = [];
  const base = new URL(config.baseUrl);

  const browser = await chromium.launch({
    headless: !config.headed,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'],
  });
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    locale: 'ro-RO',
    timezoneId: 'Europe/Bucharest',
    viewport: { width: 1280, height: 800 },
    extraHTTPHeaders: { 'Accept-Language': 'ro-RO,ro;q=0.9,en-US;q=0.8' },
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  const page = await context.newPage();

  while (queue.length > 0 && found.length < config.maxPages) {
    const url = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);

    try {
      const response = await page.goto(url, { timeout: config.timeout, waitUntil: 'networkidle' });
      if (!response || response.status() >= 400) continue;

      await sleep(500);
      found.push(url);
      console.log(`   Discovered: ${url.replace(config.baseUrl, '') || '/'}`);

      const links = await page.$$eval('a[href]', (anchors) =>
        anchors.map((a) => (a as HTMLAnchorElement).href)
      );

      for (const link of links) {
        try {
          const linkUrl = new URL(link);
          if (
            linkUrl.hostname === base.hostname &&
            !visited.has(linkUrl.href) &&
            !linkUrl.href.includes('#') &&
            !linkUrl.pathname.match(/\.(pdf|docx|png|jpg|jpeg|gif|svg|ico|css|js|woff|woff2)$/i)
          ) {
            queue.push(linkUrl.origin + linkUrl.pathname);
          }
        } catch {}
      }
    } catch {}
  }

  await browser.close();
  return [...new Set(found)];
}

export async function crawlPages(config: Config): Promise<string[]> {
  // Try sitemap first
  console.log('   Trying sitemap...');
  const sitemapUrls = await fetchSitemapUrls(config);

  if (sitemapUrls.length > 0) {
    const validUrls = sitemapUrls.filter((u) => {
      try { return new URL(u).hostname.length > 0; } catch { return false; }
    });
    console.log(`   ✅ Got ${validUrls.length} valid URLs from sitemap`);
    return validUrls;
  }

  // Fall back to BFS crawl
  console.log('   No sitemap found, falling back to crawl...');
  return crawlFallback(config);
}
