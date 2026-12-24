import Axe from 'axe';
import Cabin from 'cabin';

const cabin = new Cabin({
  logger: new Axe({
    appInfo: false,
    silent: process.env.NODE_ENV === 'test'
  })
});

// Cabin adds its own properties to the logged objects: always give it a copy
function log(level) {
  return (message, meta) => cabin[level](message, (meta !== null && typeof meta === 'object') ? { ...meta } : meta);
}

export default {
  middleware: cabin.middleware,
  debug: log('debug'),
  info: log('info'),
  warn: log('warn'),
  error: log('error')
};
