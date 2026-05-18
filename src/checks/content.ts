import { Page } from 'playwright';
import { Issue } from '../types';

const PLACEHOLDER_PATTERNS = [
  /lorem ipsum/i,
  /dolor sit amet/i,
  /consectetur adipiscing/i,
  /\[placeholder\]/i,
  /\[coming soon\]/i,
  /\[insert text\]/i,
];

export async function checkContent(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  const bodyText = await page.$eval('body', (el) => el.innerText).catch(() => '');

  for (const pattern of PLACEHOLDER_PATTERNS) {
    if (pattern.test(bodyText)) {
      issues.push({
        type: 'placeholder-content',
        severity: 'warning',
        url: pageUrl,
        description: 'Placeholder content detected (lorem ipsum)',
        detail: `Pattern "${pattern.source}" found in page text`,
      });
      break;
    }
  }

  return issues;
}
