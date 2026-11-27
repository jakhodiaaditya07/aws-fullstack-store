const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const env = require('../config/env');

let dbInstance = null;

const INITIAL_PRODUCTS = [
  {
    name: 'Aether ANC Wireless Headphones',
    slug: 'aether-anc-wireless-headphones',
    category: 'Audio',
    price_cents: 18900,
    stock: 24,
    badge: 'Bestseller',
    accent_color: '#4f46e5',
    icon: 'headphones',
    description: 'Studio-grade active noise cancellation, 42-hour battery life, and spatial audio tuned for crisp vocals and deep bass.',
  },
  {
    name: 'Kinetix Mechanical Keyboard 75%',
    slug: 'kinetix-mechanical-keyboard-75',
    category: 'Workspace',
    price_cents: 12900,
    stock: 18,
    badge: 'New',
    accent_color: '#0f766e',
    icon: 'keyboard',
    description: 'Gasket-mounted aluminum frame with hot-swappable tactile switches, PBT keycaps, and tri-mode wireless connectivity.',
  },
  {
    name: 'Pulse Pro Titanium Smartwatch',
    slug: 'pulse-pro-titanium-smartwatch',
    category: 'Wearables',
    price_cents: 24900,
    stock: 12,
    badge: 'Limited',
    accent_color: '#1d4ed8',
    icon: 'watch',
    description: 'AMOLED sapphire display, dual-band GPS, 10-day battery, and continuous heart-rate & sleep recovery insights.',
  },
  {
    name: 'Lumen Minimal Desk Lamp',
    slug: 'lumen-minimal-desk-lamp',
    category: 'Workspace',
    price_cents: 6800,
    stock: 35,
    badge: 'Popular',
    accent_color: '#b45309',
    icon: 'lamp',
    description: 'Stepless color-temperature dimming (2700K-6500K) with asymmetric glare-free optics for late-night focus sessions.',
  },
  {
    name: 'Orbit 140W GaN Travel Charger',
    slug: 'orbit-140w-gan-travel-charger',
    category: 'Accessories',
    price_cents: 5900,
    stock: 42,
    badge: null,
    accent_color: '#7c3aed',
    icon: 'charger',
    description: 'Triple USB-C PD 3.1 ports in a palm-sized GaN enclosure capable of fast-charging laptops, tablets, and phones simultaneously.',
  },
  {
    name: 'Echo Studio USB-C Microphone',
    slug: 'echo-studio-usb-c-microphone',
    category: 'Audio',
    price_cents: 11500,
    stock: 15,
    badge: 'Creator Pick',
    accent_color: '#be123c',
    icon: 'mic',
    description: 'Cardioid condenser capsule with built-in pop filter, zero-latency monitoring, and tactile mute ring.',
  },
  {
    name: 'Nomad Weatherproof Tech Sling',
    slug: 'nomad-weatherproof-tech-sling',
    category: 'Accessories',
    price_cents: 7900,
    stock: 29,
    badge: null,
    accent_color: '#334155',
    icon: 'bag',
    description: 'Recycled ballistic nylon shell with YKK AquaGuard zippers, padded tablet sleeve, and magnetic quick-release buckle.',
  },
  {
    name: 'Stride Smart Fitness Band',
    slug: 'stride-smart-fitness-band',
    category: 'Wearables',
    price_cents: 8900,
    stock: 6,
    badge: 'Low Stock',
    accent_color: '#047857',
    icon: 'band',
    description: 'Featherweight 18g woven band with automatic workout detection, SpO2 tracking, and 5ATM swim resistance.',
  },
];

function createSchema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
      badge TEXT,
      accent_color TEXT NOT NULL DEFAULT '#4f46e5',
      icon TEXT NOT NULL DEFAULT 'box',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_postal TEXT NOT NULL,
      subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents >= 0),
      shipping_cents INTEGER NOT NULL CHECK(shipping_cents >= 0),
      tax_cents INTEGER NOT NULL CHECK(tax_cents >= 0),
      total_cents INTEGER NOT NULL CHECK(total_cents >= 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents >= 0),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      line_total_cents INTEGER NOT NULL CHECK(line_total_cents >= 0)
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
  `);
}

function seedDefaults(db) {
  const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
  if (productCount === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (name, slug, category, description, price_cents, stock, badge, accent_color, icon)
      VALUES (@name, @slug, @category, @description, @price_cents, @stock, @badge, @accent_color, @icon)
    `);
    const insertMany = db.transaction((items) => {
      for (const item of items) {
        insertProduct.run(item);
      }
    });
    insertMany(INITIAL_PRODUCTS);
  }

  const adminExists = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (!adminExists) {
    const adminHash = bcrypt.hashSync(env.adminPassword, 10);
    db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, 'admin')
    `).run('Store Admin', env.adminEmail, adminHash);
  }

  const demoCustomer = db.prepare('SELECT id FROM users WHERE email = ?').get('customer@novamarket.local');
  if (!demoCustomer) {
    const customerHash = bcrypt.hashSync('Customer123!', 10);
    db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, 'customer')
    `).run('Alex Rivera', 'customer@novamarket.local', customerHash);
  }
}

function initDatabase(customDbPath) {
  const targetPath = customDbPath || env.dbPath;
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(targetPath)), { recursive: true });
  }

  const db = new Database(targetPath);
  createSchema(db);
  seedDefaults(db);
  dbInstance = db;
  return db;
}

function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  closeDb,
  INITIAL_PRODUCTS,
};
