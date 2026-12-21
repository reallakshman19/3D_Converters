import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve('.');
const ARTIFACT_DIR = resolve(process.env.CAVITATION_UI_ARTIFACT_DIR ?? 'artifacts/vibration-cavitation-ui');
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

async function verifyCavitationPresets(page, receipt) {
  await page.locator('[data-tab="engineering-calculations"]').click();
  await page.locator('[data-family-id="VIB"]').click();
  await page.locator('[data-calc-id="VIB.CAVITATION.FLASHING"]').first().click();
  await page.locator('[data-cavitation-workspace-host] [data-t29-result]').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('[data-t29-regime]').innerText(), 'NO_CAVITATION_OR_FLASHING');
  assert.equal(await page.locator('[data-t29-lof]').innerText(), '0.0');
  receipt.steps.push({ id: 'T29-UI-01', name: 'Open VIB.CAVITATION.FLASHING and verify .eit Line 12 replay LOF=0.0', status: 'PASS' });
  await page.locator('[data-t29-preset="cavitation-07"]').click();
  assert.equal(await page.locator('[data-t29-regime]').innerText(), 'CAVITATION');
  assert.equal(await page.locator('[data-t29-lof]').innerText(), '0.7');
  const svgTexts = await page.locator('[data-cavitation-workspace-host] svg text').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
  assert.equal(svgTexts.every((s) => s >= 14), true, 'All SVG text labels must be >= 14px');
  await page.locator('[data-cavitation-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '01-cavitation-07.png') });
  receipt.screenshots.push('01-cavitation-07.png');
  receipt.steps.push({ id: 'T29-UI-02', name: 'Cavitation LOF=0.7 preset & SVG >=14px verified', status: 'PASS' });
}

async function verifyFlashingAndGaugeGuard(page, receipt) {
  await page.locator('[data-t29-preset="flashing-10"]').click();
  assert.equal(await page.locator('[data-t29-regime]').innerText(), 'FLASHING');
  assert.equal(await page.locator('[data-t29-lof]').innerText(), '1.0');
  await page.locator('[data-cavitation-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '02-flashing-10.png') });
  receipt.screenshots.push('02-flashing-10.png');
  await page.locator('[data-t29-preset="restriction-flashing"]').click();
  assert.equal(await page.locator('[data-t29-regime]').innerText(), 'FLASHING');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-t29-action="export-json"]').click()]);
  assert.equal(dl.suggestedFilename(), 'cavitation-t29-screening.json');
  receipt.steps.push({ id: 'T29-UI-03', name: 'Flashing LOF=1.0, restriction path, and JSON export', status: 'PASS' });
  await page.locator('[data-t29-input="pressureUnit"]').selectOption('barg');
  await page.locator('[data-t29-input="atmosphericPressure"]').fill('0');
  await page.locator('[data-t29-action="run"]').click();
  await page.locator('[data-t29-error]').waitFor({ state: 'visible', timeout: TIMEOUT });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 2, `Horizontal overflow: ${overflow}px`);
  receipt.steps.push({ id: 'T29-UI-04', name: 'Gauge without atmospheric reference fails closed & overflow <= 2px', status: 'PASS', overflow });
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
    await verifyCavitationPresets(page, receipt);
    await verifyFlashingAndGaugeGuard(page, receipt);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(httpErrors, [], `HTTP errors: ${httpErrors.join('; ')}`);
    await writeFile(resolve(ARTIFACT_DIR, 'cavitation-ui-audit.json'), JSON.stringify(receipt, null, 2));
    console.log('CAVITATION BROWSER UI AUDIT: PASS', receipt.steps.length, 'steps');
  } finally {
    await browser.close(); server.close();
  }
}

runAudit().catch((err) => { console.error(err); process.exitCode = 1; });
