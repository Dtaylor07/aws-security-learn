'use strict';

const logger = require('../config/logger');

function requireGroup(groupName) {
  return (req, res, next) => {
    if (!req.user || !req.user.groups.includes(groupName)) {
      logger.warn('authorization_denied', {
        user: req.user?.sub || 'unknown',
        requiredGroup: groupName,
        path: req.path
      });

      return res.status(403).json({ error: 'Forbidden' });
    }

    return next();
  };
}

module.exports = requireGroup;
