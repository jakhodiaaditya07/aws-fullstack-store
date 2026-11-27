const express = require('express');
const { getDb } = require('../db/database');

const router = express.Router();

router.get('/', (_req, res) => {
  try {
    const db = getDb();
    db.prepare('SELECT 1 AS ok').get();
    return res.json({
      status: 'ok',
      service: 'aws-fullstack-store',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      status: 'error',
      error: 'Database unavailable',
      details: err.message,
    });
  }
});

module.exports = router;
