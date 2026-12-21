import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.dirname(fileURLToPath(import.meta.url));
const browserPath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const filename = path.resolve(root, '.' + decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
    if (!filename.startsWith(root + path.sep)) throw new Error('Bad path');
    const bytes = await fs.readFile(filename);
    res.setHeader('content-type', types[path.extname(filename)] || 'application/octet-stream');
    res.end(bytes);
  } catch { res.statusCode = 404; res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: browserPath, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/');
  assert.match(await page.locator('h1').innerText(), /ОДИН БРАУЗЕР/);
  assert.equal(await page.locator('html').getAttribute('lang'), 'ru');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.locator('.language').click();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.match(await page.locator('h1').innerText(), /ONE BROWSER/);
  await page.goto(base + '/interfaces/');
  await page.getByRole('tab', { name: 'Firefox' }).click();
  assert.match(await page.locator('#profile-image').getAttribute('src'), /firefox1280/);
  await page.goto(base + '/download/');
  assert.equal(await page.locator('h1').innerText(), 'Загрузить VOID');
  assert.deepEqual(errors, []);
  console.log('PASS: Russian default, English switch, mobile layout, profile switch, download page');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
