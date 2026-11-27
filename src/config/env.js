const path = require('path');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });

const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: process.env.DB_PATH || path.join(process.cwd(), 'data', 'store.db'),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  allowedOrigin: process.env.ALLOWED_ORIGIN || '*',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@novamarket.local').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin123!ChangeMe',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'dev-only-insecure-secret-change-me') {
  console.warn('[WARN] Using default JWT_SECRET in production. Set JWT_SECRET in .env!');
}

module.exports = env;
