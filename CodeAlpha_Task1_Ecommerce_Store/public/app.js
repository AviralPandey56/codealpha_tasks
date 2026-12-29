
(() => {
  const AUTH_KEY = 'shopalpha_token';
  const USER_KEY = 'shopalpha_user';
  const GUEST_CART_KEY = 'shopalpha_guest_cart';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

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

  function getGuestCart() {
    try {
      return JSON.parse(localStorage.getItem(GUEST_CART_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function setGuestCart(items) {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  }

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

  async function apiFetch(url, options = {}) {
    const token = getToken();
    const headers = { ...(options.headers || {}) };

    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      ...options,
      headers
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && token) {
        clearSession();
      }

      throw new Error(data.error || `Request failed (${res.status})`);
    }

    return data;
  }

  async function syncGuestCartAfterLogin() {
    const guest = getGuestCart();

    if (!guest.length) return;

    for (const item of guest) {
      try {
        await apiFetch('/api/cart', {
          method: 'POST',
          body: JSON.stringify({
            productId: item.productId,
            quantity: item.quantity
          })
        });
      } catch {
        // Ignore individual stock conflicts during merge.
      }
    }

    setGuestCart([]);
  }

  async function getCartCount() {
    if (getToken()) {
      try {
        const data = await apiFetch('/api/cart');
        return data.totalCount || 0;
      } catch {
        return 0;
      }
    }

    return getGuestCart().reduce(
      (sum, item) => sum + item.quantity,
      0
    );
  }

  async function addToCart(productId, quantity = 1) {
    if (getToken()) {
      const data = await apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          quantity
        })
      });

      updateCartBadge(data.totalCount);
      showToast('Added to your cart');
      return;
    }

    const guest = getGuestCart();

    const existing = guest.find(
      (item) => item.productId === productId
    );

    if (existing) {
      existing.quantity += quantity;
    } else {
      guest.push({
        productId,
        quantity
      });
    }

    setGuestCart(guest);

    updateCartBadge(
      guest.reduce((sum, item) => sum + item.quantity, 0)
    );

    showToast('Added to guest cart (sign in to checkout)');
  }

  function updateCartBadge(count) {
    const el = document.getElementById('cart-count');

    if (el) {
      el.textContent = String(count);
    }
  }

  async function renderNavbar(activePage) {
    const nav = document.getElementById('navbar');

    if (!nav) return;

    const user = getUser();
    const count = await getCartCount();

    nav.innerHTML = `
      <div class="nav-inner">
        <a class="brand" href="/">ShopAlpha</a>

        <div class="nav-links">
          <a class="nav-link ${activePage === 'shop' ? 'active' : ''}"
             href="/">Store</a>

          <a class="nav-link ${activePage === 'cart' ? 'active' : ''}"
             href="/cart.html">
            Cart <span class="badge" id="cart-count">${count}</span>
          </a>

          ${
            user
              ? `
                <a class="nav-link ${activePage === 'orders' ? 'active' : ''}"
                   href="/orders.html">Orders</a>

                <span class="nav-link" style="color:var(--text);">
                  Hi, ${escapeHtml(user.name)}
                </span>

                <button class="btn btn-outline"
                        id="logout-btn"
                        style="padding:0.4rem 0.75rem;">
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
  }

  // Make shared functions available to other project pages.
  window.ShopAlpha = {
    escapeHtml,
    getToken,
    getUser,
    setSession,
    clearSession,
    getGuestCart,
    setGuestCart,
    showToast,
    apiFetch,
    syncGuestCartAfterLogin,
    addToCart,
    updateCartBadge,
    renderNavbar
  };

})();
