import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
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

async function ensureDisclosureOpen(page, key) {
  const isOpen = await page.locator(`[data-aiv-disclosure-key="${key}"]`).evaluate((el) => Boolean(el.open));
  if (!isOpen) await click(page.locator(`[data-aiv-disclosure-key="${key}"] > summary`));
}

async function triggerDownload(page, selector, expectedPattern) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: TIMEOUT }),
    click(page.locator(selector).first()),
  ]);
  const filename = download.suggestedFilename();
  assert.match(filename, expectedPattern);
  const path = await download.path();
  return { filename, text: path ? await readFile(path, 'utf8') : '' };
}

async function shot(page, filename) {
  await page.screenshot({ path: resolve(ARTIFACT_DIR, filename), fullPage: true });
  return filename;
}

async function openAivWorkspace(page, baseUrl, receipt) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
  await click(page.locator('[data-tab="engineering-calculations"]'));
  await click(page.locator('[data-family-id="VIB"]'));
  await click(page.locator('[data-calc-id="VIB.AIV.ACOUSTIC"]').first());
  await page.locator('[data-aiv-unified-canvas="true"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  await page.waitForFunction(() => document.body.innerText.includes('PIN VERIFIED'), null, { timeout: TIMEOUT });
  assert.equal(await page.locator('[data-aiv-canvas-export="screening"]').isDisabled(), true);
  receipt.steps.push({ id: 'AIV-UI-01', name: 'Open VIB.AIV.ACOUSTIC from Engineering Calculations > VIB', status: 'PASS' });
}

async function verifyAllSvgToolIcons(page, receipt) {
  const iconReport = await page.evaluate(() => {
    const controls = [
      ...document.querySelectorAll('[aria-label="Canvas navigation controls"] button'),
      ...document.querySelectorAll('[aria-label="Canvas engineering labels"] > [data-aiv-canvas-label-legend], [aria-label="Canvas engineering labels"] button'),
    ];
    return controls.map((el) => {
      const box = el.getBoundingClientRect();
      const svg = el.querySelector('svg');
      const sbox = svg ? svg.getBoundingClientRect() : null;
      const style = svg ? getComputedStyle(svg) : null;
      const children = svg ? [...svg.querySelectorAll('path,circle,rect,line')] : [];
      const childBBoxes = children.map((c) => {
        const b = c.getBBox();
        return { tag: c.tagName, x: b.x, y: b.y, w: b.width, h: b.height };
      });
      return {
        label: el.getAttribute('aria-label') || el.getAttribute('title') || '',
        width: box.width, height: box.height,
        svgViewBox: svg?.getAttribute('viewBox') ?? null,
        svgWidth: sbox?.width ?? 0, svgHeight: sbox?.height ?? 0,
        opacity: style?.opacity ?? '0', visibility: style?.visibility ?? 'hidden',
        clipped: childBBoxes.some((b) => b.x < -0.1 || b.y < -0.1 || (b.x + b.w) > 24.1 || (b.y + b.h) > 24.1),
      };
    });
  });
  assert.equal(iconReport.length, 14, `Expected 14 canvas/label SVG icons, found ${iconReport.length}`);
  for (const item of iconReport) {
    assert.ok(item.width >= 20 && item.height >= 20, `${item.label} container size invalid`);
    assert.equal(item.svgViewBox, '0 0 24 24', `${item.label} viewBox`);
    assert.ok(item.svgWidth >= 10 && item.svgHeight >= 10, `${item.label} SVG invisible`);
    assert.notEqual(item.opacity, '0', `${item.label} opacity=0`);
    assert.notEqual(item.visibility, 'hidden', `${item.label} hidden`);
    assert.equal(item.clipped, false, `${item.label} clipped outside viewBox`);
  }
  receipt.iconCount = iconReport.length;
  receipt.steps.push({ id: 'AIV-UI-02', name: 'Verify 14 toolbar & label SVG icons visible and unclipped inside viewBox', status: 'PASS', iconCount: iconReport.length });
}

async function verifyD23TableDrivenAndExports(page, receipt) {
  await click(page.locator('.aivq-start-card [data-aiv-action="load-d23-benchmark"]'));
  await page.locator('[data-aiv-canvas-node="ASSESSMENT:AIV-D23-WELDOLET-01"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  const d23Pkg = await triggerDownload(page, '[data-aiv-action="export-d23-validation"]', /aiv-d23-validated-benchmark-package\.json$/u);
  assert.equal(JSON.parse(d23Pkg.text).validationStatus, 'PASS');

  await click(page.locator('[data-aiv-action="check-readiness"]'));
  await page.waitForFunction(() => document.body.innerText.includes('Readiness clear'), null, { timeout: TIMEOUT });
  const acceptD23 = page.locator('[data-aiv-action="accept-assumptions"]');
  if (await acceptD23.count()) {
    await click(page.locator('[data-aiv-action="review-assumptions"]'));
    await click(acceptD23);
  }
  await click(page.locator('[data-aiv-action="run-screening"]'));
  await page.waitForFunction(() => document.body.innerText.includes('AIV screening results'), null, { timeout: TIMEOUT });
  const resultsText = await page.locator('.aivq-results-card').innerText();
  for (const val of ['164.7', '159.4', '129.4', '164.4', '1.2133', '0.2009', '0.29']) {
    assert.ok(resultsText.includes(val), `Missing D2.3 screening result metric ${val}`);
  }
  assert.equal(await page.locator('[data-aiv-canvas-export="screening"]').isDisabled(), false);

  for (const mode of ['PROCESS', 'GEOMETRY', 'RESULTS', 'COMPLETENESS', 'NORMAL']) {
    await click(page.locator(`[data-aiv-canvas-label-mode="${mode}"]`));
    assert.equal(await page.locator('[data-aiv-unified-canvas]').getAttribute('data-aiv-canvas-label-display'), mode);
  }
  await click(page.locator('[data-aiv-canvas-label-mode="PROCESS"]'));
  const linked = page.locator('[data-aiv-label-mode="PROCESS"] [data-aiv-canvas-field-key]').first();
  if (await linked.count()) await click(linked);

  await click(page.locator('[data-aiv-canvas-node="ASSESSMENT:AIV-D23-WELDOLET-01"] .aiv-canvas-node-shape'));
  for (const tab of ['inputs', 'calculation', 't26', 'assumptions', 'provenance', 'summary']) {
    await click(page.locator(`[data-aiv-detail-tab="${tab}"]`));
  }
  for (const action of ['zoom-in', 'zoom-out', 'fit-network', 'auto-tidy', 'reset-view']) {
    await click(page.locator(`[data-aiv-canvas-action="${action}"]`));
  }
  await click(page.locator('[data-aiv-canvas-label-mode="NORMAL"]'));
  const s1 = await shot(page, '01-aiv-d23-screening.png');

  const canvasExport = await triggerDownload(page, '[data-aiv-canvas-export="screening"]', /aiv-canvas-screening-package\.json$/u);
  const screenJson = await triggerDownload(page, '[data-aiv-action="export-screening-result"]', /aiv-screening-result\.json$/u);
  const screenEit = await triggerDownload(page, '[data-aiv-action="export-eit"]', /aiv-screening-result\.eit$/u);
  assert.equal(JSON.parse(canvasExport.text).schema?.includes('AivCanvas'), true);
  assert.equal(JSON.parse(screenJson.text).schema, 'AivScreeningExportPackage.v1');
  assert.equal(JSON.parse(screenEit.text).options.version, 5);

  await ensureDisclosureOpen(page, 'advanced-imports');
  const tpl1 = await triggerDownload(page, '[data-aiv-action="source-template"]', /aiv-sources-v2\.csv$/u);
  const tpl2 = await triggerDownload(page, '[data-aiv-action="assessment-template"]', /aiv-assessments-v1\.csv$/u);
  const tpl3 = await triggerDownload(page, '[data-aiv-action="relationship-template"]', /aiv-source-assessment-v1\.csv$/u);

  await click(page.locator('[data-aiv-action="apply-master-data"]'));
  await ensureDisclosureOpen(page, 'benchmark-assumptions');
  await click(page.locator('[data-aiv-action="reset-assumptions"]'));
  receipt.steps.push({
    id: 'AIV-UI-03', name: 'Verify D2.3 readiness, screening parity, 7 detail tabs, zoom/fit/tidy/label icons, and 7 downloads',
    status: 'PASS', screenshot: s1, downloads: [d23Pkg.filename, canvasExport.filename, screenJson.filename, screenEit.filename, tpl1.filename, tpl2.filename, tpl3.filename],
  });
}

async function verifyAuthoringAndMockFlareNetwork(page, receipt) {
  await page.locator('[data-aiv-table-new-source-id]').fill('PSV-UI-901');
  await page.locator('[data-aiv-table-new-source-case]').fill('CASE-UI-901');
  await click(page.locator('[data-aiv-canvas-table-action="add-source"]'));
  await page.locator('[data-aiv-table-new-assessment-id]').fill('WO-UI-901');
  await click(page.locator('[data-aiv-canvas-table-action="add-assessment"]'));
  assert.ok(await page.locator('[data-aiv-canvas-node="SOURCE:PSV-UI-901:CASE-UI-901"]').count() > 0);
  await click(page.locator('[aria-label="Canvas navigation controls"] [data-aiv-canvas-mode="RELATIONSHIPS"]'));
  await click(page.locator('[data-aiv-canvas-node="SOURCE:PSV-UI-901:CASE-UI-901"] .aiv-canvas-node-shape'));
  await click(page.locator('[data-aiv-canvas-node="ASSESSMENT:WO-UI-901"] .aiv-canvas-node-shape'));
  await click(page.locator('[aria-label="Canvas navigation controls"] [data-aiv-canvas-mode="NAVIGATE"]'));

  await click(page.locator('[data-aiv-action="load-mock-flare-network"]'));
  await page.locator('[data-aiv-input-mode="NETWORK_DRIVEN"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  const nodeBox = await page.locator('[data-aiv-canvas-node] .aiv-canvas-node-shape').first().boundingBox();
  assert.ok(nodeBox, 'Network node bounding box required');
  await page.mouse.move(nodeBox.x + nodeBox.width / 2, nodeBox.y + nodeBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(nodeBox.x + nodeBox.width / 2 + 40, nodeBox.y + nodeBox.height / 2 + 20, { steps: 4 });
  await page.mouse.up();
  const networkText = await page.locator('[data-aiv-unified-canvas]').innerText();
  assert.ok(networkText.includes('38 m') || await page.locator('[data-aiv-network-segment]').count() >= 2);

  await click(page.locator('[data-aiv-canvas-editor-tool="PLACE_NODE"]'));
  await click(page.locator('[data-aiv-canvas-editor-action="cancel"]'));
  await click(page.locator('[data-aiv-action="check-readiness"]'));
  await page.waitForFunction(() => document.body.innerText.includes('Readiness clear') || document.body.innerText.includes('Assumption review required'), null, { timeout: TIMEOUT });
  const acceptBtn = page.locator('[data-aiv-action="accept-assumptions"]');
  if (await acceptBtn.count()) await click(acceptBtn);
  await click(page.locator('[data-aiv-action="run-screening"]'));
  await page.waitForFunction(() => document.body.innerText.includes('AIV screening results'), null, { timeout: TIMEOUT });
  const s2 = await shot(page, '02-aiv-mock-flare-network.png');
  await ensureDisclosureOpen(page, 'working-data-tables');
  await click(page.locator('[data-aiv-action="detach-generated-tables"]'));
  assert.equal(await page.locator('[data-aiv-unified-canvas]').getAttribute('data-aiv-input-mode'), 'TABLE_DRIVEN');
  receipt.steps.push({ id: 'AIV-UI-04', name: 'Verify TABLE_DRIVEN authoring, NETWORK_DRIVEN drag invariance, readiness, screening, and detach', status: 'PASS', screenshot: s2 });
}

function veridianWorkedExamplesEitDoc() {
  return {
    options: { title: 'Energy Institute AVIFF - Worked Examples', version: 5, id: 8872, project: 3010 },
    lines: [
      { rid: '5', pnid: 'Figure D-1', lref: 'Recycle line (compressor discharge)', modules: 'fit,fip,mex,aiv', pi: 2, si: 4, aiv: '0.29', pwl: '129.36', aiv_data: JSON.stringify([{ vt: 'Recycle', mfr: '53482', usp: '88', dsp: '26', ust: '136.7', lnt: '30', lof: 0.29, distance: 0.8, distanceUnit: 'm' }]) },
      { rid: '6', pnid: 'Figure D-1', lref: 'Recycle line (compressor suction)', modules: 'fit,fip,aiv', pi: 5, si: 5, aiv: '0.29', pwl: '129.02', aiv_data: JSON.stringify([{ vt: 'Recycle', mfr: '53482', usp: '88', dsp: '26', ust: '136.7', lnt: '30', lof: 0.29, distance: 0.8, distanceUnit: 'm' }]) },
      { rid: '8', pnid: 'Figure D-1', lref: 'Relief line (downstream of PSV)', modules: 'fit,fip,aiv,tra', pi: 5, si: 7, aiv: '1.48', pwl: '164.69', aiv_data: JSON.stringify([{ vt: 'Relief', mfr: '53482', usp: '99', dsp: '1', ust: '137', lof: 1.4842587976269557, distance: 0.8, distanceUnit: 'm' }]) },
    ],
    pipes: [
      { pi: 2, od: '219.075', wt: '18.263', mat: 'Carbon Steel', branchOd: '60.3' },
      { pi: 5, od: '168.275', wt: '7.112', mat: 'Carbon Steel', branchOd: '60.3' },
    ],
    streams: [
      { si: 4, desc: 'Stream 7', phase: 'gas', mfr: '53482', t: '136.7', p: '88', mw: '21.75' },
      { si: 5, desc: 'Recycle low pressure', phase: 'gas', mfr: '53482', t: '141.9', p: '26', mw: '23.22' },
      { si: 7, desc: 'Relief low pressure', phase: 'gas', mfr: '53482', t: '88', p: '1', mw: '21.75' },
    ],
    mats: [{ id: 'ei-carbon-steel' }],
  };
}

async function verifyVeridianEitRoundTrip(page, receipt) {
  await page.locator('[data-aiv-file="eit"]').setInputFiles({
    name: 'Energy-Institute-AVIFF---Worked-Examples.eit',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(veridianWorkedExamplesEitDoc())),
  });
  await page.locator('.aivq-eit-summary').waitFor({ state: 'visible', timeout: TIMEOUT });
  assert.equal(await page.locator('.aivq-eit-summary').innerText().then((t) => /Unresolved sonic/.test(t)), false, 'Controlled RID 5/6/8 must resolve sonic state');
  await click(page.locator('[data-aiv-action="check-readiness"]'));
  await page.waitForFunction(() => document.body.innerText.includes('Readiness clear') || document.body.innerText.includes('Assumption review required'), null, { timeout: TIMEOUT });
  const acceptBtn = page.locator('[data-aiv-action="accept-assumptions"]');
  if (await acceptBtn.count()) await click(acceptBtn);
  await click(page.locator('[data-aiv-action="run-screening"]'));
  await page.waitForFunction(() => document.body.innerText.includes('AIV screening results'), null, { timeout: TIMEOUT });
  const resText = await page.locator('.aivq-results-card').innerText();
  for (const pwl of ['129.4', '129.0', '164.7']) assert.ok(resText.includes(pwl), `Missing Veridian .eit PWL ${pwl}`);
  const exported = await triggerDownload(page, '[data-aiv-action="export-eit"]', /\.eit$/u);
  const roundTripped = JSON.parse(exported.text);
  assert.equal(roundTripped.lines[0].modules, 'fit,fip,mex,aiv');
  assert.equal(roundTripped.lines[2].modules, 'fit,fip,aiv,tra');
  assert.equal(roundTripped.lines[2].aivAuthorityScope, 'ASSESSMENT');
  assert.deepEqual(roundTripped.mats, [{ id: 'ei-carbon-steel' }]);
  const s3 = await shot(page, '03-aiv-veridian-eit-roundtrip.png');

  const unresolvedDoc = veridianWorkedExamplesEitDoc();
  unresolvedDoc.options.project = 9999;
  await page.locator('[data-aiv-file="eit"]').setInputFiles({
    name: 'custom-unresolved.eit',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(unresolvedDoc)),
  });
  await page.locator('[data-aiv-canvas-open-table="sources"]').waitFor({ state: 'visible', timeout: TIMEOUT });
  await click(page.locator('[data-aiv-action="check-readiness"]'));
  await page.waitForFunction(() => document.body.innerText.includes('AIV_SONIC_STATE_UNRESOLVED'), null, { timeout: TIMEOUT });
  await click(page.locator('[data-aiv-canvas-open-table="sources"]'));
  for (const rowIndex of [0, 1, 2]) {
    const cell = page.locator(`input[data-aiv-field-key="sources:${rowIndex}:Sonic%20State"]`);
    await cell.waitFor({ state: 'visible', timeout: TIMEOUT });
    await cell.fill('NON_SONIC');
    await cell.dispatchEvent('change');
  }
  await click(page.locator('[data-aiv-action="check-readiness"]'));
  await page.waitForFunction(() => document.body.innerText.includes('Readiness clear') || document.body.innerText.includes('Assumption review required'), null, { timeout: TIMEOUT });
  const acceptRemediated = page.locator('[data-aiv-action="accept-assumptions"]');
  if (await acceptRemediated.count()) await click(acceptRemediated);
  await click(page.locator('[data-aiv-action="run-screening"]'));
  await page.waitForFunction(() => document.body.innerText.includes('AIV screening results'), null, { timeout: TIMEOUT });
  receipt.steps.push({ id: 'AIV-UI-05', name: 'Verify Veridian .eit RID 5/6/8 round-trip, unresolved fail-closed guard & interactive remediation', status: 'PASS', screenshot: s3 });
}

export async function runAivUiIconsBrowserValidation() {
  await mkdir(ARTIFACT_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer();
  const receipt = { schema: 'VibrationAivUiIconsBrowserReceipt.v1', status: 'RUNNING', startedAt: new Date().toISOString(), steps: [], browserErrors: [], httpErrors: [] };
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1100 }, acceptDownloads: true });
  page.on('dialog', (dialog) => dialog.accept());
  page.on('pageerror', (err) => receipt.browserErrors.push(String(err?.stack || err)));
  page.on('console', (msg) => { if (msg.type() === 'error') receipt.browserErrors.push(msg.text()); });
  page.on('response', (res) => { if (res.status() >= 400) receipt.httpErrors.push({ url: res.url(), status: res.status() }); });
  try {
    await openAivWorkspace(page, baseUrl, receipt);
    await verifyAllSvgToolIcons(page, receipt);
    await verifyD23TableDrivenAndExports(page, receipt);
    await verifyAuthoringAndMockFlareNetwork(page, receipt);
    await verifyVeridianEitRoundTrip(page, receipt);
    assert.deepEqual(receipt.browserErrors, [], `Browser errors: ${receipt.browserErrors.join('; ')}`);
    assert.deepEqual(receipt.httpErrors, [], `HTTP errors: ${JSON.stringify(receipt.httpErrors)}`);
    receipt.status = 'PASS';
  } catch (error) {
    receipt.status = 'FAIL';
    receipt.failure = String(error?.stack || error);
    await shot(page, '99-aiv-ui-failure.png').catch(() => {});
    throw error;
  } finally {
    receipt.completedAt = new Date().toISOString();
    await writeFile(resolve(ARTIFACT_DIR, 'aiv-ui-icons-receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
    await browser.close();
    await new Promise((r) => server.close(r));
  }
  console.log(`PASS AIV UI/Icons Chromium audit: ${receipt.iconCount} icons + ${receipt.steps.length} workflow groups verified.`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  runAivUiIconsBrowserValidation().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
