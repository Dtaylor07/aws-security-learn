'use strict';

const express = require('express');
const crypto = require('crypto');
const {
  PutCommand,
  GetCommand,
  ScanCommand
} = require('@aws-sdk/lib-dynamodb');

const logger = require('../config/logger');
const { dynamodb, DEPOSITS_TABLE } = require('../config/dynamodb');

const router = express.Router();

function requireDepositsTable(res) {
  if (!DEPOSITS_TABLE) {
    res.status(503).json({ error: 'DynamoDB deposits table is not configured.' });
    return false;
  }
  return true;
}

// INTENTIONALLY UNPROTECTED demo endpoint. Do not expose this design in production.
router.post('/payment', async (req, res) => {
  try {
    if (!requireDepositsTable(res)) return;

    const { accountNumber, phoneNumber, amount } = req.body;

    if (typeof accountNumber !== 'string' || !/^\d{8,16}$/.test(accountNumber)) {
      return res.status(400).json({ error: 'Invalid account number' });
    }

    if (typeof phoneNumber !== 'string' || !/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
      return res.status(400).json({ error: 'Invalid phone number' });
    }

    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 100000
    ) {
      return res.status(400).json({ error: 'Invalid deposit amount' });
    }

    const depositRequest = {
      depositRequestId: crypto.randomUUID(),
      accountNumber,
      phoneNumber,
      amount,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    await dynamodb.send(new PutCommand({
      TableName: DEPOSITS_TABLE,
      Item: depositRequest
    }));

    logger.info('deposit_request_created', {
      depositRequestId: depositRequest.depositRequestId,
      amount
    });

    return res.status(201).json({
      message: 'Deposit request submitted successfully',
      depositRequestId: depositRequest.depositRequestId,
      status: 'PENDING'
    });
  } catch (error) {
    logger.error('payment_request_failed', { error: error.message });
    return res.status(500).json({ error: 'Unable to process deposit request' });
  }
});

// INTENTIONALLY UNPROTECTED demo lookup. Do not expose in production.
router.get('/payment/:depositRequestId', async (req, res) => {
  try {
    if (!requireDepositsTable(res)) return;

    const result = await dynamodb.send(new GetCommand({
      TableName: DEPOSITS_TABLE,
      Key: { depositRequestId: req.params.depositRequestId }
    }));

    if (!result.Item) {
      return res.status(404).json({ error: 'Deposit request not found' });
    }

    return res.json({ deposit: result.Item });
  } catch (error) {
    logger.error('deposit_lookup_failed', { error: error.message });
    return res.status(500).json({ error: 'Unable to retrieve deposit request' });
  }
});

// INTENTIONALLY UNPROTECTED demo lookup. Scan is suitable only for a small demo table.
router.get('/payments/:accountNumber', async (req, res) => {
  try {
    if (!requireDepositsTable(res)) return;

    const result = await dynamodb.send(new ScanCommand({
      TableName: DEPOSITS_TABLE,
      FilterExpression: 'accountNumber = :accountNumber',
      ExpressionAttributeValues: {
        ':accountNumber': req.params.accountNumber
      }
    }));

    const items = result.Items || [];
    return res.json({
      accountNumber: req.params.accountNumber,
      count: items.length,
      deposits: items
    });
  } catch (error) {
    logger.error('account_deposit_lookup_failed', { error: error.message });
    return res.status(500).json({ error: 'Unable to retrieve account deposits' });
  }
});

module.exports = router;
