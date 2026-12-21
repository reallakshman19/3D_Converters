import assert from 'node:assert/strict';
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, normalize, resolve } from 'node:path';

const ROOT = resolve('.');
const TIMEOUT = 45_000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
};

export function startAivStaticServer() {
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
    server.listen(0, '127.0.0.1', () => resolvePromise({ server, baseUrl: `http://127.0.0.1:${server.address().port}` }));
  });
}

export async function aivUiClick(locator) {
  await locator.waitFor({ state: 'visible', timeout: TIMEOUT });
  await locator.scrollIntoViewIfNeeded({ timeout: TIMEOUT });
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'clicked control must have non-zero bounding box');
  await locator.click({ timeout: TIMEOUT });
}

export async function ensureAivDisclosureOpen(page, key) {
  const isOpen = await page.locator(`[data-aiv-disclosure-key="${key}"]`).evaluate((el) => Boolean(el.open));
  if (!isOpen) await aivUiClick(page.locator(`[data-aiv-disclosure-key="${key}"] > summary`));
}

export async function triggerAivDownload(page, selector, expectedPattern) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: TIMEOUT }),
    aivUiClick(page.locator(selector).first()),
  ]);
  const filename = download.suggestedFilename();
  assert.match(filename, expectedPattern);
  const path = await download.path();
  return { filename, text: path ? await readFile(path, 'utf8') : '' };
}

export function veridianWorkedExamplesEitDoc() {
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
