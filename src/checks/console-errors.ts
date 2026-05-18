import { Page } from 'playwright';
import { Issue } from '../types';

export async function captureConsoleErrors(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  page.on('pageerror', (error) => {
    issues.push({
      type: 'js-error',
      severity: 'warning',
      url: pageUrl,
      description: 'JavaScript error in console',
      detail: error.message,
    });
  });

  return issues;
}
