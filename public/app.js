const state = {
  products: [],
  categories: [],
  activeCategory: 'All',
  searchQuery: '',
  sortBy: 'featured',
  cart: JSON.parse(localStorage.getItem('nm_cart') || '[]'),
  token: localStorage.getItem('nm_token') || null,
  user: JSON.parse(localStorage.getItem('nm_user') || 'null'),
};

const ICONS = {
  headphones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h12"/></svg>',
  watch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="6"/><polyline points="12 9 12 12 14 13"/><path d="M9 2h6l1 4H8l1-4zm0 20h6l1-4H8l1 4z"/></svg>',
  lamp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 2h8l4 10H4L8 2z"/><path d="M12 12v8"/><path d="M8 22h8"/></svg>',
  charger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  band: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="3" width="10" height="18" rx="4"/><path d="M10 12h4"/><path d="M12 10v4"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(cents) {
  return `$${(Number(cents || 0) / 100).toFixed(2)}`;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function apiRequest(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const response = await fetch(path, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

function saveCart() {
  localStorage.setItem('nm_cart', JSON.stringify(state.cart));
}

function saveSession(token, user) {
  state.token = token;
  state.user = user;
  if (token && user) {
    localStorage.setItem('nm_token', token);
    localStorage.setItem('nm_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('nm_token');
    localStorage.removeItem('nm_user');
  }
  updateAuthUi();
}

async function checkServerHealth() {
  const dot = document.getElementById('serverStatusDot');
  const text = document.getElementById('serverStatusText');
  try {
    const data = await apiRequest('/api/health');
    dot.className = 'status-dot ok';
    text.textContent = `Backend Live (${data.uptimeSeconds}s uptime)`;
  } catch {
    dot.className = 'status-dot err';
    text.textContent = 'Backend Offline';
  }
}

async function loadProducts() {
  const params = new URLSearchParams();
  if (state.activeCategory !== 'All') params.set('category', state.activeCategory);
  if (state.searchQuery.trim()) params.set('search', state.searchQuery.trim());
  params.set('sort', state.sortBy);

  const data = await apiRequest(`/api/products?${params.toString()}`);
  state.products = data.products;
  state.categories = ['All', ...data.categories];
  document.getElementById('heroProductCount').textContent = String(data.products.length);

  renderCategoryPills();
  renderProductGrid();
}

function renderCategoryPills() {
  const container = document.getElementById('categoryPills');
  container.innerHTML = state.categories
    .map(
      (cat) => `
      <button
        type="button"
        class="pill-btn ${cat === state.activeCategory ? 'active' : ''}"
        data-category="${escapeHtml(cat)}"
      >${escapeHtml(cat)}</button>`
    )
    .join('');
}

function renderProductGrid() {
  const grid = document.getElementById('productGrid');
  if (state.products.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <p>No products match your search.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = state.products
    .map((p) => {
      const iconSvg = ICONS[p.icon] || ICONS.box;
      const outOfStock = p.stock <= 0;
      const lowStock = p.stock > 0 && p.stock <= 6;
      const stockText = outOfStock
        ? 'Out of stock'
        : lowStock
        ? `Only ${p.stock} left`
        : `${p.stock} in stock`;
      const stockClass = outOfStock ? 'out' : lowStock ? 'low' : '';

      return `
        <article class="product-card">
          <div class="product-art" style="background: linear-gradient(135deg, ${escapeHtml(p.accent_color)}dd, #0f172a);">
            ${p.badge ? `<span class="product-badge">${escapeHtml(p.badge)}</span>` : ''}
            ${iconSvg}
          </div>
          <div class="product-body">
            <div class="product-meta">
              <span>${escapeHtml(p.category)}</span>
              <span class="stock-tag ${stockClass}">${stockText}</span>
            </div>
            <h3 class="product-title">${escapeHtml(p.name)}</h3>
            <p class="product-desc">${escapeHtml(p.description)}</p>
            <div class="product-footer">
              <strong class="product-price">${formatMoney(p.price_cents)}</strong>
              <button
                type="button"
                class="btn btn-primary btn-sm add-to-cart-btn"
                data-product-id="${p.id}"
                ${outOfStock ? 'disabled' : ''}
              >
                ${outOfStock ? 'Sold Out' : 'Add to Cart'}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function addToCart(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product || product.stock <= 0) return;

  const existing = state.cart.find((item) => item.product_id === productId);
  if (existing) {
    if (existing.quantity >= product.stock) {
      showToast(`Maximum available stock (${product.stock}) reached for ${product.name}.`, 'error');
      return;
    }
    existing.quantity += 1;
  } else {
    state.cart.push({
      product_id: product.id,
      name: product.name,
      price_cents: product.price_cents,
      max_stock: product.stock,
      quantity: 1,
    });
  }

  saveCart();
  renderCart();
  showToast(`Added ${product.name} to cart.`, 'success');
}

function updateCartQuantity(productId, delta) {
  const index = state.cart.findIndex((i) => i.product_id === productId);
  if (index === -1) return;

  const item = state.cart[index];
  const nextQty = item.quantity + delta;
  if (nextQty <= 0) {
    state.cart.splice(index, 1);
  } else if (nextQty <= item.max_stock) {
    item.quantity = nextQty;
  } else {
    showToast(`Only ${item.max_stock} available in stock.`, 'error');
    return;
  }

  saveCart();
  renderCart();
}

function renderCart() {
  const totalCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById('cartBadge').textContent = String(totalCount);

  const listEl = document.getElementById('cartItemsList');
  const emptyEl = document.getElementById('cartEmptyState');
  const footerEl = document.getElementById('cartFooter');
  const receiptEl = document.getElementById('orderConfirmation');

  receiptEl.classList.add('hidden');

  if (state.cart.length === 0) {
    listEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
    footerEl.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  footerEl.classList.remove('hidden');

  listEl.innerHTML = state.cart
    .map(
      (item) => `
      <div class="cart-item">
        <div class="cart-item-info">
          <div class="cart-item-title">${escapeHtml(item.name)}</div>
          <div class="cart-item-price">${formatMoney(item.price_cents)} each</div>
        </div>
        <div class="qty-controls">
          <button type="button" class="qty-btn" data-qty-id="${item.product_id}" data-delta="-1">-</button>
          <span>${item.quantity}</span>
          <button type="button" class="qty-btn" data-qty-id="${item.product_id}" data-delta="1">+</button>
        </div>
      </div>
    `
    )
    .join('');

  const subtotal = state.cart.reduce((sum, item) => sum + item.price_cents * item.quantity, 0);
  const shipping = subtotal >= 15000 ? 0 : 1200;
  const tax = Math.round(subtotal * 0.08);
  const total = subtotal + shipping + tax;

  document.getElementById('cartSubtotal').textContent = formatMoney(subtotal);
  document.getElementById('cartShipping').textContent = shipping === 0 ? 'FREE' : formatMoney(shipping);
  document.getElementById('cartTax').textContent = formatMoney(tax);
  document.getElementById('cartTotal').textContent = formatMoney(total);
}

function openCartDrawer() {
  renderCart();
  if (state.user) {
    document.getElementById('chkName').value = document.getElementById('chkName').value || state.user.name;
    document.getElementById('chkEmail').value = document.getElementById('chkEmail').value || state.user.email;
  }
  document.getElementById('cartBackdrop').classList.remove('hidden');
  document.getElementById('cartDrawer').classList.remove('hidden');
}

function closeCartDrawer() {
  document.getElementById('cartBackdrop').classList.add('hidden');
  document.getElementById('cartDrawer').classList.add('hidden');
}

async function handleCheckoutSubmit(event) {
  event.preventDefault();
  if (state.cart.length === 0) return;

  const btn = document.getElementById('placeOrderBtn');
  btn.disabled = true;
  btn.textContent = 'Processing...';

  try {
    const payload = {
      customer_name: document.getElementById('chkName').value.trim(),
      customer_email: document.getElementById('chkEmail').value.trim(),
      shipping_address: document.getElementById('chkAddress').value.trim(),
      shipping_city: document.getElementById('chkCity').value.trim(),
      shipping_postal: document.getElementById('chkPostal').value.trim(),
      items: state.cart.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
      })),
    };

    const { order } = await apiRequest('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    state.cart = [];
    saveCart();
    document.getElementById('cartBadge').textContent = '0';
    document.getElementById('cartItemsList').innerHTML = '';
    document.getElementById('cartFooter').classList.add('hidden');
    document.getElementById('cartEmptyState').classList.add('hidden');

    document.getElementById('receiptOrderNumber').textContent = order.order_number;
    document.getElementById('receiptSummary').textContent =
      `Total charged: ${formatMoney(order.total_cents)} for ${order.items.length} item(s).`;
    document.getElementById('orderConfirmation').classList.remove('hidden');

    showToast(`Order ${order.order_number} placed!`, 'success');
    await loadProducts();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Place Order';
  }
}

function updateAuthUi() {
  const accountBtn = document.getElementById('accountBtn');
  const adminToggleBtn = document.getElementById('adminToggleBtn');
  const authFormsView = document.getElementById('authFormsView');
  const profileView = document.getElementById('profileView');

  if (state.user) {
    accountBtn.textContent = state.user.name.split(' ')[0];
    authFormsView.classList.add('hidden');
    profileView.classList.remove('hidden');
    document.getElementById('profileName').textContent = state.user.name;
    document.getElementById('profileEmail').textContent = state.user.email;
    document.getElementById('profileRole').textContent = state.user.role;

    if (state.user.role === 'admin') {
      adminToggleBtn.classList.remove('hidden');
    } else {
      adminToggleBtn.classList.add('hidden');
      showStorefrontView();
    }
  } else {
    accountBtn.textContent = 'Sign In';
    adminToggleBtn.classList.add('hidden');
    authFormsView.classList.remove('hidden');
    profileView.classList.add('hidden');
    showStorefrontView();
  }
}

async function openAccountModal() {
  document.getElementById('accountModalBackdrop').classList.remove('hidden');
  if (state.user && state.token) {
    await loadMyOrders();
  }
}

function closeAccountModal() {
  document.getElementById('accountModalBackdrop').classList.add('hidden');
}

async function loadMyOrders() {
  const listEl = document.getElementById('myOrdersList');
  listEl.innerHTML = '<p class="muted">Loading orders...</p>';
  try {
    const { orders } = await apiRequest('/api/orders/my');
    if (orders.length === 0) {
      listEl.innerHTML = '<p class="muted">You have not placed any orders yet.</p>';
      return;
    }

    listEl.innerHTML = orders
      .map(
        (o) => `
        <div class="order-card">
          <div class="order-card-top">
            <strong>${escapeHtml(o.order_number)}</strong>
            <span class="status-pill ${escapeHtml(o.status)}">${escapeHtml(o.status)}</span>
          </div>
          <div class="muted">${o.items.map((i) => `${i.quantity}x ${escapeHtml(i.product_name)}`).join(', ')}</div>
          <div style="margin-top: 0.35rem;"><strong>${formatMoney(o.total_cents)}</strong></div>
        </div>
      `
      )
      .join('');
  } catch (err) {
    listEl.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

function showStorefrontView() {
  document.getElementById('storefrontView').classList.remove('hidden');
  document.getElementById('adminView').classList.add('hidden');
}

async function showAdminView() {
  if (!state.user || state.user.role !== 'admin') return;
  document.getElementById('storefrontView').classList.add('hidden');
  document.getElementById('adminView').classList.remove('hidden');
  await refreshAdminDashboard();
}

async function refreshAdminDashboard() {
  try {
    const [{ products }, { orders, stats }] = await Promise.all([
      apiRequest('/api/products'),
      apiRequest('/api/orders'),
    ]);

    document.getElementById('kpiRevenue').textContent = formatMoney(stats.totalRevenueCents);
    document.getElementById('kpiOrders').textContent = String(stats.totalOrders);
    document.getElementById('kpiPending').textContent = String(stats.pendingOrders);
    document.getElementById('kpiProducts').textContent = String(products.length);

    document.getElementById('adminProductsBody').innerHTML = products
      .map(
        (p) => `
        <tr>
          <td>
            <strong>${escapeHtml(p.name)}</strong><br />
            <span class="muted">${escapeHtml(p.category)}</span>
          </td>
          <td>${formatMoney(p.price_cents)}</td>
          <td>${p.stock}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="btn btn-outline btn-sm edit-prod-btn" data-id="${p.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm del-prod-btn" data-id="${p.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    const statuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
    document.getElementById('adminOrdersBody').innerHTML = orders.length
      ? orders
          .map(
            (o) => `
            <tr>
              <td><strong>${escapeHtml(o.order_number)}</strong></td>
              <td>${escapeHtml(o.customer_name)}<br /><span class="muted">${escapeHtml(o.customer_email)}</span></td>
              <td>${o.items.map((i) => `${i.quantity}x ${escapeHtml(i.product_name)}`).join('<br />')}</td>
              <td><strong>${formatMoney(o.total_cents)}</strong></td>
              <td>
                <select class="order-status-select" data-order-id="${o.id}">
                  ${statuses
                    .map(
                      (s) =>
                        `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`
                    )
                    .join('')}
                </select>
              </td>
            </tr>
          `
          )
          .join('')
      : '<tr><td colspan="5" class="muted">No orders placed yet.</td></tr>';
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function resetProductForm() {
  document.getElementById('editProductId').value = '';
  document.getElementById('productFormTitle').textContent = 'Add New Product';
  document.getElementById('cancelEditBtn').classList.add('hidden');
  document.getElementById('adminProductForm').reset();
  document.getElementById('prodColor').value = '#4f46e5';
}

function bindEvents() {
  let searchTimer = null;
  document.getElementById('searchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value;
      loadProducts();
    }, 220);
  });

  document.getElementById('sortSelect').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    loadProducts();
  });

  document.getElementById('categoryPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    state.activeCategory = btn.dataset.category;
    loadProducts();
  });

  document.getElementById('productGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.add-to-cart-btn');
    if (!btn) return;
    addToCart(Number(btn.dataset.productId));
  });

  document.getElementById('cartToggleBtn').addEventListener('click', openCartDrawer);
  document.getElementById('closeCartBtn').addEventListener('click', closeCartDrawer);
  document.getElementById('cartBackdrop').addEventListener('click', closeCartDrawer);
  document.getElementById('continueShoppingBtn').addEventListener('click', closeCartDrawer);

  document.getElementById('cartItemsList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-qty-id]');
    if (!btn) return;
    updateCartQuantity(Number(btn.dataset.qtyId), Number(btn.dataset.delta));
  });

  document.getElementById('checkoutForm').addEventListener('submit', handleCheckoutSubmit);

  document.getElementById('accountBtn').addEventListener('click', openAccountModal);
  document.getElementById('heroAccountBtn').addEventListener('click', openAccountModal);
  document.getElementById('closeAccountModalBtn').addEventListener('click', closeAccountModal);
  document.getElementById('accountModalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'accountModalBackdrop') closeAccountModal();
  });

  document.getElementById('loginTabBtn').addEventListener('click', () => {
    document.getElementById('loginTabBtn').classList.add('active');
    document.getElementById('registerTabBtn').classList.remove('active');
    document.getElementById('loginForm').classList.remove('hidden');
    document.getElementById('registerForm').classList.add('hidden');
  });

  document.getElementById('registerTabBtn').addEventListener('click', () => {
    document.getElementById('registerTabBtn').classList.add('active');
    document.getElementById('loginTabBtn').classList.remove('active');
    document.getElementById('registerForm').classList.remove('hidden');
    document.getElementById('loginForm').classList.add('hidden');
  });

  document.getElementById('fillCustomerBtn').addEventListener('click', () => {
    document.getElementById('loginEmail').value = 'customer@novamarket.local';
    document.getElementById('loginPassword').value = 'Customer123!';
  });

  document.getElementById('fillAdminBtn').addEventListener('click', () => {
    document.getElementById('loginEmail').value = 'admin@novamarket.local';
    document.getElementById('loginPassword').value = 'Admin123!ChangeMe';
  });

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: document.getElementById('loginEmail').value.trim(),
          password: document.getElementById('loginPassword').value,
        }),
      });
      saveSession(data.token, data.user);
      showToast(`Welcome back, ${data.user.name}!`, 'success');
      await loadMyOrders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('regName').value.trim(),
          email: document.getElementById('regEmail').value.trim(),
          password: document.getElementById('regPassword').value,
        }),
      });
      saveSession(data.token, data.user);
      showToast(`Account created for ${data.user.name}!`, 'success');
      await loadMyOrders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    saveSession(null, null);
    showToast('Signed out.');
  });

  document.getElementById('adminToggleBtn').addEventListener('click', showAdminView);
  document.getElementById('backToStoreBtn').addEventListener('click', showStorefrontView);
  document.getElementById('brandHomeLink').addEventListener('click', showStorefrontView);
  document.getElementById('cancelEditBtn').addEventListener('click', resetProductForm);

  document.getElementById('adminProductForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editProductId').value;
    const body = {
      name: document.getElementById('prodName').value.trim(),
      category: document.getElementById('prodCategory').value.trim(),
      price_cents: Math.round(Number(document.getElementById('prodPriceDollars').value) * 100),
      stock: Number(document.getElementById('prodStock').value),
      badge: document.getElementById('prodBadge').value.trim() || null,
      icon: document.getElementById('prodIcon').value,
      accent_color: document.getElementById('prodColor').value,
      description: document.getElementById('prodDescription').value.trim(),
    };

    try {
      if (editId) {
        await apiRequest(`/api/products/${editId}`, { method: 'PUT', body: JSON.stringify(body) });
        showToast('Product updated.', 'success');
      } else {
        await apiRequest('/api/products', { method: 'POST', body: JSON.stringify(body) });
        showToast('Product created.', 'success');
      }
      resetProductForm();
      await Promise.all([loadProducts(), refreshAdminDashboard()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('adminProductsBody').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('.edit-prod-btn');
    if (editBtn) {
      const id = Number(editBtn.dataset.id);
      const { product } = await apiRequest(`/api/products/${id}`);
      document.getElementById('editProductId').value = String(product.id);
      document.getElementById('productFormTitle').textContent = `Edit: ${product.name}`;
      document.getElementById('cancelEditBtn').classList.remove('hidden');
      document.getElementById('prodName').value = product.name;
      document.getElementById('prodCategory').value = product.category;
      document.getElementById('prodPriceDollars').value = (product.price_cents / 100).toFixed(2);
      document.getElementById('prodStock').value = String(product.stock);
      document.getElementById('prodBadge').value = product.badge || '';
      document.getElementById('prodIcon').value = product.icon || 'box';
      document.getElementById('prodColor').value = product.accent_color || '#4f46e5';
      document.getElementById('prodDescription').value = product.description;
      return;
    }

    const delBtn = e.target.closest('.del-prod-btn');
    if (delBtn) {
      const id = Number(delBtn.dataset.id);
      try {
        await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
        showToast('Product deleted.', 'success');
        await Promise.all([loadProducts(), refreshAdminDashboard()]);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('adminOrdersBody').addEventListener('change', async (e) => {
    const select = e.target.closest('.order-status-select');
    if (!select) return;
    const orderId = Number(select.dataset.orderId);
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: select.value }),
      });
      showToast(`Order #${orderId} updated to ${select.value}.`, 'success');
      await Promise.all([loadProducts(), refreshAdminDashboard()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

async function init() {
  bindEvents();
  updateAuthUi();
  renderCart();
  await Promise.all([checkServerHealth(), loadProducts()]);
}

init();
