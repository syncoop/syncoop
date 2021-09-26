const Container = require('../container');

module.exports = function(app, logger) {
  /**
   * @openapi
   * /:
   *   get:
   *     description: Get the server name. Can be used as a simple test the server is running properly.
   *     responses:
   *       200:
   *         description: Returns the server name.
   */
  app.get('/', (req, res) => {
    res.json({
        message: 'Syncoop Server'
    });
  });

  require('./user')(app, Container);
  require('./accounting')(app, Container);
  require('./expensecategory')(app, Container);
  require('./hoa')(app, Container);
  require('./condominium')(app, Container);
  require('./notification')(app, Container);
}
