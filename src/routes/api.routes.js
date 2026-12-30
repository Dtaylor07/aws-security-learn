'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const authenticateToken = require('../middleware/authenticate');
const requireGroup = require('../middleware/require-group');

const router = express.Router();

router.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
}));

router.get('/profile', authenticateToken, (req, res) => {
  res.json({
    message: 'Authentication successful',
    user: req.user
  });
});

router.get('/admin', authenticateToken, requireGroup('Admins'), (req, res) => {
  res.json({
    message: 'Admin access granted',
    user: req.user.sub
  });
});

module.exports = router;
