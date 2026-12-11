const ZALO_PHONE = "0899887613";

let PRODUCTS = [];
let CATEGORIES = ["Tất cả"];

let state = {
  category: "Tất cả",
  search: "",
  sort: "featured",
  wishlistOnly: false,
  wishlist: JSON.parse(localStorage.getItem("omnimart_wish") || "[]"),
  cart: JSON.parse(localStorage.getItem("omnimart_cart") || "[]"),
  discountRate: 0
};

const formatVND = (n) => Number(n || 0).toLocaleString("vi-VN") + "₫";

function saveState() {
  localStorage.setItem("omnimart_wish", JSON.stringify(state.wishlist));
  localStorage.setItem("omnimart_cart", JSON.stringify(state.cart));
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 2400);
}

async function fetchLiveProducts() {
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw new Error("Không thể tải sản phẩm");
    const data = await res.json();
    PRODUCTS = Array.isArray(data.products) ? data.products : [];

    const uniqueCats = [...new Set(PRODUCTS.map((p) => p.category).filter(Boolean))];
    CATEGORIES = ["Tất cả", ...uniqueCats];
    if (!CATEGORIES.includes(state.category)) state.category = "Tất cả";

    renderCategories();
    renderProducts();
    renderCart();
  } catch (err) {
    console.error("Sync error:", err);
  }
}

function renderCategories() {
  const el = document.getElementById("categoryList");
  el.innerHTML = CATEGORIES.map(
    (cat) => `<button class="cat-pill ${state.category === cat ? "active" : ""}" data-cat="${cat}">${cat}</button>`
  ).join("");

  el.querySelectorAll(".cat-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.category = btn.dataset.cat;
      renderCategories();
      renderProducts();
    });
  });
}

function getFilteredProducts() {
  let list = PRODUCTS.filter((p) => {
    const matchCat = state.category === "Tất cả" || p.category === state.category;
    const q = state.search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      (p.description || "").toLowerCase().includes(q);
    const matchWish = !state.wishlistOnly || state.wishlist.includes(p.id);
    return matchCat && matchSearch && matchWish;
  });

  if (state.sort === "price-asc") list.sort((a, b) => a.price - b.price);
  else if (state.sort === "price-desc") list.sort((a, b) => b.price - a.price);
  else if (state.sort === "rating") list.sort((a, b) => b.stock - a.stock);

  return list;
}

function renderProducts() {
  const grid = document.getElementById("productGrid");
  const empty = document.getElementById("emptyState");
  const list = getFilteredProducts();

  if (list.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  grid.innerHTML = list
    .map((p) => {
      const isWished = state.wishlist.includes(p.id);
      const badgeClass = p.stockAvailable ? "new" : "";
      return `
        <article class="product-card">
          <div class="product-thumb" onclick="openModal(${p.id})">
            ${p.badge ? `<span class="product-badge ${badgeClass}">${p.badge}</span>` : ""}
            <button class="wish-toggle" onclick="event.stopPropagation(); toggleWish(${p.id})" title="Yêu thích">
              ${isWished ? "❤️" : "🤍"}
            </button>
            ${p.image
              ? `<img src="${p.image}" alt="${p.name}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline';"><span style="display:none">${p.icon || "📦"}</span>`
              : `<span>${p.icon || "📦"}</span>`}
          </div>
          <div class="product-info">
            <span class="product-cat">${p.category}</span>
            <h3 class="product-title" onclick="openModal(${p.id})">${p.name}</h3>
            <div class="product-rating">📦 Kho còn: ${p.stock}</div>
            <div class="product-price-row">
              <span class="price">${formatVND(p.price)}</span>
            </div>
            ${p.directAction === "tempmail"
              ? `<button class="btn btn-primary btn-full" onclick="openTempMailModal()">🚀 Dùng ngay</button>`
              : p.directUrl
              ? `<a class="btn btn-primary btn-full" href="${p.directUrl}" target="_blank" rel="noopener">🚀 Dùng ngay</a>`
              : `<button class="btn btn-primary btn-full" ${!p.stockAvailable ? "disabled" : ""} onclick="buyViaZalo(${p.id})">${p.stockAvailable ? "💬 Mua qua Zalo" : "Hết hàng"}</button>`}
          </div>
        </article>
      `;
    })
    .join("");
}

function toggleWish(id) {
  if (state.wishlist.includes(id)) {
    state.wishlist = state.wishlist.filter((x) => x !== id);
    showToast("Đã bỏ khỏi danh sách yêu thích");
  } else {
    state.wishlist.push(id);
    showToast("❤️ Đã thêm vào yêu thích");
  }
  saveState();
  updateBadges();
  renderProducts();
}

function buyViaZalo(id) {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) return;
  const msg = `Chào shop, tôi muốn mua sản phẩm: ${p.name} (Giá: ${formatVND(p.price)})`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(msg).catch(() => {});
  }
  showToast("💬 Đã soạn sẵn nội dung mua hàng, đang mở Zalo...");
  window.open(`https://zalo.me/${ZALO_PHONE}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
}

function addToCart(id) {
  const existing = state.cart.find((item) => item.id === id);
  if (existing) existing.qty += 1;
  else state.cart.push({ id, qty: 1 });
  saveState();
  updateBadges();
  renderCart();
  showToast("🛒 Đã thêm sản phẩm vào giỏ hàng");
}

function updateQty(id, delta) {
  const item = state.cart.find((x) => x.id === id);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter((x) => x.id !== id);
  saveState();
  updateBadges();
  renderCart();
}

function updateBadges() {
  const wishEl = document.getElementById("wishlistCount");
  if (wishEl) wishEl.textContent = state.wishlist.length;
  const cartEl = document.getElementById("cartCount");
  if (cartEl) {
    const totalQty = state.cart.reduce((sum, item) => sum + item.qty, 0);
    cartEl.textContent = totalQty;
  }
}

function renderCart() {
  const container = document.getElementById("cartItems");
  if (state.cart.length === 0) {
    container.innerHTML = `<p style="text-align:center; color:#64748b; padding:40px 0;">Giỏ hàng đang trống. Hãy chọn thêm sản phẩm nhé!</p>`;
  } else {
    container.innerHTML = state.cart
      .map((item) => {
        const p = PRODUCTS.find((x) => x.id === item.id);
        if (!p) return "";
        return `
          <div class="cart-item">
            <div class="cart-item-icon">${p.icon || "📦"}</div>
            <div class="cart-item-info">
              <div class="cart-item-title">${p.name}</div>
              <div class="cart-item-price">${formatVND(p.price)}</div>
              <div class="qty-controls">
                <button onclick="updateQty(${p.id}, -1)">-</button>
                <span>${item.qty}</span>
                <button onclick="updateQty(${p.id}, 1)">+</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  const subtotal = state.cart.reduce((sum, item) => {
    const p = PRODUCTS.find((x) => x.id === item.id);
    return sum + (p ? p.price * item.qty : 0);
  }, 0);

  const discount = Math.round(subtotal * state.discountRate);
  const total = subtotal - discount;

  document.getElementById("cartSubtotal").textContent = formatVND(subtotal);
  document.getElementById("cartDiscount").textContent = "-" + formatVND(discount);
  document.getElementById("discountRow").style.display = discount > 0 ? "flex" : "none";
  document.getElementById("cartTotal").textContent = formatVND(total);
}

function openModal(id) {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) return;
  const descHtml = (p.description || "Không có mô tả.").replace(/\n/g, "<br>");
  document.getElementById("modalBody").innerHTML = `
    <div class="modal-product">
      <div class="modal-icon">
        ${p.image
          ? `<img src="${p.image}" alt="${p.name}" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline';"><span style="display:none">${p.icon || "📦"}</span>`
          : `<span>${p.icon || "📦"}</span>`}
      </div>
      <div style="flex:1">
        <span class="product-cat">${p.category}</span>
        <h2 style="margin:6px 0;">${p.name}</h2>
        <div class="product-rating">📦 Kho còn: ${p.stock}</div>
        <p style="color:#475569; margin:12px 0; font-size:0.92rem; max-height:180px; overflow-y:auto;">${descHtml}</p>
        <div class="product-price-row">
          <span class="price">${formatVND(p.price)}</span>
        </div>
        ${p.directAction === "tempmail"
          ? `<button class="btn btn-primary" onclick="openTempMailModal()">🚀 Dùng ngay</button>`
          : p.directUrl
          ? `<a class="btn btn-primary" href="${p.directUrl}" target="_blank" rel="noopener" onclick="closeModal();">🚀 Dùng ngay</a>`
          : `<button class="btn btn-primary" ${!p.stockAvailable ? "disabled" : ""} onclick="buyViaZalo(${p.id}); closeModal();">${p.stockAvailable ? "💬 Mua qua Zalo" : "Hết hàng"}</button>`}
      </div>
    </div>
  `;
  document.getElementById("productModal").classList.remove("hidden");
}

let tempMailState = { address: "", token: "", timer: null };

async function openTempMailModal() {
  document.getElementById("productModal").classList.remove("hidden");
  document.getElementById("modalBody").innerHTML = `
    <div>
      <h2 style="margin-bottom:8px;">✉️ Mail Tạm Trực Tiếp</h2>
      <p style="color:#64748b; font-size:0.9rem; margin-bottom:14px;">Nhận email & mã OTP ngay trên web (tự làm mới mỗi 5 giây).</p>
      <div style="display:flex; gap:8px; margin-bottom:12px;">
        <input id="tmAddress" type="text" readonly value="Đang tạo email..." style="flex:1; padding:10px 12px; border:1px solid #e2e8f0; border-radius:8px; font-weight:600;" />
        <button class="btn btn-primary" onclick="copyTempMail()">Copy</button>
        <button class="btn btn-secondary" style="color:#0f172a; border-color:#e2e8f0;" onclick="createNewTempMail()">Đổi mail</button>
      </div>
      <div id="tmInbox" style="border:1px solid #e2e8f0; border-radius:10px; padding:12px; max-height:240px; overflow-y:auto; background:#f8fafc;">
        <p style="color:#64748b; text-align:center;">Đang chờ thư đến...</p>
      </div>
    </div>
  `;
  await createNewTempMail();
}

async function createNewTempMail() {
  clearInterval(tempMailState.timer);
  const addrInput = document.getElementById("tmAddress");
  if (addrInput) addrInput.value = "Đang tạo email...";
  try {
    const res = await fetch("/api/tempmail/create", { method: "POST" });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Lỗi tạo mail");
    tempMailState.address = data.address;
    tempMailState.token = data.token;
    if (addrInput) addrInput.value = data.address;
    refreshTempMailInbox();
    tempMailState.timer = setInterval(refreshTempMailInbox, 5000);
  } catch (err) {
    if (addrInput) addrInput.value = "Lỗi: " + err.message;
  }
}

function copyTempMail() {
  if (!tempMailState.address) return;
  navigator.clipboard?.writeText(tempMailState.address);
  showToast("✅ Đã sao chép: " + tempMailState.address);
}

async function refreshTempMailInbox() {
  if (!tempMailState.token) return;
  const inbox = document.getElementById("tmInbox");
  if (!inbox) return;
  try {
    const res = await fetch(`/api/tempmail/messages?token=${encodeURIComponent(tempMailState.token)}`);
    const data = await res.json();
    const msgs = data.messages || [];
    if (msgs.length === 0) {
      inbox.innerHTML = `<p style="color:#64748b; text-align:center;">Chưa có thư nào. Hệ thống tự kiểm tra mỗi 5 giây...</p>`;
      return;
    }
    inbox.innerHTML = msgs
      .map(
        (m) => `
        <div style="padding:8px; border-bottom:1px solid #e2e8f0; cursor:pointer;" onclick="readTempMail('${m.id}')">
          <div style="font-weight:700; font-size:0.9rem;">${m.subject || "(Không có tiêu đề)"}</div>
          <div style="font-size:0.8rem; color:#64748b;">Từ: ${m.from?.address || ""}</div>
        </div>
      `
      )
      .join("");
  } catch {}
}

async function readTempMail(id) {
  const inbox = document.getElementById("tmInbox");
  if (!inbox) return;
  const res = await fetch(`/api/tempmail/message?id=${encodeURIComponent(id)}&token=${encodeURIComponent(tempMailState.token)}`);
  const data = await res.json();
  const m = data.message || {};
  inbox.innerHTML = `
    <button class="btn btn-secondary" style="color:#0f172a; border-color:#e2e8f0; margin-bottom:10px; padding:4px 10px; font-size:0.8rem;" onclick="refreshTempMailInbox()">← Quay lại hộp thư</button>
    <h4 style="margin-bottom:6px;">${m.subject || "(Không có tiêu đề)"}</h4>
    <div style="font-size:0.85rem; white-space:pre-wrap; color:#334155;">${m.text || m.intro || ""}</div>
  `;
}

function closeModal() {
  clearInterval(tempMailState.timer);
  document.getElementById("productModal").classList.add("hidden");
}

function toggleCart(open) {
  document.getElementById("cartDrawer").classList.toggle("open", open);
  document.getElementById("cartOverlay").classList.toggle("hidden", !open);
}

// Event Listeners
const searchInput = document.getElementById("searchInput");
if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderProducts();
  });
}

const sortSelect = document.getElementById("sortSelect");
if (sortSelect) {
  sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderProducts();
  });
}

const wishBtn = document.getElementById("wishlistFilterBtn");
if (wishBtn) {
  wishBtn.addEventListener("click", (e) => {
    state.wishlistOnly = !state.wishlistOnly;
    e.currentTarget.classList.toggle("active", state.wishlistOnly);
    renderProducts();
  });
}

document.getElementById("resetFiltersBtn").addEventListener("click", () => {
  state.category = "Tất cả";
  state.search = "";
  state.wishlistOnly = false;
  if (searchInput) searchInput.value = "";
  if (wishBtn) wishBtn.classList.remove("active");
  renderCategories();
  renderProducts();
});

const flashSaleBtn = document.getElementById("flashSaleBtn");
if (flashSaleBtn) {
  flashSaleBtn.addEventListener("click", () => {
    state.category = "Tất cả";
    state.sort = "price-asc";
    document.getElementById("sortSelect").value = "price-asc";
    renderCategories();
    renderProducts();
    document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
  });
}

const openCartBtn = document.getElementById("openCartBtn");
if (openCartBtn) openCartBtn.addEventListener("click", () => toggleCart(true));
document.getElementById("closeCartBtn").addEventListener("click", () => toggleCart(false));
document.getElementById("cartOverlay").addEventListener("click", () => toggleCart(false));
document.getElementById("closeModalBtn").addEventListener("click", closeModal);
document.getElementById("modalBackdrop").addEventListener("click", closeModal);

document.getElementById("applyCouponBtn").addEventListener("click", () => {
  const code = document.getElementById("couponInput").value.trim().toUpperCase();
  const msg = document.getElementById("couponMessage");
  if (code === "GIAM10") {
    state.discountRate = 0.1;
    msg.textContent = "✅ Đã áp dụng mã giảm 10%!";
    msg.style.color = "#10b981";
  } else {
    state.discountRate = 0;
    msg.textContent = "❌ Mã không hợp lệ. Thử: GIAM10";
    msg.style.color = "#ef4444";
  }
  renderCart();
});

document.getElementById("checkoutBtn").addEventListener("click", () => {
  if (state.cart.length === 0) {
    showToast("Giỏ hàng đang trống!");
    return;
  }
  state.cart = [];
  state.discountRate = 0;
  saveState();
  updateBadges();
  renderCart();
  toggleCart(false);
  showToast("🎉 Đặt hàng thành công! Cảm ơn bạn đã mua sắm tại OmniMart.");
});

// Init + auto-sync every 15s (24/7)
updateBadges();
fetchLiveProducts();
setInterval(fetchLiveProducts, 15000);
