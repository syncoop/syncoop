import { preview } from '../../client/node_modules/vite/dist/node/index.js';
import { generate } from '../../client/scripts/public-site.mjs';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import path from 'node:path';

for (const enabled of [false, true]) {
  const home = generate(enabled).get('fr/index.html');
  const links = [...home.matchAll(/<a class="cta" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, enabled
    ? ['/demo/copropriete', '/demo/copropriete', '/demo/sci', '/demo/location']
    : ['copro', 'sci', 'location'].map(type => '/fr/demonstration/#' + type));
}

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
    const used = new Set();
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
      const pictures = await page.$$eval('.fr-content figure img', async images => {
        await Promise.all(images.map(image => {
          image.loading = 'eager';
          return image.decode();
        }));
        return images.map(image => image.getAttribute('src'));
      });
      if (url === '/fr/auto-hebergement/') {
        assert.deepEqual(pictures, ['/visuels/fr/installation.svg']);
      } else if (await page.$('.walkthrough')) {
        assert.equal(pictures.length, 2, url);
        for (const src of pictures) {
          assert.ok(!used.has(src), 'Repeated guide screenshot ' + src);
          used.add(src);
        }
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
    }
    console.log('OK', width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await site.close();
}
