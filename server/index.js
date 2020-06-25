const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const morgan = require('morgan');
const config = require('./config.js');

const app = express();

app.use(morgan('tiny'));
app.use(cors({ origin: true }));
app.use(bodyParser.json());

require('./routes')(app);

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`listening on ${port}`);
});
