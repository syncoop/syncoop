import operationsRoutes from './operations.js';
import auditRoutes from './audit.js';
import Container from '../container.js';

import userRoutes from './user.js';
import accountingRoutes from './accounting.js';
import expensecategoryRoutes from './expensecategory.js';
import driveRoutes from './drive.js';
import hoaRoutes from './hoa.js';
import condominiumRoutes from './condominium/index.js';
import deliveryRoutes from './delivery.js';
import signRoutes from './sign.js';
import oauthRoutes from './oauth.js';
import payRoutes from './pay.js';
import planRoutes from './plan.js';
import legalrateRoutes from './legalrate.js';
import moduleRoutes from './module.js';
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

  /**
   * @openapi
   * /health:
   *   get:
   *     description: State of the server, for a monitoring.
   *     responses:
   *       200:
   *         description: Everything works.
   *       503:
   *         description: Something needs attention, see the checks.
   */
  app.get('/health', async (req, res) => {
    const state = await Container.get('health').getState();
    res.set('Cache-Control', 'no-store').status(state.status === 'ok' ? 200 : 503).json(state);
  });

  auditRoutes(app, Container, logger);
  operationsRoutes(app, Container);
  userRoutes(app, Container);
  accountingRoutes(app, Container);
  expensecategoryRoutes(app, Container);
  driveRoutes(app, Container);
  hoaRoutes(app, Container);
  condominiumRoutes(app, Container);
  notificationRoutes(app, Container);
  deliveryRoutes(app, Container);
  signRoutes(app, Container);
  payRoutes(app, Container);
  oauthRoutes(app, Container);
  planRoutes(app, Container);
  legalrateRoutes(app, Container);
  moduleRoutes(app, Container);
}
