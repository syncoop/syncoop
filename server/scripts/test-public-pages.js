import { preview } from '../../client/node_modules/vite/dist/node/index.js';
import { generate } from '../../client/scripts/public-site.mjs';
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import path from 'node:path';

for (const enabled of [false, true]) {
  const files = generate(enabled);
  const home = files.get('fr/index.html');
  assert.ok([...files.values()].every(content => !content.includes('/fr/demonstration')));
  assert.ok(!files.has('fr/demonstration/index.html'));
  for (const id of ['copro', 'sci', 'location', 'mandataire', 'agence']) assert.ok(home.includes('id="' + id + '"'));
  assert.equal((home.match(/<figure>/g) || []).length, 22);
  assert.equal((home.match(/<img [^>]+src="\/visuels\/fr\/agence-/g) || []).length, 6);
  for (const screen of ['agence-sale', 'agence-inbox', 'mandataire-sale']) assert.ok(home.includes('/visuels/fr/' + screen + '.webp'));
  const links = [...home.matchAll(/<a class="cta" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, enabled
    ? ['/demo/copropriete', '/demo/sci', '/demo/location', '/demo/mandataire', '/demo/agence']
    : ['copro', 'sci', 'location', 'mandataire', 'agence'].map(type => '/fr/#' + type));
}

const site = await preview({
  root: path.resolve(import.meta.dirname, '../../client'),
  preview: { host: '127.0.0.1', port: 0 }
});
const root = 'http://127.0.0.1:' + site.httpServer.address().port;
let browser;
try {
  for (const suffix of ['', '/', '/index.html']) {
    const response = await fetch(root + '/fr/demonstration' + suffix, { redirect: 'manual' });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), '/fr/');
  }
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setJavaScriptEnabled(false);
  const urls = [...(await (await fetch(root + '/sitemap.xml')).text()).matchAll(/<loc>https:\/\/syncoop\.org([^<]+)<\/loc>/g)].map(match => match[1]);
  for (const url of ['/', '/about', '/help', '/tarifs', '/fr/']) assert.ok(urls.includes(url));
  for (const url of [...urls, '/home']) {
    await page.goto(root + url);
    assert.equal(await page.$$eval('h1', nodes => nodes.length), 1, url);
    assert.equal(await page.$eval('link[rel=canonical]', link => link.href), 'https://syncoop.org' + (url === '/home' ? '/' : url));
    assert.ok(await page.$eval('#app', el => el.innerText.length > 300), url);
    assert.ok(await page.$eval('script[type="application/ld+json"]', el => JSON.parse(el.textContent).url));
    assert.ok(await page.$('a[href="/fr/"]'), url);
  }
  await page.goto(root + '/login');
  assert.ok(await page.$('meta[name=robots][content=noindex]'));
  assert.equal(await page.$('link[rel=canonical]'), null);
  await page.setJavaScriptEnabled(true);
  // This static preview has no API. Exercise self-hosting and Premium-only hosting.
  let pricing = { enabled: false, hosting: 'self-hosted' };
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    const reply = data => request.respond({ contentType: 'application/json', body: JSON.stringify(data) });
    if (url.pathname.endsWith('/plan/pricing')) return reply(pricing);
    if (url.pathname.endsWith('/plan/estimate')) return reply({ price: 100, rate: 20, vat: 20, total: 120 });
    return request.continue();
  });
  await page.goto(root + '/tarifs');
  await page.waitForSelector('.v-application main h2');
  assert.equal(await page.$('.v-app-bar a[href="/tarifs"]'), null);
  assert.equal(await page.$('main [aria-pressed]'), null);
  pricing = { enabled: true, hosting: 'saas', months: 12, offers: [{ name: 'Premium', level: 'premium', price: 100 }] };
  await page.goto(root + '/tarifs');
  await page.waitForSelector('.v-app-bar a[href="/tarifs"]');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('120'));
  assert.equal(await page.$$eval('table.comparison thead th', nodes => nodes.length), 3);
  for (const path of ['/', '/home', '/help', '/about']) {
    await page.goto(root + path);
    await page.waitForSelector('.v-application h1');
    assert.equal(await page.$$eval('h1', nodes => nodes.length), 1);
  }
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  for (const width of [375, 1440]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(root + '/tarifs');
    await page.waitForSelector('.v-app-bar a[href="/tarifs"]');
    await page.waitForFunction(() => document.querySelector('main').innerText.includes('120'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('.v-app-bar .v-btn')].every(button => button.getBoundingClientRect().right <= innerWidth + 1)), 'Pricing layout at ' + width);
    const used = new Set();
    for (const key of generate().keys()) {
      if (!key.startsWith('fr/') || !key.endsWith('html')) continue;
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
