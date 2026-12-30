'use strict';

const express = require('express');
const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    application: 'TaylorCloud Security Demo',
    timestamp: new Date().toISOString()
  });
});

router.get('/api/public', (req, res) => {
  res.json({ message: 'This is a publicly accessible endpoint' });
});

module.exports = router;
