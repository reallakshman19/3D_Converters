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
        res.writeHead(404);
        res.end('Not found');
        return;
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
  if (tag === 'SELECT') {
    await locator.selectOption(String(value));
    return;
  }
  await locator.fill(String(value));
  await locator.dispatchEvent('change');
}

async function shot(page, filename) {
  await page.screenshot({ path: resolve(ARTIFACT_DIR, filename), fullPage: true });
  return filename;
}

async function openSbcConsole(page, baseUrl, receipt) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
  await click(page.locator('[data-tab="engineering-calculations"]'));
  await click(page.locator('[data-family-id="VIB"]'));
  await click(page.locator('[data-calc-id="VIB.SBC.SMALL_BORE"]').first());
  await page.locator('[data-sbc-workspace-host] [data-vi-sbc-workspace-type="TYPE_1"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('[data-action="calculate"]').isDisabled(), true);
  assert.equal(await page.locator('[data-action="validate"]').isDisabled(), true);
  assert.equal(await page.locator('[data-action="resolve"]').isDisabled(), true);
  const body = await page.locator('.engineering-console-main').innerText();
  assert.match(body, /Execution blocked\./u);
  assert.match(body, /RESERVED/u);
  const buttons = await page.locator('[data-sbc-workspace-host] button').evaluateAll((els) => (
    els.map((el) => ({
      text: el.textContent.trim(),
      w: el.getBoundingClientRect().width,
      h: el.getBoundingClientRect().height,
    }))
  ));
  assert.ok(buttons.length >= 6 && buttons.every((b) => b.w > 0 && b.h > 0 && b.text.length > 0));
  receipt.buttonCount = buttons.length;
  receipt.steps.push({ id: 'SBC-UI-01', name: 'Open VIB.SBC.SMALL_BORE console & verify fail-closed API + mounted workspace', status: 'PASS' });
}

async function verifyType1D5AndFitReject(page, receipt) {
  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_1"]'));
  await click(page.locator('[data-vi-sbc-type1-load-d5]'));
  await click(page.locator('[data-vi-sbc-type1-evaluate]'));
  const panel = page.locator('[data-vi-sbc-type1-panel]');
  await panel.waitFor({ state: 'visible', timeout: TIMEOUT });
  const d5Text = await panel.innerText();
  assert.match(d5Text, /0\.6600/u);
  assert.match(d5Text, /NOT SCREENING AUTHORITY/u);
  const s1 = await shot(page, '01-sbc-console-type1-d5.png');

  await setValue(page.locator('[data-vi-sbc-type1-field="mainlineSourceContract"]'), 'FIT_ONLY');
  await click(page.locator('[data-vi-sbc-type1-evaluate]'));
  const rejectedText = await panel.innerText();
  assert.match(rejectedText, /QUALIFIED_EI_MAIN_LINE_ASSESSMENT_REQUIRED_FIT_ONLY_FORBIDDEN/u);
  assert.doesNotMatch(rejectedText, /0\.6600/u);
  receipt.steps.push({ id: 'SBC-UI-02', name: 'Type 1 EI D5 (0.6600) evaluation & FIT_ONLY main-line rejection', status: 'PASS', screenshot: s1 });
}

async function verifyType2And4BlockedAuthoring(page, receipt) {
  await setValue(page.locator('[data-vi-sbc-workspace-scope]'), 'SBC-T2-001');
  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_2"]'));
  await page.waitForFunction(() => document.body.innerText.includes('Numerical execution blocked by qualification gates'), null, { timeout: TIMEOUT });
  const firstField = page.locator('[data-vi-sbc-connection-field]').first();
  if (await firstField.count()) {
    const tag = await firstField.evaluate((el) => el.tagName);
    if (tag === 'SELECT') {
      const val = await firstField.locator('option').nth(1).getAttribute('value');
      if (val) await setValue(firstField, val);
    } else {
      await setValue(firstField, 'Weld Branch');
    }
  }
  const s3 = await shot(page, '03-sbc-type2-blocked.png');
  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_4"]'));
  await page.waitForFunction(() => document.body.innerText.includes('#563'), null, { timeout: TIMEOUT });
  receipt.steps.push({ id: 'SBC-UI-03', name: 'Type 2 & Type 4 structural authoring with #563 execution block preserved', status: 'PASS', screenshot: s3 });
}

async function verifyType3QuarantineAndUserDataToggle(page, receipt) {
  await click(page.locator('[data-vi-sbc-workspace-type="TYPE_3"]'));
  await page.waitForFunction(() => document.body.innerText.includes('TYPE-3 CURVE SOURCE CONFLICT'), null, { timeout: TIMEOUT });
  const s2 = await shot(page, '02-sbc-console-type3-quarantine.png');

  const tmpl = page.locator('[data-vi-sbc-type3-template="no-mass"]');
  await tmpl.evaluate((el) => {
    const details = el.closest('details');
    if (details && !details.open) details.open = true;
  });
  await click(tmpl);
  const inlineCurve = page.locator('[data-vi-sbc-curve-cell="value"]').first();
  if (await inlineCurve.count()) await setValue(inlineCurve, '0.7');
  await click(page.locator('[data-vi-workspace-tab="user-data"]'));
  await page.locator('.vi-user-engineering-data').waitFor({ state: 'visible', timeout: TIMEOUT });
  const rowsText = await page.locator('.vi-user-engineering-data').innerText();
  assert.match(rowsText, /T3-1/u);
  await click(page.locator('[data-vi-workspace-tab="sbc"]'));
  await page.locator('[data-vi-sbc-workspace-type="TYPE_3"]').waitFor({ state: 'visible', timeout: TIMEOUT });

  await click(page.locator('[data-vi-sbc-master-evaluate]'));
  await page.waitForFunction(() => document.body.innerText.includes('SBC_FACILITY_RUN_NOT_CURRENT'), null, { timeout: TIMEOUT });
  receipt.steps.push({ id: 'SBC-UI-04', name: 'Type 3 #514 quarantine, T3 template rows, User Data subtab toggle & standalone guard', status: 'PASS', screenshot: s2 });
}

async function verifyConsoleViewsAndLayout(page, receipt) {
  await click(page.locator('.engineering-console-view-btn[data-view="checks"]'));
  await click(page.locator('.engineering-console-view-btn[data-view="basis"]'));
  const basisText = await page.locator('#engineering-console-tabpanel').innerText();
  assert.match(basisText, /BLOCKED/u);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 2, `Unexpected horizontal overflow: ${overflow}px`);
  receipt.viewportOverflowPx = overflow;
  receipt.steps.push({ id: 'SBC-UI-05', name: 'Console Checks/Basis tabs & responsive layout check', status: 'PASS' });
}

export async function runSbcUiActionsBrowserValidation() {
  await mkdir(ARTIFACT_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer();
  const receipt = { schema: 'VibrationSbcUiActionsBrowserReceipt.v1', status: 'RUNNING', startedAt: new Date().toISOString(), steps: [], browserErrors: [], httpErrors: [] };
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
  page.on('dialog', (dialog) => dialog.accept());
  page.on('pageerror', (err) => receipt.browserErrors.push(String(err?.stack || err)));
  page.on('console', (msg) => { if (msg.type() === 'error') receipt.browserErrors.push(msg.text()); });
  page.on('response', (res) => { if (res.status() >= 400) receipt.httpErrors.push({ url: res.url(), status: res.status() }); });
  try {
    await openSbcConsole(page, baseUrl, receipt);
    await verifyType1D5AndFitReject(page, receipt);
    await verifyType2And4BlockedAuthoring(page, receipt);
    await verifyType3QuarantineAndUserDataToggle(page, receipt);
    await verifyConsoleViewsAndLayout(page, receipt);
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
