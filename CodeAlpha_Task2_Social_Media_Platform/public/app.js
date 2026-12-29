
const AUTH_KEY = 'pulsenet_token';
const USER_KEY = 'pulsenet_user';

// Escape HTML
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Authentication
function getToken() {
  return localStorage.getItem(AUTH_KEY);
}

function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

function setSession(user, token) {
  localStorage.setItem(AUTH_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(USER_KEY);
}

// User initials
function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map(s => s[0]?.toUpperCase() || '')
    .join('');
}

// Toast notification
function showToast(message, isError = false) {
  let toast = document.getElementById('toast');

  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.className = `toast show${isError ? ' error' : ''}`;

  clearTimeout(toast._timer);

  toast._timer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2800);
}

// API request
async function apiFetch(url, options = {}) {
  const token = getToken();

  const headers = {
    ...(options.headers || {})
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;

  try {
    res = await fetch(url, {
      ...options,
      headers,
      signal: AbortSignal.timeout(15000)
    });
  } catch (err) {
    if (err.name === 'TimeoutError') {
      throw new Error('Server response timeout. Check your backend.');
    }

    if (err.name === 'AbortError') {
      throw new Error('Request was cancelled.');
    }

    throw new Error(
      'Cannot connect to server. Check whether backend is running.'
    );
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token) {
      clearSession();
    }

    throw new Error(
      data?.error || `API Error: ${res.status} ${res.statusText}`
    );
  }

  if (data === null) {
    throw new Error('Server returned an invalid JSON response.');
  }

  return data;
}

// Navbar
function renderNavbar(activePage) {
  const nav = document.getElementById('navbar');

  if (!nav) return;

  const user = getUser();

  nav.innerHTML = `
    <div class="nav-inner">

      <a class="brand" href="/">PulseNet</a>

      <div class="nav-links">

        <a class="nav-link ${activePage === 'feed' ? 'active' : ''}"
           href="/">
          Feed
        </a>

        ${
          user
            ? `
              <a class="nav-link ${activePage === 'profile' ? 'active' : ''}"
                 href="/profile.html?username=${encodeURIComponent(user.username)}">
                @${escapeHtml(user.username)}
              </a>

              <div class="notification-wrapper">

                <button class="btn btn-outline"
                        id="notification-btn"
                        type="button">
                  🔔
                  <span id="notification-count">0</span>
                </button>

                <div id="notification-dropdown"
                     class="notification-dropdown"
                     style="display:none;">

                  <div class="notification-header">
                    <strong>Notifications</strong>

                    <button id="mark-all-read"
                            class="btn btn-ghost"
                            type="button">
                      Mark all read
                    </button>
                  </div>

                  <div id="notification-list">
                    <p>No notifications yet.</p>
                  </div>

                </div>

              </div>

              <button class="btn btn-outline"
                      id="logout-btn"
                      type="button"
                      style="padding:0.4rem 0.8rem;">
                Logout
              </button>
            `
            : `
              <a class="nav-link ${activePage === 'auth' ? 'active' : ''}"
                 href="/auth.html">
                Login / Register
              </a>
            `
        }

      </div>
    </div>
  `;

  const logoutBtn = document.getElementById('logout-btn');

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      clearSession();
      window.location.href = '/';
    });
  }

  if (user) {
    setupNotifications();
  }
}

// Load notifications
async function loadNotifications() {
  if (!getToken()) return;

  try {
    const data = await apiFetch('/api/notifications');

    const countData = await apiFetch(
      '/api/notifications/unread-count'
    );

    const notifications = data.notifications || [];

    const count = Number(
      countData.unread_count ?? countData.count ?? 0
    );

    const countEl = document.getElementById(
      'notification-count'
    );

    const list = document.getElementById(
      'notification-list'
    );

    if (countEl) {
      countEl.textContent = count;
    }

    if (!list) return;

    if (notifications.length === 0) {
      list.innerHTML = '<p>No notifications yet.</p>';
      return;
    }

    list.innerHTML = notifications.map(notification => `
      <div class="notification-item"
           data-id="${Number(notification.id)}"
           style="padding:10px;border-bottom:1px solid #ddd;">

        <p>
          ${escapeHtml(notification.message || 'New notification')}
        </p>

        <small>
          ${escapeHtml(notification.created_at || '')}
        </small>

        ${
          !notification.is_read
            ? `
              <button class="btn btn-ghost mark-read-btn"
                      data-id="${Number(notification.id)}"
                      type="button">
                Mark read
              </button>
            `
            : '<small>Read</small>'
        }

      </div>
    `).join('');

    list.querySelectorAll('.mark-read-btn').forEach(btn => {

      btn.addEventListener('click', async () => {

        try {
          await apiFetch(
            `/api/notifications/${btn.dataset.id}/read`,
            { method: 'PATCH' }
          );

          await loadNotifications();

        } catch (err) {
          showToast(err.message, true);
        }

      });

    });

  } catch (err) {
    console.error('Notification error:', err.message);
  }
}

// Setup notification button
function setupNotifications() {

  const button = document.getElementById(
    'notification-btn'
  );

  const dropdown = document.getElementById(
    'notification-dropdown'
  );

  const markAllBtn = document.getElementById(
    'mark-all-read'
  );

  if (!button || !dropdown) return;

  button.addEventListener('click', async () => {

    dropdown.style.display =
      dropdown.style.display === 'none'
        ? 'block'
        : 'none';

    if (dropdown.style.display === 'block') {
      await loadNotifications();
    }

  });

  if (markAllBtn) {

    markAllBtn.addEventListener('click', async () => {

      try {

        await apiFetch(
          '/api/notifications/read-all',
          { method: 'PATCH' }
        );

        await loadNotifications();

        showToast('All notifications marked as read');

      } catch (err) {
        showToast(err.message, true);
      }

    });

  }

  loadNotifications();
}

// Post card
function renderPostCard(post, currentUser) {

  const comments = post.comments || [];

  const isOwner =
    currentUser && currentUser.id === post.user_id;

  const commentsHtml = comments.map(c => `
    <div class="comment-item">

      <a href="/profile.html?username=${encodeURIComponent(c.username)}"
         style="font-weight:700;">
        ${escapeHtml(c.display_name)}
      </a>

      <span style="color:var(--muted);font-size:0.8rem;">
        @${escapeHtml(c.username)}
      </span>

      <div style="margin-top:0.2rem;">
        ${escapeHtml(c.content)}
      </div>

    </div>
  `).join('');

  return `
    <article class="panel" data-post-id="${post.id}">

      <div class="post-header">

        <a class="post-author"
           href="/profile.html?username=${encodeURIComponent(post.username)}">

          <div class="avatar"
               style="background:${escapeHtml(post.avatar_color)}">
            ${escapeHtml(initials(post.display_name))}
          </div>

          <div>

            <div style="font-weight:700;">
              ${escapeHtml(post.display_name)}
            </div>

            <div style="color:var(--muted);font-size:0.82rem;">
              @${escapeHtml(post.username)} · ${escapeHtml(post.created_at)}
            </div>

          </div>

        </a>

        ${
          isOwner
            ? `
              <button class="btn btn-ghost delete-post-btn"
                      data-id="${post.id}"
                      style="color:#dc2626;">
                Delete
              </button>
            `
            : ''
        }

      </div>

      <div class="post-content">
        ${escapeHtml(post.content)}
      </div>

      ${
        post.image_url
          ? `
            <img class="post-img"
                 src="${escapeHtml(post.image_url)}"
                 alt="Post attachment" />
          `
          : ''
      }

      <div class="post-actions">

        <button class="btn btn-ghost like-btn ${post.liked_by_me ? 'liked' : ''}"
                data-id="${post.id}">
          ♥
          <span class="like-count">
            ${Number(post.like_count) || 0}
          </span>
        </button>

        <button class="btn btn-ghost toggle-comments-btn"
                data-id="${post.id}">
          💬
          <span class="comment-count">
            ${comments.length}
          </span>
          Comments
        </button>

      </div>

      <div class="comments-box"
           id="comments-box-${post.id}"
           style="display:${comments.length ? 'grid' : 'none'};">

        <div class="comments-list"
             id="comments-list-${post.id}">
          ${commentsHtml}
        </div>

        ${
          currentUser
            ? `
              <form class="comment-form"
                    data-id="${post.id}"
                    style="display:flex;gap:0.5rem;">

                <input placeholder="Write a comment..." required />

                <button class="btn btn-primary"
                        type="submit"
                        style="white-space:nowrap;">
                  Reply
                </button>

              </form>
            `
            : ''
        }

      </div>

    </article>
  `;
}

// Post events
function bindPostEvents(container, onReload) {

  const currentUser = getUser();

  if (!container) return;

  // Like post
  container.querySelectorAll('.like-btn').forEach(btn => {

    btn.addEventListener('click', async () => {

      if (!currentUser) {
        return showToast('Please login to like posts', true);
      }

      try {

        const res = await apiFetch(
          `/api/posts/${btn.dataset.id}/like`,
          { method: 'POST' }
        );

        btn.classList.toggle('liked', res.liked);

        const count = btn.querySelector('.like-count');

        if (count) {
          count.textContent = res.like_count;
        }

      } catch (err) {
        showToast(err.message, true);
      }

    });

  });

  // Toggle comments
  container.querySelectorAll('.toggle-comments-btn').forEach(btn => {

    btn.addEventListener('click', () => {

      const box = document.getElementById(
        `comments-box-${btn.dataset.id}`
      );

      if (!box) return;

      box.style.display =
        box.style.display === 'none'
          ? 'grid'
          : 'none';

    });

  });

  // Delete post
  container.querySelectorAll('.delete-post-btn').forEach(btn => {

    btn.addEventListener('click', async () => {

      if (!confirm('Are you sure you want to delete this post?')) {
        return;
      }

      try {

        await apiFetch(
          `/api/posts/${btn.dataset.id}`,
          { method: 'DELETE' }
        );

        showToast('Post deleted successfully');

        if (onReload) onReload();

      } catch (err) {
        showToast(err.message, true);
      }

    });

  });

  // Add comment
  container.querySelectorAll('.comment-form').forEach(form => {

    form.addEventListener('submit', async e => {

      e.preventDefault();

      const input = form.querySelector('input');

      const content = input.value.trim();

      if (!content) return;

      try {

        const { comment } = await apiFetch(
          `/api/posts/${form.dataset.id}/comments`,
          {
            method: 'POST',
            body: JSON.stringify({ content })
          }
        );

        input.value = '';

        const list = document.getElementById(
          `comments-list-${form.dataset.id}`
        );

        if (list && comment) {

          list.insertAdjacentHTML(
            'beforeend',
            `
              <div class="comment-item">

                <a href="/profile.html?username=${encodeURIComponent(comment.username)}"
                   style="font-weight:700;">
                  ${escapeHtml(comment.display_name)}
                </a>

                <span style="color:var(--muted);font-size:0.8rem;">
                  @${escapeHtml(comment.username)}
                </span>

                <div style="margin-top:0.2rem;">
                  ${escapeHtml(comment.content)}
                </div>

              </div>
            `
          );

        }

        const article = form.closest('article');

        const countEl = article?.querySelector(
          '.comment-count'
        );

        if (countEl) {
          countEl.textContent = String(
            Number(countEl.textContent) + 1
          );
        }

        const box = document.getElementById(
          `comments-box-${form.dataset.id}`
        );

        if (box) {
          box.style.display = 'grid';
        }

        showToast('Comment added');

      } catch (err) {
        showToast(err.message, true);
      }

    });

  });

}

// Export functions
window.PulseNet = {
  escapeHtml,
  getToken,
  getUser,
  setSession,
  clearSession,
  initials,
  showToast,
  apiFetch,
  renderNavbar,
  renderPostCard,
  bindPostEvents,
  loadNotifications,
  setupNotifications
};
