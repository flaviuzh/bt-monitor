import { Page } from 'playwright';
import { Issue } from '../types';

export async function checkForms(page: Page, pageUrl: string): Promise<Issue[]> {
  const issues: Issue[] = [];

  const forms = await page.$$eval('form', (forms) =>
    forms.map((form) => {
      const inputs = Array.from(form.querySelectorAll('input, textarea, select')).filter(
        (el) => (el as HTMLInputElement).type !== 'hidden' && (el as HTMLInputElement).type !== 'submit'
      );
      const labels = Array.from(form.querySelectorAll('label'));
      const inputsWithoutLabel = inputs.filter((input) => {
        const id = (input as HTMLInputElement).id;
        const hasLabelFor = labels.some((l) => l.htmlFor === id);
        const hasWrappingLabel = input.closest('label') !== null;
        return !hasLabelFor && !hasWrappingLabel;
      });

      return {
        action: (form as HTMLFormElement).action,
        method: (form as HTMLFormElement).method || 'GET',
        inputCount: inputs.length,
        unlabeledCount: inputsWithoutLabel.length,
      };
    })
  );

  for (const form of forms) {
    if (form.inputCount === 0) {
      issues.push({
        type: 'form-no-fields',
        severity: 'info',
        url: pageUrl,
        description: 'Form with zero input fields',
        detail: `Action: ${form.action}`,
      });
    }
    if (form.unlabeledCount > 0) {
      issues.push({
        type: 'form-missing-labels',
        severity: 'warning',
        url: pageUrl,
        description: `Form has ${form.unlabeledCount} field(s) without labels`,
        detail: `Action: ${form.action}`,
      });
    }
  }

  return issues;
}
