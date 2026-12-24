import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import logger from './logger.js';
import routes from './routes/index.js';

const app = express();

app.use(morgan('tiny', { skip: () => process.env.NODE_ENV === 'test' }));
app.use(cors({ origin: true }));
app.use(express.json());
app.use(logger.middleware);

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
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(specs, { explorer: true })
);

routes(app, logger);

export default app;
