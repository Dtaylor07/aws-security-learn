'use strict';

const session = require('express-session');

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';
const SESSION_SECRET = (process.env.SESSION_SECRET || '').trim();

if (SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must contain at least 32 characters.');
}

// express-session's MemoryStore is suitable for local learning/testing only.
// Use a shared session store (for example Redis or a properly maintained
// DynamoDB session-store adapter) before deploying multiple ECS tasks.
if (IS_PRODUCTION) {
  throw new Error(
    'This sample is configured for local development. Configure a shared production session store before setting NODE_ENV=production.'
  );
}

module.exports = session({
  name: 'taylorcloud.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 1000
  }
});
