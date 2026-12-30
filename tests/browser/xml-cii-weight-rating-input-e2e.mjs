import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDefaultRegexTesterConfig } from '../../tabs/xml-cii-2019-standalone/xml-cii-regex-tester.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.XML_CII_PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const fixturePath = process.env.XML_CII_41_BRANCH_FIXTURE || path.join(root, 'Benchmarks', 'EF-05-PRO.TEST.xml');
const fixture = await readFile(fixturePath, 'utf8');
assert.equal((fixture.match(/<Branch(?:\s|>)/gi) || []).length, 41);
assert.equal((fixture.match(/<Node(?:\s|>)/gi) || []).length, 1654);
const server = createServer(async (request, response) => {
  try {
    const route = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const target = path.resolve(root, `.${route.endsWith('/') ? `${route}index.html` : route}`);
    if (!target.toLowerCase().startsWith(`${root.toLowerCase()}${path.sep}`)) throw new Error('Outside root');
    const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' };
    const bytes = await readFile(target);
    response.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(bytes);
  } catch (error) { response.writeHead(404); response.end(String(error)); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ headless: true,
  ...(process.env.XML_CII_CHROMIUM_EXECUTABLE ? { executablePath: process.env.XML_CII_CHROMIUM_EXECUTABLE } : {}) });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  const errors = [], modules = [], timings = [], failedRequests = [], badResponses = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('request', (request) => { if (/\.js(?:\?|$)/.test(request.url())) modules.push(request.url()); });
  page.on('requestfailed', (request) => failedRequests.push({ url: request.url(), reason: request.failure()?.errorText || 'unknown' }));
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push({ status: response.status(), url: response.url() });
  });
  const seed = createDefaultRegexTesterConfig();
  for (const format of seed.formats) {
    format.lineKey.tokenPosition = '4'; format.pipingClass.tokenPosition = '5'; format.bore.tokenPosition = '3';
  }
  await page.addInitScript((json) => {
    // Persist the actual XML→CII tab before application startup. Otherwise
    // the default heavyweight Model Converters import may still be pending
    // while this test switches tabs, leaving a non-ready loading surface.
    localStorage.setItem('format-converters.activeTabId', 'xml-cii-2019-standalone');
    if (!localStorage.getItem('xml-cii-regex-config-v1')) localStorage.setItem('xml-cii-regex-config-v1', json);
  }, JSON.stringify(seed));
  await page.goto(`http://127.0.0.1:${server.address().port}/docs/`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'XML→CII 2019 Standalone' }).click();
  // The tab can reopen on a remembered phase/subtab. Navigate explicitly
  // to the actual Source loader before selecting the original XML.
  try {
    await page.locator('[data-phase="source"]').waitFor({ state: 'attached', timeout: 45000 });
  } catch (error) {
    const domDiagnostic = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      appHTML: document.querySelector('#app-layout')?.innerHTML?.slice(0, 2500) || '',
      navButtons: [...document.querySelectorAll('button')].slice(0, 35).map((button) => button.textContent.trim()),
      sourceInputCount: document.querySelectorAll('input[data-field="source-file"]').length,
      contentState: document.querySelector('.app-content')?.textContent?.slice(0, 1300) || '',
      errorPanel: document.querySelector('.tab-error')?.textContent || '',
    }));
    console.error('ISSUE_781_SOURCE_UI_MOUNT_DIAGNOSTIC',
      JSON.stringify({ ...domDiagnostic, pageErrors: errors.slice(0, 12), failedRequests: failedRequests.slice(0, 25), badResponses: badResponses.slice(0, 50), moduleRequests: modules.slice(-25) }, null, 2));
    throw error;
  }
  await page.locator('[data-phase="source"]').click();
  await page.locator('[data-sub-tab="loader"]').click();
  await page.locator('input[data-field="source-file"]').setInputFiles(fixturePath);
  await page.getByRole('button', { name: /Valve Weights/ }).click();
  await page.locator('input[data-master-file="weight"]').setInputFiles(path.join(root, 'docs', 'Masters', 'wtValveweights.xlsx'));
  await page.locator('[data-master-mapping-status="weight"]').filter({ hasText: 'Mapping status: APPLIED' }).waitFor();
  await page.getByRole('button', { name: /2 Regex Tester/ }).click();
  let mapping = page.locator('.xml-cii-regex-rule-card').filter({ has: page.getByRole('heading', { name: 'Rating prefix mapping', exact: true }) });
  await mapping.locator('tbody tr').filter({ has: page.locator('td').filter({ hasText: /^3$/ }) }).getByRole('button').click();
  mapping = page.locator('.xml-cii-regex-rule-card').filter({ has: page.getByRole('heading', { name: 'Rating prefix mapping', exact: true }) });
  await mapping.getByPlaceholder('Prefix', { exact: true }).fill('3');
  await mapping.getByPlaceholder('Rating', { exact: true }).fill('600');
  await mapping.getByRole('button', { name: 'Add', exact: true }).click();
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('xml-cii-regex-config-v1')).ratingSequence.some(([p, r]) => p === '3' && r === '600')));
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('xml-cii-import-masters-v1')).config.rating.ratingSequence.some(([p, r]) => p === '3' && r === '600')));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'XML→CII 2019 Standalone' }).click();
  // The tab can reopen on a remembered phase/subtab. Navigate explicitly
  // to the actual Source loader before selecting the original XML.
  await page.locator('[data-phase="source"]').click();
  await page.locator('[data-sub-tab="loader"]').click();
  await page.locator('input[data-field="source-file"]').setInputFiles(fixturePath);
  // The 41-branch PSI116 source now uses the consolidated physical-mass
  // ledger. Rating and mass are committed by source identity with Save, not
  // by the old Weight Match table's row number.
  await page.locator('[data-phase="weight-match"]').click();
  // The nested keyword/factor rules disclosure is a second summary. Match the intended outer disclosure by label.
  const advanced = page.locator('[data-phase6-advanced] summary').filter({hasText:/Advanced matching rules and physical-mass/});
  await advanced.click();
  await page.locator('#mc-wm-refresh').click();
  await page.locator('[data-phase6-validation]').waitFor({state:'attached'});
  const open = page.locator('[data-phase6-open-review]');
  await open.click();
  const ratings = page.locator('.mc-rigid-review-rating-input:visible');
  const masses = page.locator('.mc-rigid-review-input:visible');
  await ratings.first().waitFor();
  const count=await ratings.count();
  assert.ok(count>1);
  assert.equal(await masses.count(),count);
  const id=await ratings.first().getAttribute('data-review-id');
  assert.ok(id.includes('P8810021'));
  assert.equal(await masses.first().getAttribute('data-review-id'),id);
  assert.equal(await ratings.first().inputValue(),'600','persisted rating prefix');
  const untouched=await ratings.nth(1).inputValue();
  const otherId=await ratings.nth(1).getAttribute('data-review-id');
  const initialMass=await masses.first().inputValue();
  const save=page.locator('[data-mode-a-rigid-apply]');
  await ratings.first().fill('900');
  await ratings.first().blur();
  await masses.first().fill('10.5');
  await masses.first().blur();
  assert.equal(await ratings.nth(1).inputValue(),untouched);
  await save.click();
  await save.waitFor({state:'hidden'});
  await page.locator('[data-phase6-saved-preview-status]').waitFor();
  await open.click();
  await ratings.first().waitFor();
  const indexFor = async key=>ratings.evaluateAll((rs,k)=>rs.findIndex(r=>r.dataset.reviewId===k),key);
  const index=await indexFor(id),other=await indexFor(otherId);
  assert.ok(index>=0 && other>=0 && index!==other);
  assert.equal(await ratings.nth(index).inputValue(),'900');
  assert.equal(await masses.nth(index).getAttribute('data-review-id'),id);
  assert.equal(await masses.nth(index).inputValue(),'10.5');
  assert.equal(await ratings.nth(other).inputValue(),untouched);
  assert.deepEqual(errors,[]);
  const evidence={status:'PASS',fixture:'41 branches / 1654 nodes',rows:count,id,
    editedPrefix:['3','600'],manualRating:900,sourceMassKg:10.5,initialMass,
    untouched:otherId,reopened:true,finalMassAuthorized:false};
  if(process.env.XML_CII_RATING_EVIDENCE_DIR){
    const dir=process.env.XML_CII_RATING_EVIDENCE_DIR;
    await mkdir(dir,{recursive:true});
    await writeFile(path.join(dir,'weight-rating-browser.json'),JSON.stringify(evidence,null,2));
    await page.screenshot({path:path.join(dir,'weight-rating-reopened.png')});
  }
  console.log(JSON.stringify(evidence));
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
