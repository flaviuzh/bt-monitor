# BT Monitor

Automated web monitoring tool. Detects broken links, slow pages, accessibility issues, exposed documents, JS errors, and more.

## Install

```bash
npm install
npx playwright install chromium
```

## Run

```bash
# Against test bench
npm run monitor -- --url=https://bt-test-bench-production.up.railway.app

# Against local dev
npm run monitor -- --url=http://localhost:3000

# Against bt.ro
npm run monitor -- --url=https://www.bt.ro
```

Opens `report-[timestamp].html` with all issues found.

## What it checks

- Broken links (404, redirect chains)
- Slow pages (>3000ms)
- Broken/hidden images
- Mixed content (HTTP on HTTPS)
- Accessibility (WCAG 2.0 AA via axe-core)
- Missing meta descriptions (SEO)
- JavaScript console errors
- Exposed internal documents (PDF/DOCX with sensitive keywords)
- Placeholder content (lorem ipsum)
- Form label issues
