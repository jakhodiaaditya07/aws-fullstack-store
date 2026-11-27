const express = require('express');
const { getDb } = require('../db/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'product';
}

function validateProductBody(body) {
  const name = String(body?.name || '').trim();
  const category = String(body?.category || '').trim();
  const description = String(body?.description || '').trim();
  const priceCents = Number(body?.price_cents);
  const stock = Number(body?.stock);
  const badge = body?.badge ? String(body.badge).trim() : null;
  const accentColor = String(body?.accent_color || '#4f46e5').trim();
  const icon = String(body?.icon || 'box').trim();

  if (name.length < 2) return { error: 'Product name must be at least 2 characters.' };
  if (!category) return { error: 'Category is required.' };
  if (description.length < 5) return { error: 'Description must be at least 5 characters.' };
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    return { error: 'price_cents must be a non-negative integer.' };
  }
  if (!Number.isInteger(stock) || stock < 0) {
    return { error: 'stock must be a non-negative integer.' };
  }

  return {
    data: {
      name,
      category,
      description,
      price_cents: priceCents,
      stock,
      badge,
      accent_color: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#4f46e5',
      icon,
    },
  };
}

router.get('/', (req, res) => {
  const db = getDb();
  const category = String(req.query.category || '').trim();
  const search = String(req.query.search || '').trim();
  const sort = String(req.query.sort || 'featured').trim();

  const conditions = [];
  const params = [];

  if (category && category.toLowerCase() !== 'all') {
    conditions.push('LOWER(category) = LOWER(?)');
    params.push(category);
  }

  if (search) {
    conditions.push('(LOWER(name) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?))');
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  let orderBy = 'ORDER BY id ASC';
  if (sort === 'price_asc') orderBy = 'ORDER BY price_cents ASC, id ASC';
  else if (sort === 'price_desc') orderBy = 'ORDER BY price_cents DESC, id ASC';
  else if (sort === 'newest') orderBy = 'ORDER BY id DESC';

  const products = db.prepare(`SELECT * FROM products ${whereClause} ${orderBy}`).all(...params);
  const categories = db
    .prepare('SELECT DISTINCT category FROM products ORDER BY category ASC')
    .all()
    .map((row) => row.category);

  return res.json({ products, categories });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid product ID.' });
  }
  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  return res.json({ product });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const parsed = validateProductBody(req.body);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const db = getDb();
  const baseSlug = slugify(parsed.data.name);
  const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

  const result = db
    .prepare(`
      INSERT INTO products (name, slug, category, description, price_cents, stock, badge, accent_color, icon)
      VALUES (@name, @slug, @category, @description, @price_cents, @stock, @badge, @accent_color, @icon)
    `)
    .run({ ...parsed.data, slug: uniqueSlug });

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json({ product });
});

router.put('/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid product ID.' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Product not found.' });
  }

  const merged = {
    name: req.body?.name ?? existing.name,
    category: req.body?.category ?? existing.category,
    description: req.body?.description ?? existing.description,
    price_cents: req.body?.price_cents !== undefined ? Number(req.body.price_cents) : existing.price_cents,
    stock: req.body?.stock !== undefined ? Number(req.body.stock) : existing.stock,
    badge: req.body?.badge !== undefined ? req.body.badge : existing.badge,
    accent_color: req.body?.accent_color ?? existing.accent_color,
    icon: req.body?.icon ?? existing.icon,
  };

  const parsed = validateProductBody(merged);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  db.prepare(`
    UPDATE products
    SET name = @name,
        category = @category,
        description = @description,
        price_cents = @price_cents,
        stock = @stock,
        badge = @badge,
        accent_color = @accent_color,
        icon = @icon,
        updated_at = datetime('now')
    WHERE id = @id
  `).run({ ...parsed.data, id });

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  return res.json({ product });
});

router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid product ID.' });
  }

  const db = getDb();
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  return res.json({ deleted: true, id });
});

module.exports = router;
