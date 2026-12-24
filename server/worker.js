import path from 'node:path';
import Bree from 'bree';
import logger from './logger.js';

export default function () {
  const bree = new Bree({
    logger: logger,
    root: path.join(import.meta.dirname, 'jobs'),
    jobs: [
      {
        name: 'fundraisings',
        interval: 'every 12 hours'
      },
      {
        name: 'sci',
        interval: 'every 12 hours'
      }
    ]
  });

  return bree.start();
}
