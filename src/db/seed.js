const { initDatabase, closeDb, getDb } = require('./database');

initDatabase();
const db = getDb();
const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
console.log(`Database ready: ${productCount} products, ${userCount} users.`);
closeDb();
