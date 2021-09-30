const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const morgan = require('morgan');
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const config = require('./config.js');
const Cabin = require('cabin');

const app = express();
const logger = new Cabin();

app.use(morgan('tiny'));
app.use(cors({ origin: true }));
app.use(bodyParser.json());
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

require('./routes')(app, logger);
require('./worker')(app);

const port = process.env.PORT || 4000;
if (!process.env.WEBSITE_ROOT) {
  process.env.WEBSITE_ROOT = 'http://localhost:8080';
}
app.listen(port, () => {
  console.log(`listening on ${port}`);
});
