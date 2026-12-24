import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ใส่เฉพาะ Project URL และ anon public key จาก Supabase -> Settings -> API
const SUPABASE_URL = 'https://xamdkbrmyxkekaynljjo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_O2O8dzw5tcG2uEQFiiHCug_X4wG9o0I';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const state = {
  items: [],
  members: [],
  orders: [],
  category: "ทั้งหมด",
  searchFilter: "all",
  query: "",
  orderSide: "all",
  activeOrderId: null,
  activeItemId: null,
};

const $ = (id) => document.getElementById(id);

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function itemImage(item) {
  return item?.image_url || "images/oak-chair.jpg";
}

function go(view) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  $(`view-${view}`)?.classList.add("active");
  document.querySelectorAll(".tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.go === view);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showSuccess(title, sub) {
  $("successTitle").textContent = title;
  $("successSub").textContent = sub;
  go("success");
}

async function loadData() {
  const [itemsRes, membersRes, ordersRes] = await Promise.all([
    supabase.from("items").select("*").order("created_at", { ascending: false }),
    supabase.from("members").select("*").order("points", { ascending: false }),
    supabase.from("pickup_orders").select("*, items(title, price, category, image_url)").order("created_at", { ascending: false }),
  ]);

  if (itemsRes.error || membersRes.error || ordersRes.error) {
    $("dbStatus").textContent = "ตรวจ Key/SQL";
    return;
  }

  $("dbStatus").textContent = "Supabase OK";
  state.items = itemsRes.data ?? [];
  state.members = membersRes.data ?? [];
  state.orders = ordersRes.data ?? [];
  renderAll();
}

function cardHtml(item) {
  return `
    <article class="p-card" data-open-item="${item.id}">
      <div class="p-thumb">
        ${item.is_near_you ? '<span class="badge-tag">ใกล้คุณ</span>' : ""}
        <button class="heart-btn" type="button" aria-label="ถูกใจ">♡</button>
        <img src="${esc(itemImage(item))}" alt="${esc(item.title)}" />
      </div>
      <div class="p-body">
        <strong>${esc(item.title)}</strong>
        <span class="p-price">฿${Number(item.price).toLocaleString()}</span>
        <span class="muted-sm">📍 ${esc(item.location_label)} · ${item.distance_km} กม.</span>
      </div>
    </article>
  `;
}

function searchRowHtml(item) {
  return `
    <article class="s-card" data-open-item="${item.id}">
      <div class="s-thumb">
        <img src="${esc(itemImage(item))}" alt="${esc(item.title)}" />
      </div>
      <div class="s-body">
        <strong>${esc(item.title)}</strong>
        <span class="p-price">฿${Number(item.price).toLocaleString()}</span>
        <span class="muted-sm">📍 ${esc(item.location_label)} · ${item.distance_km} กม.</span>
      </div>
      <button class="heart-btn" type="button" aria-label="ถูกใจ">♡</button>
    </article>
  `;
}

function renderExplore() {
  const q = state.query.trim().toLowerCase();
  const list = state.items.filter((i) => {
    const okCat = state.category === "ทั้งหมด" || i.category === state.category;
    const okQ = !q || i.title.toLowerCase().includes(q) || i.location_label.toLowerCase().includes(q);
    return okCat && okQ;
  });
  $("exploreGrid").innerHTML = list.map(cardHtml).join("") || '<p class="muted-sm">ไม่พบสินค้า</p>';
}

function renderSearch() {
  const q = state.query.trim().toLowerCase();
  const list = state.items.filter((i) => {
    const okQ = !q || i.title.toLowerCase().includes(q) || i.location_label.toLowerCase().includes(q);
    if (!okQ) return false;
    if (state.searchFilter === "near") return Number(i.distance_km) <= 1.5;
    if (state.searchFilter === "budget") return Number(i.price) <= 1000;
    if (state.searchFilter === "pickup") return i.status === "available";
    return true;
  });
  $("searchCount").textContent = `พบ ${list.length} รายการ`;
  $("searchGrid").className = "search-list";
  $("searchGrid").innerHTML = list.map(searchRowHtml).join("") || '<p class="muted-sm">ไม่พบรายการ</p>';
}

function renderMessages() {
  const unreadSum = state.orders.reduce((acc, o) => acc + Number(o.unread_count || 0), 0);
  $("unreadPill").textContent = `${unreadSum} ยังไม่ได้อ่าน`;

  const list = state.orders.filter((o) => state.orderSide === "all" || o.order_side === state.orderSide);
  $("threadList").innerHTML = list.map((o) => `
    <div class="thread-card" data-open-order="${o.id}">
      <div class="avatar-circle">${esc((o.seller_name || "ม").slice(0, 1))}</div>
      <div class="thread-meta">
        <div class="thread-top">
          <span>${esc(o.seller_name)}</span>
          <span class="muted-sm">${esc(o.status)}</span>
        </div>
        <div class="muted-sm">${esc(o.items?.title || "สินค้า")} · ${esc(o.pickup_point)}</div>
        <div class="thread-snippet">${esc(o.message_text || "แตะเพื่อเปิดแชตและอัปเดตสถานะ")}</div>
      </div>
      ${o.unread_count > 0 ? `<span class="unread-dot">${o.unread_count}</span>` : ""}
    </div>
  `).join("") || '<p class="muted-sm">ยังไม่มีบทสนทนา</p>';
}

function openChat(orderId) {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) return;
  state.activeOrderId = o.id;
  state.activeItemId = o.item_id;

  $("chatPeerName").textContent = o.seller_name;
  $("chatItemStrip").textContent = `${o.items?.title || "สินค้า"} · ฿${Number(o.items?.price || 0).toLocaleString()}`;
  $("chatPickupPoint").textContent = `${o.pickup_point} (${o.pickup_time})`;
  $("chatStatusSelect").value = o.status;

  $("chatBubbles").innerHTML = `
    <div class="bubble me">สวัสดีค่ะ สินค้ายังอยู่ไหมคะ นัดรับที่ ${esc(o.pickup_point)} ได้ไหม</div>
    <div class="bubble">${esc(o.message_text || "ยังอยู่ค่ะ สะดวกนัดรับตามเวลาได้เลย")}</div>
  `;
  go("chat");
}

function openDetail(itemId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;
  state.activeItemId = item.id;

  $("detailBadge").textContent = `✓ ${item.condition_label}`;
  $("detailArt").innerHTML = `
    <img src="${esc(itemImage(item))}" alt="${esc(item.title)}" />
    <span class="photo-count">1 / 3</span>
  `;
  $("detailCat").textContent = `${item.category} / ${item.condition_label}`;
  $("detailTitle").textContent = item.title;
  $("detailPrice").textContent = `฿${Number(item.price).toLocaleString()}`;
  $("detailDesc").textContent = item.description || "นัดรับในพื้นที่สาธารณะ";
  $("detailSeller").textContent = item.seller_name;
  $("detailArea").textContent = `${item.seller_area} · ${item.location_label} ${item.distance_km} กม.`;
  go("detail");
}

function renderProfile() {
  const m = state.members[0];
  $("profileCard").innerHTML = m
    ? `<span class="badge-tag">สมาชิกยืนยันตัวตน</span>
       <h1>${esc(m.full_name)}</h1>
       <p>ย่าน ${esc(m.area_name)} · แต้มสะสม <strong>${m.points}</strong> คะแนน</p>`
    : "<p>ยังไม่มีข้อมูลสมาชิก</p>";
}

function renderAll() {
  renderExplore();
  renderSearch();
  renderMessages();
  renderProfile();
}

document.addEventListener("click", (e) => {
  const heart = e.target.closest(".heart-btn");
  if (heart) {
    e.stopPropagation();
    heart.textContent = heart.textContent === "♡" ? "♥" : "♡";
    return;
  }

  const nav = e.target.closest("[data-go]");
  if (nav) go(nav.dataset.go);

  const card = e.target.closest("[data-open-item]");
  if (card) openDetail(card.dataset.openItem);

  const thread = e.target.closest("[data-open-order]");
  if (thread) openChat(thread.dataset.openOrder);

  const cat = e.target.closest("#catChips .chip");
  if (cat) {
    document.querySelectorAll("#catChips .chip").forEach((c) => c.classList.remove("active"));
    cat.classList.add("active");
    state.category = cat.dataset.cat;
    renderExplore();
  }

  const fChip = e.target.closest(".f-chip");
  if (fChip) {
    document.querySelectorAll(".f-chip").forEach((c) => c.classList.remove("active"));
    fChip.classList.add("active");
    state.searchFilter = fChip.dataset.filter;
    renderSearch();
  }

  const seg = e.target.closest(".seg-btn");
  if (seg) {
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
    seg.classList.add("active");
    state.orderSide = seg.dataset.side;
    renderMessages();
  }
});

$("chatItemBtn").addEventListener("click", () => {
  if (state.activeItemId) openDetail(state.activeItemId);
});

$("chatStatusSelect").addEventListener("change", async (e) => {
  if (!state.activeOrderId) return;
  const { error } = await supabase
    .from("pickup_orders")
    .update({ status: e.target.value })
    .eq("id", state.activeOrderId);
  if (error) return alert("อัปเดตสถานะไม่สำเร็จ: " + error.message);
  await loadData();
});

$("chatSendForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.activeOrderId) return;
  const txt = $("chatInput").value.trim();
  if (!txt) return;
  const { error } = await supabase
    .from("pickup_orders")
    .update({ message_text: `คุณ: ${txt}`, unread_count: 0 })
    .eq("id", state.activeOrderId);
  if (error) return alert("ส่งข้อความไม่สำเร็จ: " + error.message);
  $("chatInput").value = "";
  await loadData();
  openChat(state.activeOrderId);
});

$("exploreSearch").addEventListener("input", (e) => {
  state.query = e.target.value;
  $("searchInput").value = e.target.value;
  renderExplore();
  renderSearch();
});

$("searchInput").addEventListener("input", (e) => {
  state.query = e.target.value;
  $("exploreSearch").value = e.target.value;
  renderSearch();
});

$("clearSearch").addEventListener("click", () => {
  state.query = "";
  $("searchInput").value = "";
  $("exploreSearch").value = "";
  renderSearch();
  renderExplore();
});

$("sellForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const { error } = await supabase.from("items").insert({
    title: fd.get("title"),
    category: fd.get("category"),
    price: Number(fd.get("price")),
    location_label: fd.get("location_label"),
    distance_km: Number(fd.get("distance_km")) || 1.0,
    condition_label: fd.get("condition_label") || "สภาพดีมาก",
    image_url: fd.get("image_url") || "images/oak-chair.jpg",
    description: fd.get("description"),
    seller_name: state.members[0]?.full_name || "สมาชิกชุมชน",
    seller_area: `สมาชิกในชุมชน${fd.get("location_label")}`,
    is_near_you: true,
    status: "available",
  });
  if (error) return alert("ลงขายไม่สำเร็จ: " + error.message);
  e.target.reset();
  await loadData();
  showSuccess("ลงขายสินค้าแล้ว", "บันทึกข้อมูลลงตาราง items บน Supabase เรียบร้อย");
});

$("orderForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const item = state.items.find((i) => i.id === state.activeItemId);
  if (!item) return;
  const fd = new FormData(e.target);
  const { data, error } = await supabase
    .from("pickup_orders")
    .insert({
      item_id: item.id,
      buyer_name: fd.get("buyer_name"),
      seller_name: item.seller_name,
      order_side: "buying",
      pickup_point: fd.get("pickup_point"),
      pickup_time: fd.get("pickup_time"),
      message_text: fd.get("message_text") || "สนใจนัดรับสินค้าค่ะ",
      unread_count: 1,
      status: "pending",
    })
    .select()
    .single();
  if (error) return alert("จองนัดรับไม่สำเร็จ: " + error.message);
  e.target.reset();
  await loadData();
  if (data?.id) openChat(data.id);
  else showSuccess("ส่งคำขอนัดรับแล้ว", "บันทึกใน pickup_orders เรียบร้อย");
});

$("memberForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const { error } = await supabase.from("members").insert({
    full_name: fd.get("full_name"),
    area_name: fd.get("area_name"),
    phone: fd.get("phone"),
    points: 50,
    verified_badge: true,
  });
  if (error) return alert("สมัครไม่สำเร็จ: " + error.message);
  e.target.reset();
  await loadData();
  showSuccess("ลงทะเบียนสมาชิกแล้ว", "บันทึกข้อมูลลงตาราง members พร้อมแต้มเริ่มต้น 50");
});

loadData();