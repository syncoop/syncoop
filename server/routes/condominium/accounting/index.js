module.exports = function(app, container) {
  require('./exercises')(app, container);
  require('./numbers')(app, container);
  require('./accounts')(app, container);
  require('./entries')(app, container);
}
