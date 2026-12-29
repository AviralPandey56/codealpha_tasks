const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

function makeProductSvg(label, bg1, bg2, iconPath) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="400" height="300" rx="16" fill="url(#g)"/>
    <circle cx="200" cy="135" r="72" fill="rgba(255,255,255,0.16)"/>
    <g transform="translate(152,87)" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${iconPath}</g>
    <text x="200" y="255" text-anchor="middle" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="600" opacity="0.92">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const SEED_PRODUCTS = [
  {
    name: 'AeroSound Pro Wireless Headphones',
    category: 'Electronics',
    price: 129.99,
    stock: 24,
    rating: 4.8,
    image_url: makeProductSvg('Wireless Audio', '#1e3a8a', '#3b82f6', '<path d="M12 56v-12a36 36 0 0 1 72 0v12"/><rect x="8" y="52" width="16" height="28" rx="6"/><rect x="72" y="52" width="16" height="28" rx="6"/>'),
    description: 'Active noise-cancelling over-ear headphones with 40-hour battery life, multipoint Bluetooth 5.3, and plush memory foam ear cushions.',
    specs: { Battery: '40 Hours', Connectivity: 'Bluetooth 5.3 + USB-C', Weight: '245g', Warranty: '2 Years' }
  },
  {
    name: 'KeyCraft Mechanical Keyboard 75%',
    category: 'Electronics',
    price: 94.50,
    stock: 18,
    rating: 4.7,
    image_url: makeProductSvg('Mechanical Keyboard', '#312e81', '#6366f1', '<rect x="6" y="24" width="84" height="48" rx="8"/><path d="M18 38h8M32 38h8M46 38h8M60 38h8M74 38h4M18 52h12M36 52h24M66 52h12"/>'),
    description: 'Compact 75% hot-swappable mechanical keyboard with tactile switches, aluminum top frame, and customizable white/RGB backlight.',
    specs: { Layout: '75% (84 Keys)', Switches: 'Hot-Swappable Tactile', Connection: 'Wired / 2.4GHz / BT', Frame: 'CNC Aluminum' }
  },
  {
    name: 'Lumina Desk Lamp with Wireless Charger',
    category: 'Home & Office',
    price: 49.99,
    stock: 35,
    rating: 4.6,
    image_url: makeProductSvg('Smart Desk Lamp', '#0f766e', '#14b8a6', '<path d="M24 80h48M48 80V44M28 44l14-24h24l-14 24z"/><circle cx="70" cy="20" r="5"/>'),
    description: 'Eye-care LED desk lamp offering 5 color temperatures, stepless dimming, and an integrated 15W Qi wireless charging pad.',
    specs: { Brightness: '900 Lumens', ColorTemp: '2700K - 6500K', WirelessPad: '15W Qi', Material: 'Anodized Alloy' }
  },
  {
    name: 'Nomad Everyday Tech Backpack',
    category: 'Accessories',
    price: 79.00,
    stock: 15,
    rating: 4.9,
    image_url: makeProductSvg('Tech Backpack', '#7c2d12', '#ea580c', '<rect x="20" y="22" width="56" height="62" rx="12"/><path d="M36 22v-6a12 12 0 0 1 24 0v6M28 48h40M40 48v8M56 48v8"/>'),
    description: 'Water-resistant 22L commuter backpack with padded 16-inch laptop compartment, hidden passport pocket, and luggage pass-through.',
    specs: { Capacity: '22 Liters', LaptopFit: 'Up to 16 inches', Fabric: '1680D Ballistic Nylon', Weatherproof: 'YKK AquaGuard' }
  },
  {
    name: 'PulseFit Smart Watch S4',
    category: 'Wearables',
    price: 159.00,
    stock: 12,
    rating: 4.5,
    image_url: makeProductSvg('Smart Watch', '#831843', '#ec4899', '<rect x="26" y="22" width="44" height="52" rx="10"/><path d="M34 22V10h28v12M34 74v12h28V74M48 36v14l10 6"/>'),
    description: 'AMOLED fitness smartwatch featuring continuous heart-rate tracking, dual-band GPS, sleep insights, and 10-day battery endurance.',
    specs: { Display: '1.43" AMOLED', WaterResistance: '5 ATM', GPS: 'Dual-Band', BatteryLife: 'Up to 10 Days' }
  },
  {
    name: 'BrewMaster Ceramic Pour-Over Set',
    category: 'Home & Office',
    price: 38.00,
    stock: 40,
    rating: 4.8,
    image_url: makeProductSvg('Pour-Over Coffee', '#78350f', '#d97706', '<path d="M22 24h44l-8 34H30zM66 30h10a8 8 0 0 1 0 16H64M24 66h40"/>'),
    description: 'Hand-glazed stoneware dripper and borosilicate carafe crafted for balanced extraction and crisp morning pour-over coffee.',
    specs: { Capacity: '600 ml', Material: 'Ceramic + Borosilicate', Filters: 'Size 02 Included', DishwasherSafe: 'Yes' }
  },
  {
    name: 'Vertex Aluminum Laptop Stand',
    category: 'Accessories',
    price: 34.99,
    stock: 50,
    rating: 4.7,
    image_url: makeProductSvg('Laptop Stand', '#1e293b', '#475569', '<path d="M16 74h64M24 74l24-44 28 16M24 58h36"/>'),
    description: 'Ergonomic 6-angle adjustable laptop riser with open-airflow cooling cutout and non-slip silicone pads.',
    specs: { Compatibility: '10" - 17" Laptops', Angles: '6 Elevation Levels', MaxLoad: '12 kg', Foldable: 'Yes' }
  },
  {
    name: 'CloudSoft Essential Cotton Hoodie',
    category: 'Apparel',
    price: 54.00,
    stock: 30,
    rating: 4.6,
    image_url: makeProductSvg('Cotton Hoodie', '#064e3b', '#10b981', '<path d="M32 20c0-6 32-6 32 0l18 14-10 14-8-6v38H32V42l-8 6-10-14z"/><path d="M40 20v14M56 20v14"/>'),
    description: 'Heavyweight 400gsm organic French terry hoodie with relaxed drop-shoulder fit and double-lined hood.',
    specs: { Fabric: '100% Organic Cotton', Weight: '400 GSM', Fit: 'Relaxed Unisex', Care: 'Machine Wash Cold' }
  }
];

function initDb(dbPath = process.env.DB_PATH || path.join(__dirname, 'store.db')) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      rating REAL NOT NULL DEFAULT 4.5,
      image_url TEXT NOT NULL,
      description TEXT NOT NULL,
      specs_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      UNIQUE(user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total_amount REAL NOT NULL,
      shipping_name TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_postal TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmed',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (countRow.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (name, category, price, stock, rating, image_url, description, specs_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of SEED_PRODUCTS) {
      insertProduct.run(
        p.name,
        p.category,
        p.price,
        p.stock,
        p.rating,
        p.image_url,
        p.description,
        JSON.stringify(p.specs)
      );
    }
  }

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (userCount.count === 0) {
    const demoHash = bcrypt.hashSync('demo1234', 10);
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(
      'Demo Shopper',
      'demo@shopalpha.com',
      demoHash
    );
  }

  return db;
}

module.exports = { initDb };
