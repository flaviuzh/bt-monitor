import { Page } from 'playwright';
import { Issue } from '../types';
import axios from 'axios';

const SENSITIVE_KEYWORDS = [
  'UZ INTERN',
  'CONFIDENTIAL',
  'INTERNAL USE ONLY',
  'CLASIFICAT',
  'RESTRICTED',
  'DO NOT DISTRIBUTE',
  'FOR INTERNAL USE',
];

export async function checkDocuments(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  const docLinks = await page.$$eval('a[href]', (anchors) =>
    anchors
      .map((a) => (a as HTMLAnchorElement).href)
      .filter((href) => typeof href === 'string' && href.match(/\.(pdf|docx|doc|xlsx|txt)$/i))
  );

  for (const docUrl of docLinks) {
    try {
      const response = await axios.get(docUrl, {
        responseType: 'arraybuffer',
        timeout: 10000,
        validateStatus: () => true,
      });

      if (response.status === 200) {
        const text = response.data.toString('utf8', 0, 5000);
        for (const keyword of SENSITIVE_KEYWORDS) {
          if (text.toUpperCase().includes(keyword.toUpperCase())) {
            issues.push({
              type: 'exposed-internal-doc',
              severity: 'critical',
              url: pageUrl,
              description: `Internal document exposed publicly`,
              detail: `${docUrl} — contains "${keyword}"`,
            });
            break;
          }
        }
      }
    } catch {}
  }

  return issues;
}
