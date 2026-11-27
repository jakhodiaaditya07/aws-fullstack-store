const express = require('express');
const crypto = require('crypto');
const { getDb } = require('../db/database');
const { optionalAuth, requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const VALID_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
const FREE_SHIPPING_THRESHOLD_CENTS = 15000;
const FLAT_SHIPPING_CENTS = 1200;
const TAX_RATE = 0.08;

function attachOrderItems(db, orders) {
  if (!orders.length) return [];
  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC');
  return orders.map((order) => ({
    ...order,
    items: itemStmt.all(order.id),
  }));
}

router.post('/', optionalAuth, (req, res) => {
  const customerName = String(req.body?.customer_name || '').trim();
  const customerEmail = String(req.body?.customer_email || '').trim().toLowerCase();
  const shippingAddress = String(req.body?.shipping_address || '').trim();
  const shippingCity = String(req.body?.shipping_city || '').trim();
  const shippingPostal = String(req.body?.shipping_postal || '').trim();
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (customerName.length < 2) {
    return res.status(400).json({ error: 'Customer name is required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return res.status(400).json({ error: 'Valid customer email is required.' });
  }
  if (shippingAddress.length < 4 || !shippingCity || !shippingPostal) {
    return res.status(400).json({ error: 'Complete shipping address, city, and postal code are required.' });
  }
  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Cart must contain at least one item.' });
  }

  // Merge duplicate productIds in the incoming payload cleanly.
  const quantityByProductId = new Map();
  for (const item of rawItems) {
    const productId = Number(item?.product_id);
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Each cart item must have a valid product_id and positive integer quantity.' });
    }
    quantityByProductId.set(productId, (quantityByProductId.get(productId) || 0) + quantity);
  }

  const db = getDb();

  try {
    const createOrderTx = db.transaction(() => {
      const findProduct = db.prepare('SELECT id, name, price_cents, stock FROM products WHERE id = ?');
      const decrementStock = db.prepare(`
        UPDATE products
        SET stock = stock - ?, updated_at = datetime('now')
        WHERE id = ? AND stock >= ?
      `);

      const resolvedItems = [];
      let subtotalCents = 0;

      for (const [productId, quantity] of quantityByProductId.entries()) {
        const product = findProduct.get(productId);
        if (!product) {
          const err = new Error(`Product #${productId} no longer exists.`);
          err.status = 404;
          throw err;
        }

        const stockUpdate = decrementStock.run(quantity, productId, quantity);
        if (stockUpdate.changes === 0) {
          const err = new Error(`Insufficient stock for "${product.name}" (available: ${product.stock}).`);
          err.status = 409;
          throw err;
        }

        const lineTotalCents = product.price_cents * quantity;
        subtotalCents += lineTotalCents;
        resolvedItems.push({
          product_id: product.id,
          product_name: product.name,
          unit_price_cents: product.price_cents,
          quantity,
          line_total_cents: lineTotalCents,
        });
      }

      const shippingCents = subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : FLAT_SHIPPING_CENTS;
      const taxCents = Math.round(subtotalCents * TAX_RATE);
      const totalCents = subtotalCents + shippingCents + taxCents;
      const orderNumber = `NM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const orderResult = db
        .prepare(`
          INSERT INTO orders (
            order_number, user_id, customer_name, customer_email,
            shipping_address, shipping_city, shipping_postal,
            subtotal_cents, shipping_cents, tax_cents, total_cents, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        `)
        .run(
          orderNumber,
          req.user ? req.user.id : null,
          customerName,
          customerEmail,
          shippingAddress,
          shippingCity,
          shippingPostal,
          subtotalCents,
          shippingCents,
          taxCents,
          totalCents
        );

      const orderId = orderResult.lastInsertRowid;
      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, product_name, unit_price_cents, quantity, line_total_cents)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const line of resolvedItems) {
        insertOrderItem.run(
          orderId,
          line.product_id,
          line.product_name,
          line.unit_price_cents,
          line.quantity,
          line.line_total_cents
        );
      }

      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      return attachOrderItems(db, [order])[0];
    });

    const createdOrder = createOrderTx();
    return res.status(201).json({ order: createdOrder });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

router.get('/my', requireAuth, (req, res) => {
  const db = getDb();
  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY id DESC')
    .all(req.user.id, req.user.email);

  return res.json({ orders: attachOrderItems(db, orders) });
});

router.get('/', requireAuth, requireAdmin, (_req, res) => {
  const db = getDb();
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  const stats = db
    .prepare(`
      SELECT
        COUNT(*) AS totalOrders,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS totalRevenueCents,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingOrders
      FROM orders
    `)
    .get();

  return res.json({
    orders: attachOrderItems(db, orders),
    stats,
  });
});

router.patch('/:id/status', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const nextStatus = String(req.body?.status || '').trim().toLowerCase();

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  if (!VALID_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ error: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
  }

  const db = getDb();
  const updateTx = db.transaction(() => {
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!existing) {
      const err = new Error('Order not found.');
      err.status = 404;
      throw err;
    }

    // Restore inventory when transitioning into cancelled from an active status.
    if (existing.status !== 'cancelled' && nextStatus === 'cancelled') {
      const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(id);
      const restoreStock = db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?");
      for (const item of items) {
        if (item.product_id) {
          restoreStock.run(item.quantity, item.product_id);
        }
      }
    }

    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, id);
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return attachOrderItems(db, [updated])[0];
  });

  try {
    const order = updateTx();
    return res.json({ order });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

module.exports = router;
