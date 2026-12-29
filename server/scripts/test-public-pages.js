import { preview } from '../../client/node_modules/vite/dist/node/index.js';
import { generate } from '../../client/scripts/public-site.mjs';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import path from 'node:path';

const site = await preview({
  root: path.resolve(import.meta.dirname, '../../client'),
  preview: { host: '127.0.0.1', port: 0 }
});
const root = 'http://127.0.0.1:' + site.httpServer.address().port;
let browser;
try {
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  for (const width of [375, 1440]) {
    await page.setViewport({ width, height: 900 });
    for (const key of generate().keys()) {
      if (!key.endsWith('html')) continue;
      const url = '/' + key.replace('index.html', '');
      await page.goto(root + url);
      assert.equal(await page.evaluate(() => document.querySelector('link[rel=canonical]')?.href), 'https://syncoop.org' + url);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
      assert.equal(await page.evaluate(() => document.querySelectorAll('h1').length), 1);
      if (url.includes('demonstration')) {
        await page.$$eval('section', sections => {
          for (const section of sections) {
            const input = section.querySelector('input');
            input.value = 2000;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
        });
        const amounts = await page.$$eval('output', els => els.map(e => e.textContent.replace(/\s/g, '').replace(/[^0-9,]/g, '')));
        assert.deepEqual(amounts, ['250,00', '700,00', '1953,00']);
      }
    }
    console.log('OK', width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await site.close();
}
