const http = require("http");
const fs = require("fs");
const path = require("path");

// Load .env manually (zero dependencies)
function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv();

const PORT = Number(process.env.PORT || 3000);
const VANQUY_URL = process.env.VANQUY_API_URL || "https://api.vanquy.com/api/v1/products";
const VANQUY_KEY = process.env.VANQUY_API_KEY || "";
const NGHIENTRICK_URL = process.env.NGHIENTRICK_API_URL || "https://nghientrick-103-77-214-66.sslip.io/api/reseller/v1/shop/products";
const NGHIENTRICK_KEY = process.env.NGHIENTRICK_API_KEY || "";
const MARKUP_VND = Number(process.env.MARKUP_VND || 30000);
const SYNC_INTERVAL_MS = Number(process.env.SYNC_INTERVAL_MS || 60000);

let cachedProducts = [];
let lastSyncAt = null;
let lastError = null;

function mapCategoryIcon(category = "") {
  const c = category.toLowerCase();
  if (c.includes("capcut") || c.includes("wink")) return "🎬";
  if (c.includes("chatgpt") || c.includes("claude") || c.includes("gemini") || c.includes("muse")) return "🤖";
  if (c.includes("canva") || c.includes("adobe")) return "🎨";
  if (c.includes("windows")) return "🪟";
  if (c.includes("youtube")) return "▶️";
  if (c.includes("spotify")) return "🎵";
  if (c.includes("icloud")) return "☁️";
  if (c.includes("vpn") || c.includes("hma")) return "🛡️";
  if (c.includes("locket")) return "📸";
  return "📦";
}

function mapCategoryImage(category = "", name = "") {
  const c = `${category} ${name}`.normalize("NFKD").toLowerCase();
  if (c.includes("chatgpt") || c.includes("chat gpt") || c.includes("gpt")) return "/images/chatgpt.png";
  if (c.includes("voucher")) return "/images/voucher.webp";
  if (c.includes("quizizz")) return "/images/quizizz.webp";
  if (c.includes("netflix")) return "/images/netflix.png";
  if (c.includes("capcut")) return "https://www.google.com/s2/favicons?domain=capcut.com&sz=256";
  if (c.includes("wink")) return "https://www.google.com/s2/favicons?domain=wink.ai&sz=256";
  if (c.includes("claude")) return "https://www.google.com/s2/favicons?domain=claude.ai&sz=256";
  if (c.includes("gemini")) return "https://www.google.com/s2/favicons?domain=gemini.google.com&sz=256";
  if (c.includes("muse")) return "https://www.google.com/s2/favicons?domain=muse.ai&sz=256";
  if (c.includes("canva")) return "https://www.google.com/s2/favicons?domain=canva.com&sz=256";
  if (c.includes("adobe") || c.includes("𝐚𝐝𝐨𝐛𝐞")) return "https://www.google.com/s2/favicons?domain=adobe.com&sz=256";
  if (c.includes("windows")) return "https://www.google.com/s2/favicons?domain=microsoft.com&sz=256";
  if (c.includes("youtube")) return "https://www.google.com/s2/favicons?domain=youtube.com&sz=256";
  if (c.includes("spotify")) return "https://cdn.simpleicons.org/spotify/1DB954";
  if (c.includes("icloud")) return "https://www.google.com/s2/favicons?domain=icloud.com&sz=256";
  if (c.includes("hma") || c.includes("vpn")) return "https://www.google.com/s2/favicons?domain=hidemyass.com&sz=256";
  if (c.includes("nord")) return "https://www.google.com/s2/favicons?domain=nordvpn.com&sz=256";
  if (c.includes("expressvpn")) return "https://www.google.com/s2/favicons?domain=expressvpn.com&sz=256";
  if (c.includes("duolingo")) return "https://www.google.com/s2/favicons?domain=duolingo.com&sz=256";
  if (c.includes("office") || c.includes("microsoft")) return "/images/office365.webp";
  if (c.includes("instagram")) return "https://www.google.com/s2/favicons?domain=instagram.com&sz=256";
  return "https://www.google.com/s2/favicons?domain=google.com&sz=256";
}

function inferCategoryFromName(name = "") {
  const n = name.normalize("NFKD").toLowerCase();
  if (n.includes("chat") && n.includes("gpt")) return "ChatGPT";
  if (n.includes("claude")) return "Claude";
  if (n.includes("gemini")) return "Gemini";
  if (n.includes("capcut")) return "Capcut";
  if (n.includes("canva")) return "Canva";
  if (n.includes("adobe") || n.includes("𝐚𝐝𝐨𝐛𝐞")) return "Adobe";
  if (n.includes("duolingo")) return "Duolingo";
  if (n.includes("office") || n.includes("𝐨𝐟𝐟𝐢𝐜𝐞")) return "Microsoft Office";
  if (n.includes("nord")) return "NordVPN";
  if (n.includes("expressvpn")) return "ExpressVPN";
  if (n.includes("hma")) return "HMA VPN";
  if (n.includes("muse")) return "Muse AI";
  if (n.includes("instagram")) return "Instagram";
  return "Khác";
}

async function fetchVanQuy() {
  if (!VANQUY_KEY) return [];
  const res = await fetch(VANQUY_URL, { headers: { "X-API-Key": VANQUY_KEY } });
  if (!res.ok) throw new Error(`VanQuy API returned ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.products) ? data.products : [];
  return list.map((p) => {
    const basePrice = Number(p.price || 0);
    return {
      id: Number(p.id),
      source: "vanquy",
      name: p.name,
      category: p.category || "Khác",
      price: basePrice + MARKUP_VND,
      originalPrice: basePrice,
      stock: Number(p.stock || 0),
      stockAvailable: Boolean(p.stock_available),
      description: p.description || "",
      image: mapCategoryImage(p.category, p.name),
      icon: mapCategoryIcon(p.category),
      badge: p.stock > 0 && p.stock <= 5 ? "Sắp hết" : p.stock_available ? "Sẵn hàng" : "Hết hàng"
    };
  });
}

async function fetchNghienTrick() {
  if (!NGHIENTRICK_KEY) return [];
  const res = await fetch(NGHIENTRICK_URL, { headers: { Authorization: `Bearer ${NGHIENTRICK_KEY}` } });
  if (!res.ok) throw new Error(`NghienTrick API returned ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data.products) ? data.products : [];
  return list.map((p) => {
    const basePrice = Number(p.price_vnd || 0);
    const stock = Number(p.stock || 0);
    const category = inferCategoryFromName(p.name);
    return {
      id: 100000 + Number(p.id),
      name: p.name,
      category,
      price: basePrice + MARKUP_VND,
      originalPrice: basePrice,
      stock,
      stockAvailable: stock > 0,
      description: `Sản phẩm từ hệ thống NghienTrick (ID: ${p.id})`,
      image: mapCategoryImage(category, p.name),
      icon: mapCategoryIcon(category),
      badge: stock > 0 && stock <= 5 ? "Sắp hết" : stock > 0 ? "Sẵn hàng" : "Hết hàng"
    };
  });
}

async function syncProducts() {
  try {
    const [vqResult, ntResult] = await Promise.allSettled([fetchVanQuy(), fetchNghienTrick()]);
    const vqList = vqResult.status === "fulfilled" ? vqResult.value : [];
    const ntList = ntResult.status === "fulfilled" ? ntResult.value : [];

    if (vqResult.status === "rejected") console.error("[VanQuy SYNC ERROR]", vqResult.reason.message);
    if (ntResult.status === "rejected") console.error("[NghienTrick SYNC ERROR]", ntResult.reason.message);

    const ntPinnedUtilities = [
      {
        id: 300003,
        source: "nghientrick",
        pinned: true,
        name: "Mail tạm",
        category: "Tiện ích",
        price: 0,
        originalPrice: 0,
        stock: 99,
        stockAvailable: true,
        description: "Nhận email đăng ký trong 15 phút",
        image: "https://www.google.com/s2/favicons?domain=temp-mail.org&sz=256",
        icon: "✉️",
        badge: "📌 Ghim",
        directAction: "tempmail"
      }
    ];

    const ntManualSpotify = [
      {
        id: 200001,
        source: "nghientrick",
        name: "Spotify Premium 6 Tháng (Chính Chủ)",
        category: "Spotify",
        price: 36789 + MARKUP_VND,
        originalPrice: 36789,
        stock: 99,
        stockAvailable: true,
        description: "Nâng cấp Premium cho chính tài khoản của bạn — không cần mật khẩu. Lỗi tự hoàn tiền. (Dán link hồ sơ Spotify khi đặt hàng)",
        image: mapCategoryImage("Spotify", "Spotify"),
        icon: "🎵",
        badge: "Sẵn hàng"
      },
      {
        id: 200002,
        source: "nghientrick",
        name: "Spotify Premium 1 Năm (Chính Chủ)",
        category: "Spotify",
        price: 65000 + MARKUP_VND,
        originalPrice: 65000,
        stock: 99,
        stockAvailable: true,
        description: "Nâng cấp Premium cho chính tài khoản của bạn — không cần mật khẩu. Lỗi tự hoàn tiền. (Dán link hồ sơ Spotify khi đặt hàng)",
        image: mapCategoryImage("Spotify", "Spotify"),
        icon: "🎵",
        badge: "Sẵn hàng"
      }
    ];

    cachedProducts = [...ntPinnedUtilities, ...vqList, ...ntList, ...ntManualSpotify]
      .filter((p) => {
        if (!p.stockAvailable || p.stock <= 0) return false;
        const text = `${p.name} ${p.category}`.toLowerCase();
        if (text.includes("locket") || text.includes("gold") || text.includes("vip")) return false;
        if (p.source === "vanquy" && text.includes("spotify")) return false;
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        const catCmp = a.category.localeCompare(b.category, "vi");
        if (catCmp !== 0) return catCmp;
        return a.price - b.price;
      });
    lastSyncAt = new Date().toISOString();
    lastError = null;
    console.log(`[SYNC] Updated ${cachedProducts.length} products (VanQuy: ${vqList.length}, NghienTrick: ${ntList.length}, +${MARKUP_VND} VND) at ${lastSyncAt}`);
  } catch (err) {
    lastError = err.message;
    console.error("[SYNC ERROR]", err.message);
  }
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg"
};

const server = http.createServer(async (req, res) => {
  const fullUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const urlPath = fullUrl.pathname;

  if (urlPath === "/api/tempmail/create" && req.method === "POST") {
    try {
      const domRes = await fetch("https://api.mail.tm/domains");
      const domData = await domRes.json();
      const domain = domData["hydra:member"]?.[0]?.domain;
      if (!domain) throw new Error("Không lấy được domain mail tạm");

      const rand = Math.random().toString(36).slice(2, 10);
      const address = `prime${rand}@${domain}`;
      const password = `Pw_${rand}_99!`;

      const accRes = await fetch("https://api.mail.tm/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, password })
      });
      if (!accRes.ok) throw new Error("Không tạo được tài khoản mail tạm");

      const tokRes = await fetch("https://api.mail.tm/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, password })
      });
      const tokData = await tokRes.json();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, address, token: tokData.token }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  if (urlPath === "/api/tempmail/messages") {
    try {
      const token = fullUrl.searchParams.get("token") || "";
      const msgRes = await fetch("https://api.mail.tm/messages", {
        headers: { Authorization: `Bearer ${token}` }
      });
      const msgData = await msgRes.json();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, messages: msgData["hydra:member"] || [] }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  if (urlPath === "/api/tempmail/message") {
    try {
      const id = fullUrl.searchParams.get("id") || "";
      const token = fullUrl.searchParams.get("token") || "";
      const detailRes = await fetch(`https://api.mail.tm/messages/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const detail = await detailRes.json();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, message: detail }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  if (urlPath === "/api/products") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        ok: true,
        markupVnd: MARKUP_VND,
        lastSyncAt,
        lastError,
        products: cachedProducts
      })
    );
    return;
  }

  const safePath = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.join(__dirname, path.normalize(safePath));
  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

syncProducts().then(() => {
  setInterval(syncProducts, SYNC_INTERVAL_MS);
  server.listen(PORT, () => {
    console.log(`OmniMart server running at http://localhost:${PORT}`);
  });
});
