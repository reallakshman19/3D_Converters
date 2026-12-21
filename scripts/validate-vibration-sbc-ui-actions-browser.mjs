import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, normalize, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve('.');
const ARTIFACT_DIR = resolve(process.env.VIBRATION_FREEZE_ARTIFACT_DIR ?? 'artifacts/vibration-production-freeze');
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

async function click(locator) {
  await locator.waitFor({ state: 'visible', timeout: TIMEOUT });
  await locator.scrollIntoViewIfNeeded({ timeout: TIMEOUT });
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'clicked control must have non-zero bounding box');
  await locator.click({ timeout: TIMEOUT });
}

async function setValue(locator, value) {
  await locator.waitFor({ state: 'visible', timeout: TIMEOUT });
  await locator.scrollIntoViewIfNeeded({ timeout: TIMEOUT });
  const tag = await locator.evaluate((el) => el.tagName);
  if (tag === 'SELECT') { await locator.selectOption(String(value)); return; }
  await locator.fill(String(value));
  await locator.dispatchEvent('change');
}

async function shot(page, filename) {
  await page.screenshot({ path: resolve(ARTIFACT_DIR, filename), fullPage: true });
  return filename;
}

async function openPromotedSbcConsole(page, baseUrl, receipt) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
  await click(page.locator('[data-tab="engineering-calculations"]'));
  await click(page.locator('[data-family-id="VIB"]'));
  await click(page.locator('[data-calc-id="VIB.SBC.SMALL_BORE"]').first());
  await page.locator('[data-sbc-workspace-host] [data-vi-sbc-workspace-type="TYPE_1"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('[data-action="validate"]').isDisabled(), false);
  await setValue(page.locator('[data-qualification-mode]'), 'screening');
  await click(page.locator('[data-action="validate"]'));
  assert.equal(await page.locator('[data-action="calculate"]').isDisabled(), false);
  await page.locator('[data-sbc-workspace-host] [data-vi-sbc-workspace-type="TYPE_1"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  const body = await page.locator('.engineering-console-main').innerText();
  assert.match(body, /SCREENING/u);
  const buttons = await page.locator('[data-sbc-workspace-host] button').evaluateAll((els) => (
    els.map((el) => ({ text: el.textContent.trim(), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
  ));
  assert.ok(buttons.length >= 6 && buttons.every((b) => b.w > 0 && b.h > 0 && b.text.length > 0));
  receipt.buttonCount = buttons.length;
  receipt.steps.push({ id: 'SBC-UI-01', name: 'Open promoted VIB.SBC.SMALL_BORE console & verify active buttons + workspace', status: 'PASS' });
}

async function verifyAllFourTypesAndEit(page, receipt) {
  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_1"]'));
  for (const [preset, expected] of [['D5', '0.6600'], ['EIT4', '0.6600'], ['D6', '0.6958'], ['D7', '0.7000'], ['D8', '0.2000']]) {
    await click(page.locator(`[data-vi-sbc-load-preset="${preset}"]`));
    await click(page.locator('[data-vi-sbc-screen-evaluate]'));
    const txt = await page.locator('[data-vi-sbc-screening-panel]').innerText();
    assert.ok(txt.includes(expected), `Expected ${expected} for preset ${preset}`);
    const svgBox = await page.locator('.vi-sbc-svg').boundingBox();
    assert.ok(svgBox && svgBox.width >= 200 && svgBox.height >= 80, 'SVG schematic must render with non-zero box');
  }
  const s1 = await shot(page, '01-sbc-console-type4-d8.png');

  await setValue(page.locator('[data-vi-sbc-screen-field="mainLineSourceContract"]'), 'FIT_LOF_ONLY');
  await click(page.locator('[data-vi-sbc-screen-evaluate]'));
  const rejectedTxt = await page.locator('[data-vi-sbc-screening-panel]').innerText();
  assert.match(rejectedTxt, /SBC_FIT_ONLY_MAIN_LINE_REJECTED/u);

  const eitSample = JSON.stringify({
    options: { title: 'EI Worked Examples', version: 5 },
    lines: [{
      rid: '4', lref: 'Stream 7', modules: 'fit,sbc', sbc: '0.66',
      sbc_data: JSON.stringify([{ sref: 'Example D5', ftype: 'weldolet', mlof: '1.00', msch: '80', len: '< 600mm', valves: '1 (Less than #900)', bdi: "1'' DN25", loc: 'mid span', lof: 0.6599999999999999 }]),
    }],
    pipes: [], streams: [], mats: [],
  });
  await page.locator('[data-vi-sbc-screening-panel] details').first().evaluate((el) => { el.open = true; });
  await setValue(page.locator('[data-vi-sbc-eit-text]'), eitSample);
  await click(page.locator('[data-vi-sbc-eit-parse]'));
  await click(page.locator('[data-vi-sbc-screen-evaluate]'));
  const eitResultTxt = await page.locator('[data-vi-sbc-screening-panel]').innerText();
  assert.match(eitResultTxt, /0\.6600/u);
  const s2 = await shot(page, '02-sbc-eit-line4-replay.png');
  receipt.steps.push({ id: 'SBC-UI-02', name: 'Types 1-4 (D5-D8), FIT-only reject, .eit Line 4 replay & SVG checks', status: 'PASS', screenshots: [s1, s2] });
}

async function verifyLegacyType3AndEscalation(page, receipt) {
  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_2"]'));
  await page.locator('[data-vi-sbc-screen-field="hasIntermediateSupport"]').check();
  await click(page.locator('[data-vi-sbc-screen-evaluate]'));
  const escTxt = await page.locator('[data-vi-sbc-screening-panel]').innerText();
  assert.match(escTxt, /SBC_TYPE2_RECLASSIFY_TYPE3_INTERMEDIATE_SUPPORT/u);

  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_3"]'));
  await page.locator('[data-vi-sbc-master-evaluate]').waitFor({ state: 'visible', timeout: TIMEOUT });
  await click(page.locator('[data-vi-workspace-tab="user-data"]'));
  await page.locator('.vi-user-engineering-data').waitFor({ state: 'visible', timeout: TIMEOUT });
  await click(page.locator('[data-vi-workspace-tab="sbc"]'));

  await click(page.locator('.engineering-console-view-btn[data-view="basis"]'));
  const basisTxt = await page.locator('#engineering-console-tabpanel').innerText();
  assert.match(basisTxt, /SCREENING/u);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 2, `Unexpected horizontal overflow: ${overflow}px`);
  receipt.viewportOverflowPx = overflow;
  receipt.steps.push({ id: 'SBC-UI-03', name: 'Type-2 intermediate support escalation, Type 3 custody, User Data toggle & viewport check', status: 'PASS' });
}

export async function runSbcUiActionsBrowserValidation() {
  await mkdir(ARTIFACT_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer();
  const receipt = { schema: 'VibrationSbcUiActionsBrowserReceipt.v2', status: 'RUNNING', startedAt: new Date().toISOString(), steps: [], browserErrors: [], httpErrors: [] };
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
  page.on('dialog', (dialog) => dialog.accept());
  page.on('pageerror', (err) => receipt.browserErrors.push(String(err?.stack || err)));
  page.on('console', (msg) => { if (msg.type() === 'error') receipt.browserErrors.push(msg.text()); });
  page.on('response', (res) => { if (res.status() >= 400) receipt.httpErrors.push({ url: res.url(), status: res.status() }); });
  try {
    await openPromotedSbcConsole(page, baseUrl, receipt);
    await verifyAllFourTypesAndEit(page, receipt);
    await verifyLegacyType3AndEscalation(page, receipt);
    assert.deepEqual(receipt.browserErrors, [], `Browser errors: ${receipt.browserErrors.join('; ')}`);
    assert.deepEqual(receipt.httpErrors, [], `HTTP errors: ${JSON.stringify(receipt.httpErrors)}`);
    receipt.status = 'PASS';
  } catch (error) {
    receipt.status = 'FAIL';
    receipt.failure = String(error?.stack || error);
    await shot(page, '99-sbc-ui-failure.png').catch(() => {});
    throw error;
  } finally {
    receipt.completedAt = new Date().toISOString();
    await writeFile(resolve(ARTIFACT_DIR, 'sbc-ui-actions-receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
    await browser.close();
    await new Promise((r) => server.close(r));
  }
  console.log(`PASS SBC UI/Actions Chromium audit: ${receipt.buttonCount} controls + ${receipt.steps.length} workflow groups verified.`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  runSbcUiActionsBrowserValidation().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
