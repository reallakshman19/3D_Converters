"""From repository root, run with Python Playwright and CHROMIUM_PATH set."""
import http.server
import json
import os
import threading
import xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright

FIRST = {(130, 160), (640, 670), (1900, 1930), (2070, 2100)}
PIPE = {(30, 39), (1040, 1050), (1630, 1640), (2240, 2250), (2840, 2850),
        (3380, 3390), (3480, 10000), (3590, 3599), (3880, 3889), (4220, 4230),
        (4890, 4900), (5480, 5490), (6120, 6130), (6780, 6790), (7150, 7160), (7830, 7840)}


def check(browser, url, source, targets, kind, warning):
    page = browser.new_page()
    page.route("https://**/*", lambda route: route.abort())
    page.goto(url, wait_until="domcontentloaded")
    page.locator('[data-tab="xml-cii-2019-standalone"]').click()
    page.locator('[data-phase="source"]').click()
    page.locator('[data-field=source-file]').first.set_input_files(Path('Benchmarks') / source)
    page.get_by_text("Active Source: Loaded", exact=False).first.wait_for()
    page.locator('[data-phase="run"]').click()
    assert page.locator('[data-plain-pipe-switch]').first.get_attribute("aria-checked") == "true"
    page.locator('[data-active-phase=run] [data-action=run]').first.click()
    cii = page.locator('[data-action=download-cii]:enabled').first
    cii.wait_for(timeout=180000)
    lines = page.locator('body').inner_text().splitlines()
    message = next(line for line in lines if warning + ':' in line)
    assert all(f'{a}-{b}' in message for a, b in targets)
    with page.expect_download() as out:
        cii.click()
    assert b'#$ ELEMENTS' in out.value.path().read_bytes()
    with page.expect_download() as iso:
        page.locator('[data-action=download-uxml]:enabled').first.click()
    items = ET.parse(iso.value.path()).findall('Components/Item')
    rows = [json.loads(item.attrib['data']).get('rawAttributes', {}) for item in items]
    hits = {(r.get('CII-FROM-NODE'), r.get('CII-TO-NODE')) for r in rows if r.get('CII-ELEMENT-TYPE') == kind}
    assert targets <= hits, targets - hits
    print(source, len(targets), kind, warning, 'PASS CII and UXML')
    page.close()


with http.server.ThreadingHTTPServer(('127.0.0.1', 0), http.server.SimpleHTTPRequestHandler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'])
        check(browser, url, '1885Sjson/FirstpassXML', FIRST, 'RIGID', 'CII_RIGID_RETAINED')
        check(browser, url, 'EF-05-PRO.TEST.xml', PIPE, 'PIPE', 'CII_PIPE_WALL')
        browser.close()
    server.shutdown()
