'use strict';

const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

const logger = require('../config/logger');
const {
  CLIENT_ID,
  CLIENT_SECRET,
  COGNITO_DOMAIN,
  CALLBACK_URL,
  LOGOUT_URL,
  COGNITO_SCOPES,
  idTokenVerifier,
  accessTokenVerifier
} = require('../config/cognito');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many login requests. Please try again later.' }
});

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => error ? reject(error) : resolve());
  });
}

function constantTimeEqual(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string') return false;

  const a = Buffer.from(first);
  const b = Buffer.from(second);

  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// GET /auth/login - send the browser to Cognito Managed Login.
router.get('/login', loginLimiter, async (req, res, next) => {
  try {
    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    req.session.oauth = {
      state,
      nonce,
      codeVerifier,
      createdAt: Date.now()
    };

    const authorizeUrl = new URL(`${COGNITO_DOMAIN}/oauth2/authorize`);
    authorizeUrl.search = new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: CALLBACK_URL,
      scope: COGNITO_SCOPES.join(' '),
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    }).toString();

    await saveSession(req);
    return res.redirect(authorizeUrl.toString());
  } catch (error) {
    return next(error);
  }
});

// GET /auth/callback - exchange Cognito's authorization code for tokens.
router.get('/callback', async (req, res) => {
  try {
    if (req.query.error) {
      logger.warn('cognito_login_rejected', {
        error: req.query.error
      });
      return res.status(401).json({
        error: 'Cognito authentication was not completed.',
        detail: req.query.error_description || req.query.error
      });
    }

    const { code, state } = req.query;
    if (typeof code !== 'string' || typeof state !== 'string') {
      return res.status(400).json({ error: 'Missing authorization code or state.' });
    }

    const oauth = req.session?.oauth;
    if (!oauth) {
      return res.status(400).json({
        error: 'Login session not found. Start again at /auth/login.'
      });
    }

    if (Date.now() - oauth.createdAt > 10 * 60 * 1000) {
      delete req.session.oauth;
      return res.status(400).json({ error: 'Login request expired. Please try again.' });
    }

    if (!constantTimeEqual(state, oauth.state)) {
      logger.warn('cognito_state_validation_failed');
      return res.status(400).json({ error: 'Invalid OAuth state.' });
    }

    const tokenBody = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: CLIENT_ID,
      code,
      redirect_uri: CALLBACK_URL,
      code_verifier: oauth.codeVerifier
    });

    const tokenHeaders = {
      'Content-Type': 'application/x-www-form-urlencoded'
    };

    // A confidential app client must authenticate with its matching secret.
    // A public app client has no secret and uses PKCE plus client_id.
    if (CLIENT_SECRET) {
      const basicCredentials = Buffer
        .from(`${CLIENT_ID}:${CLIENT_SECRET}`, 'utf8')
        .toString('base64');
      tokenHeaders.Authorization = `Basic ${basicCredentials}`;
    }

    const tokenResponse = await fetch(`${COGNITO_DOMAIN}/oauth2/token`, {
      method: 'POST',
      headers: tokenHeaders,
      body: tokenBody
    });

    const tokenData = await tokenResponse.json().catch(() => ({}));

    if (!tokenResponse.ok) {
      // Never log the client secret, authorization header, or token response body.
      logger.error('cognito_token_exchange_failed', {
        status: tokenResponse.status,
        cognitoError: tokenData.error || 'unknown_error',
        clientSecretConfigured: Boolean(CLIENT_SECRET)
      });

      return res.status(502).json({
        error: 'Unable to exchange Cognito authorization code.',
        detail: tokenData.error || 'token_endpoint_error',
        hint: tokenData.error === 'invalid_client_secret'
          ? 'Check that COGNITO_CLIENT_ID and COGNITO_CLIENT_SECRET belong to the same Cognito app client.'
          : undefined
      });
    }

    if (!tokenData.access_token || !tokenData.id_token) {
      return res.status(502).json({ error: 'Cognito did not return the expected tokens.' });
    }

    const idPayload = await idTokenVerifier.verify(tokenData.id_token);
    if (!constantTimeEqual(idPayload.nonce, oauth.nonce)) {
      return res.status(401).json({ error: 'Invalid OIDC nonce.' });
    }

    const accessPayload = await accessTokenVerifier.verify(tokenData.access_token);

    // Rotate the session ID after successful authentication (session fixation defense).
    await regenerateSession(req);

    const expiresIn = Number(tokenData.expires_in) || 3600;
    req.session.accessToken = tokenData.access_token;
    req.session.user = {
      sub: idPayload.sub,
      email: idPayload.email || null,
      username: idPayload['cognito:username'] || idPayload.username || null,
      groups: accessPayload['cognito:groups'] || []
    };
    req.session.cookie.maxAge = Math.min(expiresIn * 1000, 60 * 60 * 1000);

    await saveSession(req);

    logger.info('cognito_login_success', { user: idPayload.sub });
    return res.redirect('/');
  } catch (error) {
    logger.error('cognito_callback_failed', { reason: error.message });
    return res.status(401).json({ error: 'Cognito authentication failed.' });
  }
});

// GET /auth/logout - destroy the local session, then sign out at Cognito.
router.get('/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);

    res.clearCookie('taylorcloud.sid', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/'
    });

    const logoutUrl = new URL(`${COGNITO_DOMAIN}/logout`);
    logoutUrl.search = new URLSearchParams({
      client_id: CLIENT_ID,
      logout_uri: LOGOUT_URL
    }).toString();

    return res.redirect(logoutUrl.toString());
  });
});

module.exports = router;
