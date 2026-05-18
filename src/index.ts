import { chromium } from 'playwright';
import { crawlPages } from './crawler';
import { checkLinks } from './checks/links';
import { checkAssets } from './checks/assets';
import { checkPerformance } from './checks/performance';
import { checkAccessibility } from './checks/accessibility';
import { checkSEO } from './checks/seo';
import { captureConsoleErrors } from './checks/console-errors';
import { checkDocuments } from './checks/documents';
import { checkContent } from './checks/content';
import { checkForms } from './checks/forms';
import { generateReport } from './report';
import { Config, Issue, MonitorResult, PageResult } from './types';
import * as path from 'path';

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith('--url='))?.split('=')[1];
const baseUrl = urlArg || 'http://localhost:3000';
const headed = args.includes('--headed');

const config: Config = {
  baseUrl,
  slowPageThresholdMs: 3000,
  redirectChainThreshold: 2,
  maxPages: 50,
  timeout: 15000,
  headed,
};

async function main() {
  console.log(`\n🔍 BT Monitor starting...`);
  console.log(`📌 Target: ${config.baseUrl}`);
  console.log(`⚙️  Slow threshold: ${config.slowPageThresholdMs}ms\n`);

  // Step 1: Crawl pages
  console.log('🕷️  Crawling pages...');
  const pages = await crawlPages(config);
  console.log(`   Found ${pages.length} pages\n`);

  const allIssues: Issue[] = [];
  const pageResults: PageResult[] = [];

  const browser = await chromium.launch({ headless: !config.headed });

  // Reuse one browser context so cookies/cache persist across pages (faster, more realistic)
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    locale: 'ro-RO',
    timezoneId: 'Europe/Bucharest',
    viewport: { width: 1280, height: 800 },
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  // Cookie consent selectors
  const COOKIE_SELECTORS = [
    '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
    '#onetrust-accept-btn-handler',
    'button:has-text("Acceptă")',
    'button:has-text("Accept all")',
    'button:has-text("De acord")',
    'button[id*="accept"]',
  ];

  let cookiesAccepted = false;

  async function dismissCookies(page: any) {
    if (cookiesAccepted) return;
    for (const selector of COOKIE_SELECTORS) {
      try {
        const btn = await page.$(selector);
        if (btn) {
          await btn.click();
          await page.waitForTimeout(300);
          cookiesAccepted = true;
          console.log(`   🍪 Cookie popup dismissed (won't appear again)`);
          return;
        }
      } catch {}
    }
  }

  // Step 2: Check each page
  for (let i = 0; i < pages.length; i++) {
    const pageUrl = pages[i];
    console.log(`\n🔎 [${i + 1}/${pages.length}] ${pageUrl.replace(config.baseUrl, '') || '/'}`);
    const pageIssues: Issue[] = [];

    // Reuse context, just navigate the same page
    const page = await context.newPage();

    // Setup console error capture before navigation
    const consoleIssues: Issue[] = [];
    page.on('pageerror', (error: Error) => {
      consoleIssues.push({
        type: 'js-error',
        severity: 'warning',
        url: pageUrl,
        description: 'JavaScript error in console',
        detail: error.message,
      });
    });

    const start = Date.now();
    try {
      console.log(`   ⏳ Loading...`);
      await page.goto(pageUrl, { timeout: config.timeout, waitUntil: 'domcontentloaded' });
      await dismissCookies(page);
      console.log(`   ✓ Loaded`);
    } catch (e: any) {
      if (e.message?.includes('timeout')) {
        console.log(`   ⚠️  Timeout!`);
        pageIssues.push({
          type: 'slow-page',
          severity: 'warning',
          url: pageUrl,
          description: `Page timed out after ${config.timeout}ms`,
          detail: `Timeout: ${config.timeout}ms`,
        });
      }
    }
    const loadTimeMs = Date.now() - start;

    if (loadTimeMs > config.slowPageThresholdMs && loadTimeMs < config.timeout) {
      pageIssues.push({
        type: 'slow-page',
        severity: 'warning',
        url: pageUrl,
        description: `Slow page: ${loadTimeMs}ms (threshold: ${config.slowPageThresholdMs}ms)`,
        detail: `Load time: ${loadTimeMs}ms`,
      });
    }

    // Run all checks
    const [linkIssues, assetIssues, a11yIssues, seoIssues, docIssues, contentIssues, formIssues] =
      await Promise.all([
        checkLinks(page, pageUrl),
        checkAssets(page, pageUrl),
        checkAccessibility(page, pageUrl),
        checkSEO(page, pageUrl),
        checkDocuments(page, pageUrl),
        checkContent(page, pageUrl),
        checkForms(page, pageUrl),
      ]);

    pageIssues.push(...linkIssues, ...assetIssues, ...a11yIssues, ...seoIssues, ...docIssues, ...contentIssues, ...formIssues, ...consoleIssues);

    await page.close();

    pageResults.push({ url: pageUrl, statusCode: 200, loadTimeMs, issues: pageIssues });
    allIssues.push(...pageIssues);

    const counts = { c: pageIssues.filter(i => i.severity === 'critical').length, w: pageIssues.filter(i => i.severity === 'warning').length };
    console.log(`   ⏱️  ${loadTimeMs}ms — 🔴 ${counts.c} critical  🟡 ${counts.w} warnings`);
  }

  await context.close();
  await browser.close();

  // Step 3: Calculate health score
  const criticalCount = allIssues.filter((i) => i.severity === 'critical').length;
  const warningCount = allIssues.filter((i) => i.severity === 'warning').length;
  const healthScore = Math.max(0, 100 - criticalCount * 10 - warningCount * 3);

  const result: MonitorResult = {
    baseUrl: config.baseUrl,
    scannedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
    pagesScanned: pages.length,
    totalIssues: allIssues.length,
    criticalCount,
    warningCount,
    healthScore,
    pages: pageResults,
    issues: allIssues,
  };

  // Step 4: Generate report
  const reportPath = path.join(process.cwd(), `report-${Date.now()}.html`);
  generateReport(result, reportPath);

  console.log(`\n✅ Scan complete!`);
  console.log(`   Health Score: ${healthScore}/100`);
  console.log(`   Critical: ${criticalCount} | Warnings: ${warningCount} | Total: ${allIssues.length}`);
  console.log(`   Report: ${reportPath}\n`);
}

main().catch(console.error);
