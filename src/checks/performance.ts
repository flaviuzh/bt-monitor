import { Browser } from 'playwright';
import { Issue, Config } from '../types';

export async function checkPerformance(
  browser: Browser,
  pageUrl: string,
  config: Config
): Promise<{ loadTimeMs: number; issues: Issue[] }> {
  const issues: Issue[] = [];
  const page = await browser.newPage();

  const start = Date.now();
  try {
    await page.goto(pageUrl, { timeout: config.timeout, waitUntil: 'networkidle' });
  } catch {}
  const loadTimeMs = Date.now() - start;

  if (loadTimeMs > config.slowPageThresholdMs) {
    issues.push({
      type: 'slow-page',
      severity: 'warning',
      url: pageUrl,
      description: `Slow page load: ${loadTimeMs}ms (threshold: ${config.slowPageThresholdMs}ms)`,
      detail: `Load time: ${loadTimeMs}ms`,
    });
  }

  await page.close();
  return { loadTimeMs, issues };
}
