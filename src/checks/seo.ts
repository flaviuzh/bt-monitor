import { Page } from 'playwright';
import { Issue } from '../types';

export async function checkSEO(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  const metaDescription = await page.$eval(
    'meta[name="description"]',
    (el) => el.getAttribute('content'),
  ).catch(() => null);

  if (!metaDescription) {
    issues.push({
      type: 'seo-missing-meta',
      severity: 'warning',
      url: pageUrl,
      description: 'Missing <meta name="description">',
      detail: 'SEO: No meta description found on this page',
    });
  }

  const title = await page.title();
  if (!title || title.trim() === '') {
    issues.push({
      type: 'seo-missing-title',
      severity: 'warning',
      url: pageUrl,
      description: 'Missing <title> tag',
      detail: 'SEO: Page has no title',
    });
  }

  return issues;
}
