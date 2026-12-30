import { expect } from 'chai';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { extractText, renderPageAsImage } from 'unpdf';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { context } from './setup.js';

// Optional browser test, run on the disposable local database only.
export async function withTestWebsite(task) {
  if (process.env.TEST_API_BASE) throw new Error('Use a disposable local test server.');
  const { default: config } = await import('../config.js');
  const root = path.resolve(import.meta.dirname, '../../client');
  const resolveClient = createRequire(path.join(root, 'package.json')).resolve;
  const { createServer } = await import(pathToFileURL(resolveClient('vite')));
  const web = await createServer({
    root, logLevel: 'error', envFile: false,
    define: { 'import.meta.env.VITE_API_BASE': JSON.stringify('/__api') },
    server: { host: '127.0.0.1', port: 0, hmr: false, proxy: {
      '/__api': { target: context.baseUrl, rewrite: url => url.slice(6) }
    } }
  });
  const previous = config.pdfRoot;
  try {
    await web.listen();
    config.pdfRoot = 'http://127.0.0.1:' + web.httpServer.address().port;
    return await task(config.pdfRoot);
  } finally {
    config.pdfRoot = previous;
    await web.close();
  }
}

export async function renderAnnexes(c, exerciseid, large = false) {
  return withTestWebsite(async () => {
    const { default: container } = await import('../container.js');
    const user = await container.get('user').getById(c.admin._id);
    const file = await container.get('document').printPage('statements', {
      condoid: c.condo._id, exerciseid
    }, { ...user, language: 'fr' }, '#statements');
    const { text } = await extractText(new Uint8Array(file));
    const pages = text.map(page => page.replace(/\s+/g, ' '));
    if (large) {
      expect(pages.length).to.be.greaterThan(5);
      if (process.env.PREVIEW_ANNEX_PDF === '1') {
        const folder = await mkdtemp(path.join(tmpdir(), 'syncoop-annexes-'));
        await writeFile(path.join(folder, 'annexes.pdf'), file);
        for (let page = 4; page <= pages.length; page++) {
          const image = await renderPageAsImage(new Uint8Array(file), page, { canvasImport: () => import('@napi-rs/canvas'), scale: 1 });
          await writeFile(path.join(folder, page + '.png'), Buffer.from(image));
        }
        console.log(folder, pages.length);
      }
      return pages;
    }
    expect(pages).to.have.length(5);
    expect(pages[0]).to.include('1 rue du Test 67000 Strasbourg');
    for (const [index, title] of ['État financier', 'Compte de gestion', 'Opérations courantes', 'Travaux', 'Travaux'].entries()) {
      expect(pages[index]).to.include((index + 1) + '. ' + title);
    }
    return pages;
  });
}
