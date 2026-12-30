'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');

const logger = require('./config/logger');
const sessionMiddleware = require('./config/session');

const authRoutes = require('./routes/auth.routes');
const publicRoutes = require('./routes/public.routes');
const apiRoutes = require('./routes/api.routes');
const paymentRoutes = require('./routes/payment.routes');

const app = express();

app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);

app.use(helmet());
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(sessionMiddleware);

app.use((req, res, next) => {
  logger.info('incoming_request', {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    requestId: req.get('X-Request-ID') || 'none'
  });
  next();
});

// Frontend files: src/public/index.html, app.js and styles.css
app.use(express.static(path.join(__dirname, 'public')));

// Route modules
app.use('/auth', authRoutes);
app.use('/', publicRoutes);
app.use('/api', apiRoutes);
app.use('/', paymentRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  logger.error('unhandled_error', {
    error: err.message,
    stack: err.stack,
    path: req.path
  });
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
