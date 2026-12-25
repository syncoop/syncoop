import { createRequire } from 'node:module';
import path from 'node:path';
import { createWorker } from 'tesseract.js';
import { RuleError } from '../errors.js';

// The French data is installed with the server: nothing is downloaded, nor sent
const langPath = path.join(path.dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
const TIMEOUT = 60000;
const MAX_WAITING = 5;
let queue = Promise.resolve();
let waiting = 0;

async function run(images) {
  let worker;
  let timer;
  let fail;
  const failure = new Promise((_, reject) => {
    fail = reject;
    timer = setTimeout(() => reject(new RuleError('invoice_unreadable', 'This document cannot be read.')), TIMEOUT);
  });
  failure.catch(() => {});
  const reading = (async () => {
    // Without this handler, a picture which cannot be read would stop the server
    worker = await createWorker('fra', 1, { langPath, cacheMethod: 'none', errorHandler: (error) => fail(new Error('The characters are not read: ' + error)) });
    await worker.setParameters({ debug_file: '/dev/null' });
    const texts = [];
    for (const image of images) {
      texts.push((await worker.recognize(image, { rotateAuto: true })).data.text);
    }
    return texts.join('\n');
  })();
  reading.catch(() => {});
  try {
    return await Promise.race([reading, failure]);
  } finally {
    clearTimeout(timer);
    // Not waited for: it can still be starting
    if (worker) {
      worker.terminate().catch(() => {});
    } else {
      reading.finally(() => worker?.terminate()).catch(() => {});
    }
  }
}

/** Text of pictures. It uses a whole processor: one document at a time. */
export function recognize(images) {
  if (waiting >= MAX_WAITING) {
    throw new RuleError('invoice_busy', 'Too many documents are being read, try again in a minute.');
  }
  waiting++;
  const result = queue.then(() => run(images)).finally(() => waiting--);
  queue = result.catch(() => {});
  return result;
}
