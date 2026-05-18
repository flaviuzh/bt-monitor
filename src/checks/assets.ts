import { Page } from 'playwright';
import { Issue } from '../types';

export async function checkAssets(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  // Broken images
  const images = await page.$$eval('img', (imgs) =>
    imgs.map((img) => ({
      src: (img as HTMLImageElement).src,
      alt: (img as HTMLImageElement).alt,
      naturalWidth: (img as HTMLImageElement).naturalWidth,
      complete: (img as HTMLImageElement).complete,
      displayNone: (img as HTMLImageElement).style.display === 'none',
    }))
  );

  for (const img of images) {
    if (!img.src) continue;
    if (img.complete && img.naturalWidth === 0) {
      issues.push({
        type: 'broken-image',
        severity: 'warning',
        url: pageUrl,
        description: 'Broken image (failed to load)',
        detail: img.src,
      });
    }
    if (img.displayNone) {
      issues.push({
        type: 'hidden-image',
        severity: 'info',
        url: pageUrl,
        description: 'Image hidden with display:none',
        detail: img.src,
      });
    }
  }

  // Mixed content: HTTP scripts on HTTPS page
  if (pageUrl.startsWith('https://')) {
    const scripts = await page.$$eval('script[src]', (scripts) =>
      scripts.map((s) => (s as HTMLScriptElement).src)
    );
    for (const src of scripts) {
      if (src.startsWith('http://')) {
        issues.push({
          type: 'mixed-content',
          severity: 'critical',
          url: pageUrl,
          description: 'Mixed content: HTTP script on HTTPS page',
          detail: src,
        });
      }
    }
  }

  return issues;
}
