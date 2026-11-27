const env = require('./config/env');
const { initDatabase, closeDb } = require('./db/database');
const { createApp } = require('./app');

initDatabase();
const app = createApp();

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`NovaMarket server listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
