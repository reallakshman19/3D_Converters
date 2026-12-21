import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ARTIFACTS = path.join(ROOT, 'artifacts', 'engcalc-ux-browser');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
};
const TEN_IDS = [
  'PIPE.BRANCH.REINFORCEMENT', 'PIPE.EXTERNAL_PRESSURE.CHECK', 'RELIEF.GAS.REACTION_FORCE', 'RELIEF.LIQUID.REACTION_FORCE',
  'EQUIP.API610.NOZZLE_LOADS', 'EQUIP.API617.LOAD_CHECK', 'EQUIP.NEMA_SM23.LOAD_CHECK',
  'FLANGE.GRE.CHECK', 'FLANGE.LEAKAGE.CHECK', 'FLANGE.RATED_LOAD.UG44B',
];

async function startStaticServer(rootDir) {
  const server = http.createServer(async (req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const filePath = path.resolve(rootDir, rel.endsWith('/') ? `${rel}index.html` : rel);
    if (!filePath.startsWith(rootDir)) { res.writeHead(403).end(); return; }
    try {
      const data = await fs.readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404).end('Not Found'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

async function assertSvgTypographyAndRender(page, calcId) {
  const stats = await page.evaluate(() => {
    const svg = document.querySelector('.engineering-schematic-svg');
    if (!svg) return null;
    const texts = [...svg.querySelectorAll('text')].map((t) => Number(t.getAttribute('font-size') || 0));
    const rect = svg.getBoundingClientRect();
    return { w: rect.width, h: rect.height, minFont: Math.min(...texts), count: texts.length };
  });
  assert.ok(stats && stats.w > 180 && stats.h > 100, `${calcId} SVG bounding box invalid`);
  assert.ok(stats.count > 0 && stats.minFont >= 14, `${calcId} SVG font < 14px: ${stats?.minFont}`);
}

async function verifyCalculatorE2E(page, calcId, index) {
  console.log(`E2E[${index + 1}/${TEN_IDS.length}]: ${calcId}`);
  await page.click('[data-action="filter-category"][data-category-id="ALL"]');
  const familyId = calcId.split('.')[0];
  await page.click(`[data-action="filter-category"][data-category-id="${familyId}"]`);
  await page.click(`[data-calc-id="${calcId}"]`);
  await page.waitForSelector(`[data-calc-datasheet="${calcId}"]`);
  await assertSvgTypographyAndRender(page, calcId);

  await page.click('[data-action="calculate"]');
  assert.equal(await page.locator('.engineering-console-results .engineering-console-table').count(), 0, `${calcId} must not calculate from values nobody entered`);
  await page.click('[data-action="apply-starter-seed"]');
  await page.click('[data-action="calculate"]');
  await page.waitForSelector('.engineering-console-results .engineering-console-table');
  const statusTxt = await page.locator('.engineering-console-results .engineering-console-metrics strong').first().textContent();
  assert.notEqual(statusTxt?.trim(), 'NOT AVAILABLE', `${calcId} calculate unexpectedly failed`);

  await page.click('[data-view="validation"]');
  await page.waitForSelector(`[data-validation-report="${calcId}"] .engineering-validation-case`, { timeout: 15000 });
  const hasStages = await page.locator('.engineering-validation-stage').count();
  assert.ok(hasStages >= 3, `${calcId} validation ledger missing stages`);
  await page.click('[data-validation-case] >> nth=0');
  const loadBtn = page.locator('[data-action="load-validation-case"]').first();
  if (await loadBtn.count()) {
    await loadBtn.click();
    await page.waitForSelector(`[data-calc-datasheet="${calcId}"]`);
    await page.click('[data-action="calculate"]');
  }
  if (index === 0 || index === 4 || index === 9) {
    await page.screenshot({ path: path.join(ARTIFACTS, `calc-${index}-${calcId.toLowerCase().replace(/[^a-z0-9]/g, '-')}.png`), fullPage: false });
  }
}

async function verifyPipeAndB313Widgets(page) {
  await page.click('[data-action="filter-category"][data-category-id="PIPE"]');
  await page.click('[data-calc-id="PIPE.BRANCH.REINFORCEMENT"]');
  await page.waitForSelector('[data-catalog-group="headerPipe"]');
  await page.selectOption('[data-catalog-group="headerPipe"] [data-catalog-param="nps"]', '8');
  await page.click('[data-catalog-group="headerPipe"] [data-action="apply-catalog"]');
  const od = await page.inputValue('#engineering-console-headerOutsideDiameter');
  assert.ok(Number(od) > 200, `Expected NPS 8 OD > 200mm, got ${od}`);

  await page.selectOption('[data-catalog-group="b313Material"] [data-catalog-param="materialId"]', 'DSS-A790-S31803');
  const dssTemps = await page.locator('[data-catalog-group="b313Material"] [data-catalog-param="temperatureC"] option').allInnerTexts();
  assert.equal(dssTemps.some((t) => t.includes('420')), false, 'DSS must not expose unsupported 420 C option');
  await page.click('[data-catalog-group="b313Material"] [data-action="apply-catalog"]');
  assert.equal(await page.locator('.engineering-prefill-banner.bad').count(), 0, 'DSS-A790-S31803 B31.3 prefill should succeed');

  await page.fill('#engineering-console-branchAngle', '60');
  const focused = await page.evaluate(() => document.activeElement?.id);
  assert.equal(focused, 'engineering-console-branchAngle', 'Live SVG update must not steal input focus');
  assert.match(await page.locator('.engineering-schematic-svg').textContent(), /60\s*°/);

  await page.click('[data-calc-id="PIPE.EXTERNAL_PRESSURE.CHECK"]');
  await page.click('[data-action="apply-starter-seed"]');
  await page.selectOption('#engineering-console-factorBMethod', 'ELASTIC_LEFT_OF_MATERIAL_LINE');
  await page.click('[data-action="calculate"]');
  assert.equal(await page.locator('.engineering-console-results .engineering-console-banner.bad').count(), 0, 'UG-28 elastic method switch must auto-clear materialClass');
}

async function verifyFlangeAndNozzleWidgets(page) {
  await page.click('[data-action="filter-category"][data-category-id="FLANGE"]');
  await page.click('[data-calc-id="FLANGE.RATED_LOAD.UG44B"]');
  await page.waitForSelector('[data-benchmark-select="FLANGE.RATED_LOAD.UG44B"]', { timeout: 10000 });
  const pickerOpts = await page.locator('[data-benchmark-select="FLANGE.RATED_LOAD.UG44B"] option').count();
  assert.equal(pickerOpts - 1, 86, `Expected all 86 UG-44 cases in benchmark dropdown, got ${pickerOpts - 1}`);
  await page.click('[data-action="switch-input-mode"][data-mode-value="COMPONENTS"]');
  assert.equal(await page.inputValue('#engineering-console-bendingMoment'), '', 'Exclusive mode toggle must clear resolved moment');
  await page.selectOption('#engineering-console-flangeAxis', '+X');
  await page.fill('#engineering-console-forceX', '2500');
  await page.fill('#engineering-console-momentY', '4200');
  assert.match(await page.locator('.engineering-schematic-svg').textContent(), /2500\s*N.*4200\s*N\*m/);

  await page.click('[data-action="filter-category"][data-category-id="EQUIP"]');
  await page.click('[data-calc-id="EQUIP.API610.NOZZLE_LOADS"]');
  const beforeRows = await page.locator('[data-nozzle-editor] tbody tr').count();
  await page.click('[data-action="add-nozzle"]');
  assert.equal(await page.locator('[data-nozzle-editor] tbody tr').count(), beforeRows + 1);
  await page.evaluate(() => { const d = document.querySelector('.engineering-nozzle-json-drawer'); if (d) d.open = true; });
  await page.fill('textarea[data-field="nozzles"]', '{bad json');
  assert.equal(await page.locator('[data-action="add-nozzle"]').isDisabled(), true, 'Invalid JSON must disable + Add Nozzle live');
  const recovered = JSON.stringify([{ id: 'S1', nominalSizeIn: 6, centerlineAxis: 'Z', forceN: [100, 100, 100], momentNm: [50, 50, 50] }]);
  await page.fill('textarea[data-field="nozzles"]', recovered);
  assert.equal(await page.locator('[data-action="add-nozzle"]').isDisabled(), false, 'Valid JSON edit must recover + Add Nozzle live');
  await page.click('[data-action="toggle-sidebar"]');
  assert.ok(await page.locator('.engineering-console-shell.is-sidebar-collapsed').count() === 1);
  await page.click('[data-action="toggle-sidebar"]');
}

async function verifyInteractiveWidgets(page) {
  await verifyPipeAndB313Widgets(page);
  await verifyFlangeAndNozzleWidgets(page);
}

async function verifySiblingAndBookmarkedRoutes(page, baseUrl) {
  await page.addInitScript(() => {
    localStorage.setItem('format-converters.activeTabId', 'engineering-calculations');
    localStorage.setItem('format-converters.engineeringCalculationsSubtab', 'calculations');
  });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.engineering-console-root', { timeout: 15000 });
  for (const tabId of ['model-converters', 'xml-cii-2019-standalone', 'engineering-calculations']) {
    const tabBtn = page.locator(`[data-tab-id="${tabId}"], [data-tab="${tabId}"]`).first();
    if (await tabBtn.count()) {
      await tabBtn.click();
      await page.waitForTimeout(200);
    }
  }
  await page.waitForSelector('.engineering-console-root', { timeout: 15000 });
  for (const sub of ['b313-material-factors', 'hp-piping-class', 'calculations']) {
    await page.click(`[data-engineering-subtab="${sub}"]`);
    await page.waitForTimeout(150);
  }
  await page.click('[data-action="filter-category"][data-category-id="VIB"]');
  await page.click('[data-family-id="VIB"]');
  await page.waitForSelector('[data-vibration-mechanism="VIB.FIV.FLOW_TURBULENCE"]');
  await page.click('[data-action="filter-category"][data-category-id="ALL"]');
}

async function checkMobileLayout(browser, baseUrl) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('format-converters.activeTabId', 'engineering-calculations');
    localStorage.setItem('format-converters.engineeringCalculationsSubtab', 'calculations');
  });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('.engineering-console-root', { timeout: 15000 });
  await page.click('[data-action="filter-category"][data-category-id="PIPE"]');
  await page.click('[data-calc-id="PIPE.BRANCH.REINFORCEMENT"]');
  await page.waitForSelector('[data-calc-datasheet="PIPE.BRANCH.REINFORCEMENT"]');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: path.join(ARTIFACTS, 'mobile-390-engcalc.png') });
  await ctx.close();
  assert.ok(overflow <= 4, `Mobile 390px horizontal overflow detected: ${overflow}px`);
}

async function main() {
  await fs.mkdir(ARTIFACTS, { recursive: true });
  const { server, baseUrl } = await startStaticServer(ROOT);
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`); });
  page.on('response', (res) => { if (res.status() >= 400 && !res.url().includes('favicon')) errors.push(`HTTP ${res.status()}: ${res.url()}`); });

  try {
    await verifySiblingAndBookmarkedRoutes(page, baseUrl);
    await verifyInteractiveWidgets(page);
    for (let i = 0; i < TEN_IDS.length; i += 1) await verifyCalculatorE2E(page, TEN_IDS[i], i);
    await page.screenshot({ path: path.join(ARTIFACTS, 'desktop-1440-final.png') });

    await page.goto(`${baseUrl}/docs/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.engineering-console-root', { timeout: 15000 });
    await page.click('[data-action="filter-category"][data-category-id="FLANGE"]');
    await page.click('[data-calc-id="FLANGE.RATED_LOAD.UG44B"]');
    await page.waitForSelector('[data-calc-datasheet="FLANGE.RATED_LOAD.UG44B"]');
    await checkMobileLayout(browser, baseUrl);
    assert.deepEqual(errors, [], `Browser runtime errors: ${errors.join(' | ')}`);
    console.log(`ALL_E2E_CHECKS_PASSED (${TEN_IDS.length} calcs, /, /docs/, 1440x900, 390x844, 0 errors)`);
  } catch (err) {
    console.error('COLLECTED_BROWSER_ERRORS:', errors);
    throw err;
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
