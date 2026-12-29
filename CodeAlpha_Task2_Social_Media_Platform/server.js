
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { initDb } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'pulsenet-dev-secret-change-in-prod';

function createApp(dbPath) {
  const db = initDb(dbPath);
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  function signToken(user) {
    return jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
  }

  function getOptionalUser(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) return null;

    try {
      return jwt.verify(token, JWT_SECRET);
    } catch {
      return null;
    }
  }

  function requireAuth(req, res, next) {
    const user = getOptionalUser(req);

    if (!user) {
      return res.status(401).json({
        error: 'Authentication required'
      });
    }

    req.user = user;
    return next();
  }

  function sanitizeUser(row) {
    if (!row) return null;

    return {
      id: row.id,
      username: row.username,
      display_name: row.display_name,
      email: row.email,
      bio: row.bio,
      avatar_color: row.avatar_color,
      location: row.location,
      created_at: row.created_at
    };
  }

  // =====================================
  // AUTH ROUTES
  // =====================================

  app.post('/api/auth/register', (req, res) => {
    const username = String(req.body.username || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');

    const displayName = String(req.body.displayName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (
      !username ||
      username.length < 3 ||
      !displayName ||
      !email ||
      password.length < 6
    ) {
      return res.status(400).json({
        error: 'Username, display name, email and password are required'
      });
    }

    const exists = db.prepare(
      'SELECT id FROM users WHERE username = ? OR email = ?'
    ).get(username, email);

    if (exists) {
      return res.status(409).json({
        error: 'Username or email is already taken'
      });
    }

    const colors = [
      '#2563eb',
      '#7c3aed',
      '#059669',
      '#db2777',
      '#d97706',
      '#0891b2'
    ];

    const avatarColor = colors[
      Math.floor(Math.random() * colors.length)
    ];

    const hash = bcrypt.hashSync(password, 10);

    const result = db.prepare(`
      INSERT INTO users
      (username, display_name, email, password_hash, avatar_color)
      VALUES (?, ?, ?, ?, ?)
    `).run(username, displayName, email, hash, avatarColor);

    const user = sanitizeUser(
      db.prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(result.lastInsertRowid))
    );

    return res.status(201).json({
      user,
      token: signToken(user)
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const identifier = String(req.body.identifier || '')
      .trim()
      .toLowerCase();

    const password = String(req.body.password || '');

    const row = db.prepare(`
      SELECT * FROM users
      WHERE username = ? OR email = ?
    `).get(identifier.replace(/^@/, ''), identifier);

    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({
        error: 'Invalid credentials'
      });
    }

    const user = sanitizeUser(row);

    return res.json({
      user,
      token: signToken(user)
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const row = db.prepare(
      'SELECT * FROM users WHERE id = ?'
    ).get(req.user.id);

    if (!row) {
      return res.status(404).json({
        error: 'User not found'
      });
    }

    return res.json({
      user: sanitizeUser(row)
    });
  });

  // =====================================
  // USERS & PROFILES
  // =====================================

  app.get('/api/users', (req, res) => {
    const viewer = getOptionalUser(req);
    const viewerId = viewer ? viewer.id : 0;

    const users = db.prepare(`
      SELECT
        u.id,
        u.username,
        u.display_name,
        u.bio,
        u.avatar_color,
        u.location,

        (SELECT COUNT(*)
         FROM followers
         WHERE following_id = u.id) AS followers_count,

        EXISTS(
          SELECT 1 FROM followers
          WHERE follower_id = ? AND following_id = u.id
        ) AS is_following

      FROM users u
      WHERE u.id != ?
      ORDER BY followers_count DESC, u.id ASC
    `).all(viewerId, viewerId)
      .map(u => ({
        ...u,
        is_following: Boolean(u.is_following)
      }));

    return res.json({ users });
  });

  app.get('/api/users/:username', (req, res) => {
    const viewer = getOptionalUser(req);
    const viewerId = viewer ? viewer.id : 0;

    const username = String(req.params.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@/, '');

    const user = db.prepare(
      'SELECT * FROM users WHERE username = ?'
    ).get(username);

    if (!user) {
      return res.status(404).json({
        error: 'User not found'
      });
    }

    const followersCount = db.prepare(
      'SELECT COUNT(*) AS c FROM followers WHERE following_id = ?'
    ).get(user.id).c;

    const followingCount = db.prepare(
      'SELECT COUNT(*) AS c FROM followers WHERE follower_id = ?'
    ).get(user.id).c;

    const postsCount = db.prepare(
      'SELECT COUNT(*) AS c FROM posts WHERE user_id = ?'
    ).get(user.id).c;

    const isFollowing = Boolean(
      db.prepare(`
        SELECT 1 FROM followers
        WHERE follower_id = ? AND following_id = ?
      `).get(viewerId, user.id)
    );

    return res.json({
      profile: {
        ...sanitizeUser(user),
        followers_count: followersCount,
        following_count: followingCount,
        posts_count: postsCount,
        is_following: isFollowing
      }
    });
  });

  app.put('/api/users/me', requireAuth, (req, res) => {
    const displayName = String(req.body.display_name || '').trim();
    const bio = String(req.body.bio || '').trim().slice(0, 280);
    const location = String(req.body.location || '').trim().slice(0, 80);
    const avatarColor = String(req.body.avatar_color || '#2563eb').trim();

    if (!displayName) {
      return res.status(400).json({
        error: 'Display name cannot be empty'
      });
    }

    db.prepare(`
      UPDATE users
      SET display_name = ?, bio = ?, location = ?, avatar_color = ?
      WHERE id = ?
    `).run(displayName, bio, location, avatarColor, req.user.id);

    const updated = sanitizeUser(
      db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
    );

    return res.json({ user: updated });
  });

  // =====================================
  // FOLLOW / UNFOLLOW + NOTIFICATION
  // =====================================

  app.post('/api/users/:username/follow', requireAuth, (req, res) => {
    const username = String(req.params.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@/, '');

    const target = db.prepare(
      'SELECT id FROM users WHERE username = ?'
    ).get(username);

    if (!target) {
      return res.status(404).json({
        error: 'User not found'
      });
    }

    if (target.id === req.user.id) {
      return res.status(400).json({
        error: 'You cannot follow yourself'
      });
    }

    const existing = db.prepare(`
      SELECT 1 FROM followers
      WHERE follower_id = ? AND following_id = ?
    `).get(req.user.id, target.id);

    let following;

    if (existing) {
      db.prepare(`
        DELETE FROM followers
        WHERE follower_id = ? AND following_id = ?
      `).run(req.user.id, target.id);

      following = false;
    } else {
      db.prepare(`
        INSERT INTO followers (follower_id, following_id)
        VALUES (?, ?)
      `).run(req.user.id, target.id);

      following = true;

      db.prepare(`
        INSERT INTO notifications
        (recipient_id, actor_id, type, message)
        VALUES (?, ?, 'follow', ?)
      `).run(target.id, req.user.id, 'started following you');
    }

    const followersCount = db.prepare(
      'SELECT COUNT(*) AS c FROM followers WHERE following_id = ?'
    ).get(target.id).c;

    return res.json({
      following,
      followers_count: followersCount
    });
  });

  // =====================================
  // POSTS & COMMENTS
  // =====================================

  function hydratePosts(rows) {
    const getComments = db.prepare(`
      SELECT
        c.id,
        c.post_id,
        c.content,
        c.created_at,
        u.username,
        u.display_name,
        u.avatar_color
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.post_id = ?
      ORDER BY c.id ASC
    `);

    return rows.map(p => ({
      ...p,
      liked_by_me: Boolean(p.liked_by_me),
      comments: getComments.all(p.id)
    }));
  }

  app.get('/api/posts', (req, res) => {
    const viewer = getOptionalUser(req);
    const viewerId = viewer ? viewer.id : 0;

    const feed = String(req.query.feed || 'all');

    const username = String(req.query.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@/, '');

    let where = '';
    const params = [viewerId];

    if (username) {
      where = 'WHERE u.username = ?';
      params.push(username);
    } else if (feed === 'following' && viewerId) {
      where = `
        WHERE (
          p.user_id = ?
          OR p.user_id IN (
            SELECT following_id
            FROM followers
            WHERE follower_id = ?
          )
        )
      `;

      params.push(viewerId, viewerId);
    }

    const rows = db.prepare(`
      SELECT
        p.id,
        p.user_id,
        p.content,
        p.image_url,
        p.created_at,
        u.username,
        u.display_name,
        u.avatar_color,

        (SELECT COUNT(*) FROM likes
         WHERE post_id = p.id) AS like_count,

        (SELECT COUNT(*) FROM comments
         WHERE post_id = p.id) AS comment_count,

        EXISTS(
          SELECT 1 FROM likes
          WHERE post_id = p.id AND user_id = ?
        ) AS liked_by_me

      FROM posts p
      JOIN users u ON u.id = p.user_id
      ${where}
      ORDER BY p.id DESC
    `).all(...params);

    return res.json({
      posts: hydratePosts(rows)
    });
  });

  app.post('/api/posts', requireAuth, (req, res) => {
    const content = String(req.body.content || '').trim();
    const imageUrl = String(req.body.imageUrl || '').trim();

    if (!content) {
      return res.status(400).json({
        error: 'Post content cannot be empty'
      });
    }

    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      return res.status(400).json({
        error: 'Invalid image URL'
      });
    }

    const result = db.prepare(`
      INSERT INTO posts (user_id, content, image_url)
      VALUES (?, ?, ?)
    `).run(req.user.id, content.slice(0, 1000), imageUrl);

    const row = db.prepare(`
      SELECT
        p.id,
        p.user_id,
        p.content,
        p.image_url,
        p.created_at,
        u.username,
        u.display_name,
        u.avatar_color,
        0 AS like_count,
        0 AS comment_count,
        0 AS liked_by_me
      FROM posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.id = ?
    `).get(Number(result.lastInsertRowid));

    return res.status(201).json({
      post: {
        ...row,
        liked_by_me: false,
        comments: []
      }
    });
  });

  app.delete('/api/posts/:id', requireAuth, (req, res) => {
    const postId = Number(req.params.id);

    const post = db.prepare(
      'SELECT user_id FROM posts WHERE id = ?'
    ).get(postId);

    if (!post) {
      return res.status(404).json({
        error: 'Post not found'
      });
    }

    if (post.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'You can only delete your own posts'
      });
    }

    db.prepare('DELETE FROM posts WHERE id = ?').run(postId);

    return res.json({ deleted: true });
  });

  // =====================================
  // LIKE / UNLIKE + NOTIFICATION
  // =====================================

  app.post('/api/posts/:id/like', requireAuth, (req, res) => {
    const postId = Number(req.params.id);

    const post = db.prepare(
      'SELECT id, user_id FROM posts WHERE id = ?'
    ).get(postId);

    if (!post) {
      return res.status(404).json({
        error: 'Post not found'
      });
    }

    const existing = db.prepare(`
      SELECT 1 FROM likes
      WHERE user_id = ? AND post_id = ?
    `).get(req.user.id, postId);

    let liked;

    if (existing) {
      db.prepare(`
        DELETE FROM likes
        WHERE user_id = ? AND post_id = ?
      `).run(req.user.id, postId);

      liked = false;
    } else {
      db.prepare(`
        INSERT INTO likes (user_id, post_id)
        VALUES (?, ?)
      `).run(req.user.id, postId);

      liked = true;

      if (post.user_id !== req.user.id) {
        db.prepare(`
          INSERT INTO notifications
          (recipient_id, actor_id, type, post_id, message)
          VALUES (?, ?, 'like', ?, ?)
        `).run(
          post.user_id,
          req.user.id,
          postId,
          'liked your post'
        );
      }
    }

    const likeCount = db.prepare(
      'SELECT COUNT(*) AS c FROM likes WHERE post_id = ?'
    ).get(postId).c;

    return res.json({
      liked,
      like_count: likeCount
    });
  });

  // =====================================
  // COMMENTS + NOTIFICATION
  // =====================================

  app.post('/api/posts/:id/comments', requireAuth, (req, res) => {
    const postId = Number(req.params.id);
    const content = String(req.body.content || '').trim();

    if (!content) {
      return res.status(400).json({
        error: 'Comment cannot be empty'
      });
    }

    const post = db.prepare(
      'SELECT id, user_id FROM posts WHERE id = ?'
    ).get(postId);

    if (!post) {
      return res.status(404).json({
        error: 'Post not found'
      });
    }

    const result = db.prepare(`
      INSERT INTO comments (post_id, user_id, content)
      VALUES (?, ?, ?)
    `).run(postId, req.user.id, content.slice(0, 500));

    const comment = db.prepare(`
      SELECT
        c.id,
        c.post_id,
        c.content,
        c.created_at,
        u.username,
        u.display_name,
        u.avatar_color
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.id = ?
    `).get(Number(result.lastInsertRowid));

    if (post.user_id !== req.user.id) {
      db.prepare(`
        INSERT INTO notifications
        (recipient_id, actor_id, type, post_id, message)
        VALUES (?, ?, 'comment', ?, ?)
      `).run(
        post.user_id,
        req.user.id,
        postId,
        'commented on your post'
      );
    }

    return res.status(201).json({ comment });
  });

  // =====================================
  // NOTIFICATIONS SYSTEM
  // =====================================

  // Get notifications
  app.get('/api/notifications', requireAuth, (req, res) => {
    const notifications = db.prepare(`
      SELECT
        n.id,
        n.recipient_id,
        n.actor_id,
        n.type,
        n.post_id,
        n.message,
        n.is_read,
        n.created_at,
        u.username AS actor_username,
        u.display_name AS actor_name,
        u.avatar_color AS actor_avatar

      FROM notifications n
      JOIN users u ON u.id = n.actor_id
      WHERE n.recipient_id = ?
      ORDER BY n.id DESC
      LIMIT 100
    `).all(req.user.id);

    return res.json({ notifications });
  });

  // Unread notification count
  app.get('/api/notifications/unread-count', requireAuth, (req, res) => {
    const result = db.prepare(`
      SELECT COUNT(*) AS count
      FROM notifications
      WHERE recipient_id = ? AND is_read = 0
    `).get(req.user.id);

    return res.json({
      unread_count: result.count
    });
  });

  // Mark one notification as read
  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const notificationId = Number(req.params.id);

    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        error: 'Invalid notification ID'
      });
    }

    const result = db.prepare(`
      UPDATE notifications
      SET is_read = 1
      WHERE id = ? AND recipient_id = ?
    `).run(notificationId, req.user.id);

    if (Number(result.changes) === 0) {
      return res.status(404).json({
        error: 'Notification not found'
      });
    }

    return res.json({ success: true });
  });

  // Mark all notifications as read
  app.patch('/api/notifications/read-all', requireAuth, (req, res) => {
    const result = db.prepare(`
      UPDATE notifications
      SET is_read = 1
      WHERE recipient_id = ? AND is_read = 0
    `).run(req.user.id);

    return res.json({
      success: true,
      updated: Number(result.changes)
    });
  });

  // Delete one notification
  app.delete('/api/notifications/:id', requireAuth, (req, res) => {
    const notificationId = Number(req.params.id);

    if (!Number.isSafeInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        error: 'Invalid notification ID'
      });
    }

    const result = db.prepare(`
      DELETE FROM notifications
      WHERE id = ? AND recipient_id = ?
    `).run(notificationId, req.user.id);

    if (Number(result.changes) === 0) {
      return res.status(404).json({
        error: 'Notification not found'
      });
    }

    return res.json({ success: true });
  });

  app.locals.db = db;

  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT || 3002);
  const app = createApp();

  app.listen(PORT, () => {
    console.log(
      `PulseNet Social Media Platform running at http://localhost:${PORT}`
    );
  });
}

module.exports = { createApp };
