import * as fs from 'fs';
import * as path from 'path';
import { MonitorResult, Issue } from './types';

function severityColor(severity: string): string {
  if (severity === 'critical') return '#dc2626';
  if (severity === 'warning') return '#d97706';
  return '#6b7280';
}

function severityBg(severity: string): string {
  if (severity === 'critical') return '#fef2f2';
  if (severity === 'warning') return '#fffbeb';
  return '#f9fafb';
}

function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce((acc, item) => {
    const k = key(item);
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {} as Record<string, T[]>);
}

export function generateReport(result: MonitorResult, outputPath: string): void {
  const grouped = groupBy(result.issues, (i) => i.type);
  const byPage = groupBy(result.issues, (i) => i.url);

  const typeLabels: Record<string, string> = {
    'broken-link': '🔗 Broken Links',
    'redirect-chain': '↪️ Redirect Chains',
    'slow-page': '⏱️ Slow Pages',
    'broken-image': '🖼️ Broken Images',
    'hidden-image': '👁️ Hidden Images',
    'mixed-content': '🔓 Mixed Content',
    'accessibility': '♿ Accessibility',
    'seo-missing-meta': '🔍 SEO Issues',
    'seo-missing-title': '🔍 SEO Issues',
    'js-error': '⚠️ JavaScript Errors',
    'exposed-internal-doc': '📄 Exposed Documents',
    'placeholder-content': '📝 Placeholder Content',
    'form-missing-labels': '📋 Form Issues',
    'form-no-fields': '📋 Form Issues',
  };

  const issueRows = result.issues
    .map(
      (issue) => `
    <tr style="background:${severityBg(issue.severity)}">
      <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb">
        <span style="background:${severityColor(issue.severity)};color:white;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:bold">
          ${issue.severity.toUpperCase()}
        </span>
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px">${typeLabels[issue.type] || issue.type}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:12px;color:#6b7280">
        <a href="${issue.url}" style="color:#2563eb">${issue.url.replace(result.baseUrl, '')|| '/'}</a>
      </td>
      <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px">${issue.description}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:11px;color:#6b7280;max-width:300px;word-break:break-all">${issue.detail || ''}</td>
    </tr>`
    )
    .join('');

  const summaryCards = Object.entries(grouped)
    .map(([type, issues]) => `
    <div style="background:white;border-radius:8px;padding:16px;box-shadow:0 1px 3px rgba(0,0,0,0.1);min-width:160px">
      <div style="font-size:24px;font-weight:bold;color:#111">${issues.length}</div>
      <div style="font-size:13px;color:#6b7280;margin-top:4px">${typeLabels[type] || type}</div>
    </div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>BT Monitor Report — ${result.scannedAt}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 0; background: #f3f4f6; color: #111; }
    .header { background: #003d7a; color: white; padding: 32px 40px; }
    .header h1 { margin: 0; font-size: 24px; }
    .header p { margin: 8px 0 0; color: #93c5fd; font-size: 14px; }
    .container { max-width: 1200px; margin: 0 auto; padding: 32px 40px; }
    table { width: 100%; border-collapse: collapse; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    th { background: #003d7a; color: white; padding: 10px 12px; text-align: left; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
    .score { font-size: 48px; font-weight: bold; }
    .score.good { color: #16a34a; }
    .score.warn { color: #d97706; }
    .score.bad { color: #dc2626; }
  </style>
</head>
<body>
  <div class="header">
    <h1>🏦 BT Monitor — Site Health Report</h1>
    <p>Target: <strong>${result.baseUrl}</strong> &nbsp;·&nbsp; Scanned: ${result.scannedAt} &nbsp;·&nbsp; Pages: ${result.pagesScanned}</p>
  </div>
  <div class="container">
    <!-- Health Score -->
    <div style="background:white;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,0.1);margin-bottom:24px;display:flex;align-items:center;gap:32px">
      <div>
        <div class="score ${result.healthScore >= 80 ? 'good' : result.healthScore >= 50 ? 'warn' : 'bad'}">${result.healthScore}</div>
        <div style="color:#6b7280;font-size:14px">Health Score / 100</div>
      </div>
      <div style="display:flex;gap:24px">
        <div><span style="font-size:28px;font-weight:bold;color:#dc2626">${result.criticalCount}</span><br><span style="font-size:12px;color:#6b7280">Critical</span></div>
        <div><span style="font-size:28px;font-weight:bold;color:#d97706">${result.warningCount}</span><br><span style="font-size:12px;color:#6b7280">Warnings</span></div>
        <div><span style="font-size:28px;font-weight:bold;color:#111">${result.totalIssues}</span><br><span style="font-size:12px;color:#6b7280">Total Issues</span></div>
        <div><span style="font-size:28px;font-weight:bold;color:#111">${result.pagesScanned}</span><br><span style="font-size:12px;color:#6b7280">Pages Scanned</span></div>
      </div>
    </div>

    <!-- Summary cards -->
    <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:24px">
      ${summaryCards}
    </div>

    <!-- Issues table -->
    <h2 style="font-size:18px;font-weight:600;margin:0 0 12px">All Issues</h2>
    <table>
      <thead>
        <tr>
          <th>Severity</th>
          <th>Category</th>
          <th>Page</th>
          <th>Issue</th>
          <th>Detail</th>
        </tr>
      </thead>
      <tbody>
        ${issueRows || '<tr><td colspan="5" style="padding:24px;text-align:center;color:#16a34a;font-weight:bold">✅ No issues found!</td></tr>'}
      </tbody>
    </table>
  </div>
</body>
</html>`;

  fs.writeFileSync(outputPath, html, 'utf8');
  console.log(`\n📊 Report saved to: ${outputPath}`);
}
