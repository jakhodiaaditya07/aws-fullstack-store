const jwt = require('jsonwebtoken');
const env = require('../config/env');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    return next();
  }
  try {
    req.user = jwt.verify(token, env.jwtSecret);
  } catch {
    // Ignore invalid optional tokens; protected routes use requireAuth.
  }
  return next();
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    req.user = jwt.verify(token, env.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required.' });
  }
  return next();
}

module.exports = {
  optionalAuth,
  requireAuth,
  requireAdmin,
};
