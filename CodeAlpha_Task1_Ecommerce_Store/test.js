const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./server');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp(':memory:');
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(() => {
  if (server) server.close();
});

test('E-commerce flow: browse, register, cart, order processing, stock deduction', async () => {
  const productsRes = await fetch(`${baseUrl}/api/products`);
  assert.equal(productsRes.status, 200);
  const { products } = await productsRes.json();
  assert.ok(products.length >= 8);

  const firstProduct = products[0];
  const detailRes = await fetch(`${baseUrl}/api/products/${firstProduct.id}`);
  assert.equal(detailRes.status, 200);
  const { product } = await detailRes.json();
  assert.equal(product.name, firstProduct.name);

  // Register user
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Buyer', email: 'buyer@test.com', password: 'password123' })
  });
  assert.equal(regRes.status, 201);
  const { token } = await regRes.json();
  assert.ok(token);

  // Add to cart
  const cartAddRes = await fetch(`${baseUrl}/api/cart`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ productId: firstProduct.id, quantity: 2 })
  });
  assert.equal(cartAddRes.status, 200);
  const cartData = await cartAddRes.json();
  assert.equal(cartData.totalCount, 2);

  // Place order
  const orderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      shippingName: 'Test Buyer',
      shippingAddress: '42 Market St',
      shippingCity: 'Mumbai',
      shippingPostal: '400001',
      paymentMethod: 'Card'
    })
  });
  assert.equal(orderRes.status, 201);
  const { order } = await orderRes.json();
  assert.equal(order.status, 'Confirmed');
  assert.equal(order.items[0].quantity, 2);

  // Verify stock deducted and cart cleared
  const updatedProductRes = await fetch(`${baseUrl}/api/products/${firstProduct.id}`);
  const updatedProduct = (await updatedProductRes.json()).product;
  assert.equal(updatedProduct.stock, firstProduct.stock - 2);

  const emptyCartRes = await fetch(`${baseUrl}/api/cart`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const emptyCart = await emptyCartRes.json();
  assert.equal(emptyCart.totalCount, 0);
});
