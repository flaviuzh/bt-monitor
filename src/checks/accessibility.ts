import { Page } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { Issue } from '../types';

// Rules excluded because they produce high false positives on enterprise/SPA sites:
// - scrollable-region-focusable: triggered by decorative scroll containers
// - region: structural landmark rule, too noisy on complex layouts
// - duplicate-id-aria: often caused by dynamic component rendering, not a real UX issue
// - bypass: skip-nav links, rarely implemented even on good sites
const EXCLUDED_RULES = [
  'scrollable-region-focusable',
  'region',
  'duplicate-id-aria',
  'duplicate-id',
  'bypass',
];

export async function checkAccessibility(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  try {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules(EXCLUDED_RULES)
      .analyze();

    for (const violation of results.violations) {
      // Only report critical and serious — moderate/minor are best-practice suggestions, not real bugs
      if (violation.impact !== 'critical' && violation.impact !== 'serious') continue;

      issues.push({
        type: 'accessibility',
        severity: violation.impact === 'critical' ? 'critical' : 'warning',
        url: pageUrl,
        description: `A11y [${violation.impact}]: ${violation.description}`,
        detail: `${violation.id} — ${violation.nodes.length} element(s). ${violation.helpUrl}`,
      });
    }
  } catch {
    // axe failed silently
  }

  return issues;
}
