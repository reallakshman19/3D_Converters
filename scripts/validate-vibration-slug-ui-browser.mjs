import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve('.');
const ARTIFACT_DIR = resolve(process.env.SLUG_UI_ARTIFACT_DIR ?? 'artifacts/vibration-slug-ui');
const TIMEOUT = 45_000;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startStaticServer() {
  return new Promise((resolvePromise) => {
    const server = http.createServer((req, res) => {
      const cleanPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
      const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/u, '');
      const full = normalize(resolve(ROOT, rel));
      if (!full.startsWith(ROOT) || !existsSync(full) || !statSync(full).isFile()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[extname(full).toLowerCase()] ?? 'application/octet-stream' });
      createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function verifySlugUiFlows(page, receipt) {
  await page.locator('[data-tab="engineering-calculations"]').click();
  await page.locator('[data-family-id="VIB"]').click();
  const vibCountText = await page.locator('.engineering-vibration-count').innerText();
  assert.match(vibCountText, /6 mechanisms · 0 blocked/u);
  await page.locator('[data-calc-id="VIB.SLUG.TIME_HISTORY"]').first().click();
  await page.locator('[data-slug-workspace-host] [data-slug-result]').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('[data-slug-peak]').innerText(), '11.481');
  const svgFonts = await page.locator('[data-slug-workspace-host] svg text').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  assert.equal(svgFonts.every((s) => s >= 14), true, 'All SVG text labels must be >= 14px');
  await page.locator('[data-slug-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '01-slug-revA-long.png') });
  receipt.screenshots.push('01-slug-revA-long.png');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-slug-action="export-csv"]').click()]);
  assert.equal(dl.suggestedFilename(), 'caesar-slug-time-history.csv');
  receipt.steps.push({ id: 'SLUG-UI-01', name: 'VIB landing shows 0 blocked; Rev A Long Slug peak=11.481 kN & CSV export', status: 'PASS' });
  await page.locator('[data-slug-preset="rev-a-short"]').click();
  const shortDlf = Number(await page.locator('[data-slug-dlf]').innerText());
  assert(shortDlf > 0.2 && shortDlf < 1.0, `Short slug should be impulsive <1.0, got ${shortDlf}`);
  await page.locator('[data-slug-preset="ithaca-78"]').click();
  assert.equal(await page.locator('[data-slug-peak]').innerText(), '87.189');
  await page.locator('[data-slug-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '02-slug-ithaca-elbow.png') });
  receipt.screenshots.push('02-slug-ithaca-elbow.png');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 2, `Horizontal overflow: ${overflow}px`);
  receipt.steps.push({ id: 'SLUG-UI-02', name: 'Short Slug impulsive DLF & ITHACA 78 deg single elbow verified', status: 'PASS', overflow });
}

async function runAudit() {
  await mkdir(ARTIFACT_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const consoleErrors = []; const httpErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('response', (res) => { if (res.status() >= 400) httpErrors.push(`${res.status()} ${res.url()}`); });
  const receipt = { generatedAt: new Date().toISOString(), baseUrl, steps: [], screenshots: [] };
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await verifySlugUiFlows(page, receipt);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(httpErrors, [], `HTTP errors: ${httpErrors.join('; ')}`);
    await writeFile(resolve(ARTIFACT_DIR, 'slug-ui-audit.json'), JSON.stringify(receipt, null, 2));
    console.log('SLUG BROWSER UI AUDIT: PASS', receipt.steps.length, 'steps');
  } finally {
    await browser.close(); server.close();
  }
}

runAudit().catch((err) => { console.error(err); process.exitCode = 1; });
