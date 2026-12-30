'use strict';

const logger = require('../config/logger');
const { accessTokenVerifier } = require('../config/cognito');

async function authenticateToken(req, res, next) {
  try {
    const authorization = req.get('Authorization');
    let token;

    // Supports both Postman/API Bearer tokens and browser sessions.
    if (authorization) {
      if (!authorization.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Invalid Authorization header' });
      }
      token = authorization.slice('Bearer '.length).trim();
    } else {
      token = req.session?.accessToken;
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const payload = await accessTokenVerifier.verify(token);

    req.user = {
      sub: payload.sub,
      clientId: payload.client_id,
      username: payload.username || payload['cognito:username'] || null,
      scopes: payload.scope || '',
      groups: payload['cognito:groups'] || []
    };

    return next();
  } catch (error) {
    logger.warn('authentication_failed', {
      path: req.path,
      reason: error.message
    });

    return res.status(401).json({
      error: 'Invalid or expired access token'
    });
  }
}

module.exports = authenticateToken;
