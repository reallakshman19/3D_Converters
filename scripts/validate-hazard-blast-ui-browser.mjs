import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve('.');
const ARTIFACT_DIR = resolve(process.env.BLAST_UI_ARTIFACT_DIR ?? 'artifacts/hazard-blast-ui');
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

async function runBlastSteps(page, receipt) {
  await page.locator('[data-tab="engineering-calculations"]').click();
  await page.locator('[data-family-id="HAZARD"]').click();
  await page.locator('[data-calc-id="HAZARD.BLAST.SCREENING"]').first().click();
  await page.locator('[data-blast-workspace-host] [data-blast-custody="PROJECT_INPUT_REQUIRED"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  await page.locator('[data-blast-action="run"]').click();
  await page.locator('[data-blast-error]').waitFor({ state: 'visible', timeout: TIMEOUT });
  receipt.steps.push({ id: 'BLAST-UI-01', name: 'Open HAZARD.BLAST.SCREENING and verify fail-closed blank custody', status: 'PASS' });
  await page.locator('[data-blast-param="sampleSelect"]').selectOption('SAMPLE_TNO_MULTI_ENERGY_CURVE5');
  await page.locator('[data-blast-action="load-sample"]').click();
  await page.locator('[data-blast-custody="BENCHMARK_OR_SAMPLE_ONLY"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('[data-blast-governing]').innerText(), 'TNO-R25m');
  const svgTexts = await page.locator('[data-blast-workspace-host] svg text').evaluateAll((els) => els.map((el) => ({ text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize) })));
  assert.equal(svgTexts.every((item) => item.size >= 14), true, 'All SVG text labels must be >= 14px');
  assert.equal(svgTexts.some((item) => item.text.includes('95.31')), true, 'SVG must display active governing P_equiv');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 2, `Horizontal overflow too large: ${overflow}px`);
  await page.locator('[data-blast-workspace-host] svg').scrollIntoViewIfNeeded();
  await page.locator('[data-blast-workspace-host]').screenshot({ path: resolve(ARTIFACT_DIR, '01-blast-tno-sample.png') });
  receipt.screenshots.push('01-blast-tno-sample.png');
  receipt.steps.push({ id: 'BLAST-UI-02', name: 'Load TNO Curve 5 sample, verify custody & SVG typography >=14px', status: 'PASS', overflow });
}

async function runBlastFpf1AndCustom(page, receipt) {
  await page.locator('[data-blast-param="sampleSelect"]').selectOption('SAMPLE_FPF1_HC009_BENCHMARK');
  await page.locator('[data-blast-action="load-sample"]').click();
  assert.equal(await page.locator('[data-blast-governing]').innerText(), 'Z-05');
  assert.equal(await page.locator('[data-blast-max-peq]').innerText(), '27.500');
  assert.equal(await page.locator('[data-blast-max-cw]').innerText(), '2.7500');
  await page.locator('[data-blast-param="pipeOutsideDiameterMm"]').fill('168.3');
  await page.locator('[data-blast-action="run"]').click();
  assert.equal(await page.locator('[data-blast-governing]').innerText(), 'Z-04');
  assert.equal(await page.locator('[data-blast-max-peq]').innerText(), '8.750');
  assert.equal(await page.locator('[data-blast-max-cw]').innerText(), '0.8750');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-blast-action="export-csv"]').click()]);
  assert.equal(dl.suggestedFilename(), 'caesar-wind-shape-factors.csv');
  receipt.steps.push({ id: 'BLAST-UI-03', name: 'FPF1-HC-009 OD >=300mm vs <300mm switching & CAESAR CSV export', status: 'PASS' });
  await page.locator('[data-blast-action="add-zone"]').click();
  const rowIdx = await page.locator('[data-blast-row]').evaluateAll((els) => Math.max(...els.map((e) => Number(e.dataset.blastRow))));
  await page.locator(`[data-blast-row="${rowIdx}"][data-field="overpressureBar"]`).fill('0.20');
  await page.locator('[data-blast-action="run"]').click();
  await page.locator('[data-blast-custody="PROJECT_SUPPLIED_DATA"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  await page.screenshot({ path: resolve(ARTIFACT_DIR, '02-blast-project-custom.png'), fullPage: true });
  receipt.screenshots.push('02-blast-project-custom.png');
  receipt.steps.push({ id: 'BLAST-UI-04', name: 'Edit zone flips custody from sample to PROJECT_SUPPLIED_DATA', status: 'PASS' });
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
    await runBlastSteps(page, receipt);
    await runBlastFpf1AndCustom(page, receipt);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(httpErrors, [], `HTTP errors: ${httpErrors.join('; ')}`);
    await writeFile(resolve(ARTIFACT_DIR, 'blast-ui-audit.json'), JSON.stringify(receipt, null, 2));
    console.log('BLAST BROWSER UI AUDIT: PASS', receipt.steps.length, 'steps');
  } finally {
    await browser.close(); server.close();
  }
}

runAudit().catch((err) => { console.error(err); process.exitCode = 1; });
