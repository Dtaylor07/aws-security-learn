'use strict';

require('dotenv').config();

const app = require('./app');
const logger = require('./config/logger');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  logger.info('server_started', {
    port: PORT,
    host: HOST,
    environment: process.env.NODE_ENV || 'development'
  });
});
