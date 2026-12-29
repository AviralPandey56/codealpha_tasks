const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { initDb } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'shopalpha-dev-secret-change-in-prod';

function createApp(dbPath) {
  const db = initDb(dbPath);
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  function signToken(user) {
    return jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, {
      expiresIn: '7d'
    });
  }

  function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!name || !email || password.length < 6) {
      return res.status(400).json({ error: 'Name, valid email, and password (6+ chars) are required' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const result = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(
      name,
      email,
      hash
    );
    const user = { id: Number(result.lastInsertRowid), name, email };
    return res.status(201).json({ user, token: signToken(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const row = db.prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?').get(email);
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = { id: row.id, name: row.name, email: row.email };
    return res.json({ user, token: signToken(user) });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const user = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user });
  });

  // Product routes
  app.get('/api/products', (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const sort = String(req.query.sort || 'featured');

    const clauses = [];
    const params = [];

    if (search) {
      clauses.push('(LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }
    if (category && category !== 'All') {
      clauses.push('category = ?');
      params.push(category);
    }

    let orderBy = 'id ASC';
    if (sort === 'price_asc') orderBy = 'price ASC';
    else if (sort === 'price_desc') orderBy = 'price DESC';
    else if (sort === 'rating') orderBy = 'rating DESC';

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`SELECT * FROM products ${where} ORDER BY ${orderBy}`).all(...params);
    const categories = db.prepare('SELECT DISTINCT category FROM products ORDER BY category ASC').all().map((r) => r.category);

    return res.json({
      products: rows.map((r) => ({ ...r, specs: JSON.parse(r.specs_json) })),
      categories
    });
  });

  app.get('/api/products/:id', (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Product not found' });

    const related = db
      .prepare('SELECT * FROM products WHERE category = ? AND id != ? LIMIT 3')
      .all(row.category, id)
      .map((r) => ({ ...r, specs: JSON.parse(r.specs_json) }));

    return res.json({
      product: { ...row, specs: JSON.parse(row.specs_json) },
      related
    });
  });

  // Cart helper
  function getCartForUser(userId) {
    const items = db
      .prepare(`
        SELECT c.product_id, c.quantity, p.name, p.category, p.price, p.stock, p.image_url
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.user_id = ?
        ORDER BY c.id ASC
      `)
      .all(userId);

    const subtotal = Number(items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2));
    const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
    return { items, subtotal, totalCount };
  }

  // Cart routes
  app.get('/api/cart', requireAuth, (req, res) => {
    return res.json(getCartForUser(req.user.id));
  });

  app.post('/api/cart', requireAuth, (req, res) => {
    const productId = Number(req.body.productId);
    const quantity = Number(req.body.quantity || 1);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ error: 'Valid productId and positive quantity are required' });
    }

    const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const existing = db
      .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
      .get(req.user.id, productId);
    const nextQty = (existing ? existing.quantity : 0) + quantity;
    if (nextQty > product.stock) {
      return res.status(400).json({ error: `Only ${product.stock} unit(s) available in stock` });
    }

    if (existing) {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?').run(
        nextQty,
        req.user.id,
        productId
      );
    } else {
      db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
        req.user.id,
        productId,
        nextQty
      );
    }

    return res.json(getCartForUser(req.user.id));
  });

  app.put('/api/cart/:productId', requireAuth, (req, res) => {
    const productId = Number(req.params.productId);
    const quantity = Number(req.body.quantity);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity)) {
      return res.status(400).json({ error: 'Valid productId and quantity required' });
    }

    if (quantity <= 0) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, productId);
      return res.json(getCartForUser(req.user.id));
    }

    const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    if (quantity > product.stock) {
      return res.status(400).json({ error: `Only ${product.stock} unit(s) available in stock` });
    }

    const result = db
      .prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?')
      .run(quantity, req.user.id, productId);
    if (result.changes === 0) {
      db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
        req.user.id,
        productId,
        quantity
      );
    }

    return res.json(getCartForUser(req.user.id));
  });

  app.delete('/api/cart/:productId', requireAuth, (req, res) => {
    const productId = Number(req.params.productId);
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, productId);
    return res.json(getCartForUser(req.user.id));
  });

  // Order routes
  app.post('/api/orders', requireAuth, (req, res) => {
    const shippingName = String(req.body.shippingName || '').trim();
    const shippingAddress = String(req.body.shippingAddress || '').trim();
    const shippingCity = String(req.body.shippingCity || '').trim();
    const shippingPostal = String(req.body.shippingPostal || '').trim();
    const paymentMethod = String(req.body.paymentMethod || 'Card').trim();

    if (!shippingName || !shippingAddress || !shippingCity || !shippingPostal) {
      return res.status(400).json({ error: 'All shipping details are required' });
    }

    const cart = getCartForUser(req.user.id);
    if (cart.items.length === 0) {
      return res.status(400).json({ error: 'Your shopping cart is empty' });
    }

    try {
      db.exec('BEGIN');
      for (const item of cart.items) {
        const current = db.prepare('SELECT stock, name FROM products WHERE id = ?').get(item.product_id);
        if (!current || current.stock < item.quantity) {
          throw new Error(`Insufficient stock for ${item.name}`);
        }
      }

      const shippingFee = cart.subtotal >= 100 ? 0 : 7.99;
      const totalAmount = Number((cart.subtotal + shippingFee).toFixed(2));

      const orderRes = db
        .prepare(`
          INSERT INTO orders (user_id, total_amount, shipping_name, shipping_address, shipping_city, shipping_postal, payment_method, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'Confirmed')
        `)
        .run(req.user.id, totalAmount, shippingName, shippingAddress, shippingCity, shippingPostal, paymentMethod);

      const orderId = Number(orderRes.lastInsertRowid);
      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity)
        VALUES (?, ?, ?, ?, ?)
      `);
      const deductStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

      for (const item of cart.items) {
        insertOrderItem.run(orderId, item.product_id, item.name, item.price, item.quantity);
        deductStock.run(item.quantity, item.product_id);
      }

      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
      db.exec('COMMIT');

      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      return res.status(201).json({ order: { ...order, items } });
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error if not in transaction
      }
      return res.status(400).json({ error: err.message || 'Order processing failed' });
    }
  });

  app.get('/api/orders', requireAuth, (req, res) => {
    const orders = db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
      .all(req.user.id)
      .map((order) => ({
        ...order,
        items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id)
      }));

    return res.json({ orders });
  });

  app.locals.db = db;
  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`ShopAlpha E-commerce Store running at http://localhost:${PORT}`);
  });
}

module.exports = { createApp };
