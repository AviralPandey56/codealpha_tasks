
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

function initDb(dbPath = process.env.DB_PATH || path.join(__dirname, 'social.db')) {
  const db = new DatabaseSync(dbPath);

  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#2563eb',
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS followers (
      follower_id INTEGER NOT NULL,
      following_id INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, following_id),
      CHECK (follower_id != following_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- NOTIFICATIONS TABLE
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id INTEGER NOT NULL,
      actor_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (
        type IN ('follow', 'like', 'comment')
      ),
      post_id INTEGER,
      message TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),

      FOREIGN KEY (recipient_id)
        REFERENCES users(id) ON DELETE CASCADE,

      FOREIGN KEY (actor_id)
        REFERENCES users(id) ON DELETE CASCADE,

      FOREIGN KEY (post_id)
        REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_recipient
    ON notifications(recipient_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_notifications_unread
    ON notifications(recipient_id, is_read);
  `);

  // DEMO USERS
  const countRow = db.prepare(
    'SELECT COUNT(*) AS count FROM users'
  ).get();

  if (countRow.count === 0) {

    const hash = bcrypt.hashSync('demo1234', 10);

    const insertUser = db.prepare(`
      INSERT INTO users
      (username, display_name, email, password_hash, bio, avatar_color, location)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const u1 = Number(insertUser.run(
      'alex',
      'Alex Rivera',
      'alex@pulsenet.dev',
      hash,
      'Full-stack developer building clean web apps & open-source tools.',
      '#2563eb',
      'Bengaluru'
    ).lastInsertRowid);

    const u2 = Number(insertUser.run(
      'priya',
      'Priya Sharma',
      'priya@pulsenet.dev',
      hash,
      'UI designer, coffee enthusiast, and CSS grid nerd.',
      '#7c3aed',
      'Pune'
    ).lastInsertRowid);

    const u3 = Number(insertUser.run(
      'sam',
      'Sam Chen',
      'sam@pulsenet.dev',
      hash,
      'Backend engineer exploring distributed systems and WebSockets.',
      '#059669',
      'Hyderabad'
    ).lastInsertRowid);

    // DEMO POSTS
    const insertPost = db.prepare(`
      INSERT INTO posts (user_id, content, image_url)
      VALUES (?, ?, ?)
    `);

    const p1 = Number(insertPost.run(
      u1,
      'Just shipped my CodeAlpha full-stack projects with Node.js and SQLite! Clean REST APIs and zero external DB setup.',
      ''
    ).lastInsertRowid);

    const p2 = Number(insertPost.run(
      u2,
      'Design tip: subtle 1px borders and generous whitespace almost always beat heavy drop shadows.',
      ''
    ).lastInsertRowid);

    const p3 = Number(insertPost.run(
      u3,
      'Working on real-time collaboration features today. WebSockets make state synchronization feel magical.',
      ''
    ).lastInsertRowid);

    // DEMO COMMENTS
    const insertComment = db.prepare(`
      INSERT INTO comments (post_id, user_id, content)
      VALUES (?, ?, ?)
    `);

    insertComment.run(
      p1, u2,
      'Congrats Alex! Love how lightweight SQLite is for prototypes.'
    );

    insertComment.run(
      p1, u3,
      'Awesome stack choice—looks super snappy.'
    );

    insertComment.run(
      p2, u1,
      '100% agree, especially on light-mode cards.'
    );

    // DEMO LIKES
    db.prepare(
      'INSERT INTO likes (user_id, post_id) VALUES (?, ?)'
    ).run(u2, p1);

    db.prepare(
      'INSERT INTO likes (user_id, post_id) VALUES (?, ?)'
    ).run(u3, p1);

    db.prepare(
      'INSERT INTO likes (user_id, post_id) VALUES (?, ?)'
    ).run(u1, p2);

    // DEMO FOLLOWERS
    db.prepare(
      'INSERT INTO followers (follower_id, following_id) VALUES (?, ?)'
    ).run(u1, u2);

    db.prepare(
      'INSERT INTO followers (follower_id, following_id) VALUES (?, ?)'
    ).run(u2, u1);

    db.prepare(
      'INSERT INTO followers (follower_id, following_id) VALUES (?, ?)'
    ).run(u3, u1);
  }

  return db;
}

module.exports = { initDb };
