import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve('.');
const ARTIFACT_DIR = resolve(process.env.SURGE_UI_ARTIFACT_DIR ?? 'artifacts/vibration-surge-ui');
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

async function verifySurgeUiFlows(page, receipt) {
  await page.locator('[data-tab="engineering-calculations"]').click();
  await page.locator('[data-family-id="VIB"]').click();
  await page.locator('[data-calc-id="VIB.SURGE.MOMENTUM"]').first().click();
  await page.locator('[data-surge-workspace-host] [data-t28-result]').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('[data-t28-lof]').innerText(), '0.0577');
  await page.locator('[data-surge-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '01-surge-eit-line12.png') });
  receipt.screenshots.push('01-surge-eit-line12.png');
  receipt.steps.push({ id: 'T28-UI-01', name: 'Open VIB.SURGE.MOMENTUM and verify .eit Line 12 replay LOF=0.0577', status: 'PASS' });
  await page.locator('[data-t28-preset="eit-line-7"]').click();
  assert.equal(await page.locator('[data-t28-lof]').innerText(), '3.7703');
  await page.locator('[data-t28-preset="eit-line-8"]').click();
  assert.equal(await page.locator('[data-t28-lof]').innerText(), '1.7740');
  await page.locator('[data-t28-preset="ks-case-7"]').click();
  assert.equal(await page.locator('[data-t28-lof]').innerText(), '35.7937');
  const svgFonts = await page.locator('[data-surge-workspace-host] svg text').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  assert.equal(svgFonts.every((s) => s >= 14), true, 'All SVG text labels must be >= 14px');
  await page.locator('[data-surge-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '02-surge-ks-case7.png') });
  receipt.screenshots.push('02-surge-ks-case7.png');
  await page.locator('[data-t28-input="operationCase"]').selectOption('DRY_GAS_CLOSURE');
  assert.equal(await page.locator('[data-t28-lof]').innerText(), '0.0000');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-t28-action="export-json"]').click()]);
  assert.equal(dl.suggestedFilename(), 'surge-t28-screening.json');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 2, `Horizontal overflow: ${overflow}px`);
  receipt.steps.push({ id: 'T28-UI-02', name: 'Switch all 4 scenarios, .eit L7/L8, KS-0090 Case VII, Dry Gas Closure, and JSON export', status: 'PASS', overflow });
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
    await verifySurgeUiFlows(page, receipt);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(httpErrors, [], `HTTP errors: ${httpErrors.join('; ')}`);
    await writeFile(resolve(ARTIFACT_DIR, 'surge-ui-audit.json'), JSON.stringify(receipt, null, 2));
    console.log('SURGE BROWSER UI AUDIT: PASS', receipt.steps.length, 'steps');
  } finally {
    await browser.close(); server.close();
  }
}

runAudit().catch((err) => { console.error(err); process.exitCode = 1; });
