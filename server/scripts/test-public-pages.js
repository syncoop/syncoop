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
      await page.waitForSelector('.fr-content h1');
      assert.equal(await page.evaluate(() => document.querySelector('link[rel=canonical]')?.href), 'https://syncoop.org' + url);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
      assert.equal(await page.evaluate(() => document.querySelectorAll('h1').length), 1);
      await page.waitForSelector('.app-footer', { timeout: 5000 });
      await page.waitForSelector('.fr-content h1');
      assert.ok(await page.$('.v-app-bar .top-logo-link'));
      assert.ok(await page.$('.app-footer a[href="/legal"]'));
      assert.ok(await page.$('.v-app-bar .v-btn'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
    }
    console.log('OK', width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await site.close();
}
