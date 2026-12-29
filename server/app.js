import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import config from './config.js';
import container from './container.js';
import logger from './logger.js';
import caldavRoutes from './routes/caldav.js';
import { sendError } from './routes/errors.js';
import demoRoutes from './routes/demo.js';
import routes from './routes/index.js';
import { SESSION_HEADER } from './services/AuthenticationService.js';

const app = express();
app.set('trust proxy', config.trustProxy);

// Some addresses contain a code which gives an access, or an email address: they must not be in the logs
const SECRET_PATHS = /^(\/(?:auth\/(?:confirm|confirmemail|lostpassword|resetpassword)|vote|delivery|sign|pay|bank\/callback))\/.*/;
export const getLoggedUrl = (url) => url.split('?')[0].replace(SECRET_PATHS, '$1/***');
morgan.token('path', (req) => getLoggedUrl(req.originalUrl));

app.use(morgan(':method :path :status :res[content-length] - :response-time ms', { skip: () => process.env.NODE_ENV === 'test' }));
app.use(helmet());
caldavRoutes(app, container);
// Only the website can use the API from a browser
app.use(cors({ origin: [...new Set([config.websiteRoot, config.pdfRoot].map((url) => new URL(url).origin))], exposedHeaders: [SESSION_HEADER] }));
demoRoutes(app, process.env.DEMO_ENABLED === 'true');
app.use(express.json());

const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Syncoop API",
      version: "0.1.0",
      description:
        "Syncoop API - Free your condominium, valorize your estate.",
      license: {
        name: "AGPL",
        url: "https://www.gnu.org/licenses/agpl-3.0.en.html",
      },
      contact: {
        name: "Syncoop",
        url: "https://syncoop.org",
        email: "info@syncoop.org",
      },
    },
    servers: [
      {
        url: "https://api.syncoop.org",
        description: "Production Server"
      },
      {
        url: "http://localhost:4000/",
        description: "Development Server"
      }
    ],
  },
  apis: ["./routes/*.js"],
};

const specs = swaggerJsdoc(swaggerOptions);
// The description of the API is only for the developers
if (process.env.NODE_ENV !== 'production') {
  app.use(
    "/api-docs",
    swaggerUi.serve,
    swaggerUi.setup(specs, { explorer: true })
  );
}

routes(app, logger);

// What the routes did not handle, without any detail for the client
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }
  sendError(res, error);
});

export default app;
