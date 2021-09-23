const Cabin = require('cabin');
const Bree = require('bree');

module.exports = function(app) {
  const bree = new Bree({
    logger: new Cabin(),
    jobs: [
      {
        name: 'fundraisings',
        interval: 'every 12 hours'
      }
    ]
  });

  bree.start();
}
