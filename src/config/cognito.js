'use strict';

const { CognitoJwtVerifier } = require('aws-jwt-verify');

const USER_POOL_ID = (process.env.COGNITO_USER_POOL_ID || '').trim();
const CLIENT_ID = (process.env.COGNITO_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.COGNITO_CLIENT_SECRET || '').trim();
const CALLBACK_URL = (process.env.COGNITO_CALLBACK_URL || '').trim();
const LOGOUT_URL = (process.env.COGNITO_LOGOUT_URL || '').trim();
const COGNITO_SCOPES = (process.env.COGNITO_SCOPES || 'openid email profile')
  .split(/\s+/)
  .filter(Boolean);

let COGNITO_DOMAIN;

try {
  const domainUrl = new URL((process.env.COGNITO_DOMAIN || '').trim());
  if (domainUrl.protocol !== 'https:') {
    throw new Error('COGNITO_DOMAIN must use HTTPS.');
  }
  COGNITO_DOMAIN = domainUrl.origin;
} catch (error) {
  throw new Error(`Invalid COGNITO_DOMAIN: ${error.message}`);
}

if (!USER_POOL_ID || !CLIENT_ID || !CALLBACK_URL || !LOGOUT_URL) {
  throw new Error(
    'Missing Cognito configuration. Set COGNITO_USER_POOL_ID, COGNITO_CLIENT_ID, COGNITO_CALLBACK_URL and COGNITO_LOGOUT_URL.'
  );
}

try {
  new URL(CALLBACK_URL);
  new URL(LOGOUT_URL);
} catch {
  throw new Error('COGNITO_CALLBACK_URL and COGNITO_LOGOUT_URL must be valid URLs.');
}

const idTokenVerifier = CognitoJwtVerifier.create({
  userPoolId: USER_POOL_ID,
  tokenUse: 'id',
  clientId: CLIENT_ID
});

const accessTokenVerifier = CognitoJwtVerifier.create({
  userPoolId: USER_POOL_ID,
  tokenUse: 'access',
  clientId: CLIENT_ID
});

module.exports = {
  USER_POOL_ID,
  CLIENT_ID,
  CLIENT_SECRET,
  COGNITO_DOMAIN,
  CALLBACK_URL,
  LOGOUT_URL,
  COGNITO_SCOPES,
  idTokenVerifier,
  accessTokenVerifier
};
