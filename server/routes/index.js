import Container from '../container.js';

import userRoutes from './user.js';
import accountingRoutes from './accounting.js';
import expensecategoryRoutes from './expensecategory.js';
import hoaRoutes from './hoa.js';
import condominiumRoutes from './condominium/index.js';
import notificationRoutes from './notification.js';

export default function (app, logger) {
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

  userRoutes(app, Container);
  accountingRoutes(app, Container);
  expensecategoryRoutes(app, Container);
  hoaRoutes(app, Container);
  condominiumRoutes(app, Container);
  notificationRoutes(app, Container);
}
