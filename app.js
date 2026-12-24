import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// แทนที่ด้วยค่าจาก Supabase -> Settings -> API (ใช้เฉพาะ anon public key)
const SUPABASE_URL = "https://YOUR_PROJECT_REF.supabase.co";
const SUPABASE_ANON_KEY = "YOUR_ANON_PUBLIC_KEY";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let state = {
  items: [],
  members: [],
  orders: [],
  category: "ทั้งหมด",
  selectedItemId: null,
};

const el = (id) => document.getElementById(id);

function go(viewName) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  el(`view-${viewName}`)?.classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.go === viewName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showSuccess(title, desc) {
  el("successTitle").textContent = title;
  el("successDesc").textContent = desc;
  go("success");
}

async function loadAll() {
  const [itemsRes, membersRes, ordersRes] = await Promise.all([
    supabase.from("items").select("*").order("created_at", { ascending: false }),
    supabase.from("members").select("*").order("points", { ascending: false }),
    supabase.from("pickup_orders").select("*, items(title, price)").order("created_at", { ascending: false }),
  ]);

  if (itemsRes.error || membersRes.error || ordersRes.error) {
    el("dbStatus").textContent = "ตรวจสอบ Key / RLS";
    return;
  }

  el("dbStatus").textContent = "Supabase พร้อมใช้";
  state.items = itemsRes.data ?? [];
  state.members = membersRes.data ?? [];
  state.orders = ordersRes.data ?? [];
  render();
}

function renderItemCard(item) {
  return `
    <article class="item-card" data-open-item="${item.id}">
      ${item.is_near_you ? '<span class="badge-lime">ใกล้คุณ</span>' : ""}
      <strong>${escapeHtml(item.title)}</strong>
      <span class="price">฿${Number(item.price).toLocaleString()}</span>
      <span class="muted">${escapeHtml(item.location_label)} · ${item.distance_km} กม.</span>
    </article>
  `;
}

function render() {
  const filtered = state.category === "ทั้งหมด"
    ? state.items
    : state.items.filter((i) => i.category === state.category);

  el("homeGrid").innerHTML = filtered.slice(0, 4).map(renderItemCard).join("") || '<p class="muted">ไม่มีสินค้า</p>';
  renderSearch();
  renderMember();
  renderOrders();
}

function renderSearch() {
  const q = (el("searchInput").value || "").trim().toLowerCase();
  const list = state.items.filter(
    (i) => i.title.toLowerCase().includes(q) || i.location_label.toLowerCase().includes(q)
  );
  el("searchGrid").innerHTML = list.map(renderItemCard).join("") || '<p class="muted">ไม่พบรายการ</p>';
}

function openDetail(itemId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;
  state.selectedItemId = item.id;

  el("detailCard").innerHTML = `
    <span class="badge-lime">${escapeHtml(item.category)} · ${escapeHtml(item.condition_label)}</span>
    <h3 style="margin:0">${escapeHtml(item.title)}</h3>
    <div class="price">฿${Number(item.price).toLocaleString()}</div>
    <p class="muted" style="margin:0">${escapeHtml(item.description || "นัดรับในพื้นที่สาธารณะ")}</p>
    <p class="muted" style="margin:0">ผู้ขาย: ${escapeHtml(item.seller_name)} (${escapeHtml(item.location_label)})</p>
    <form id="orderForm" class="stack">
      <input class="input" name="buyer_name" placeholder="ชื่อผู้ขอรับสินค้า" required />
      <input class="input" name="pickup_point" placeholder="จุดนัดรับ เช่น BTS อารีย์ ทางออก 3" required />
      <input class="input" name="pickup_time" placeholder="เวลานัดรับ เช่น วันนี้ 17:00 น." required />
      <button class="btn-primary" type="submit">ยืนยันคำขอนัดรับ</button>
    </form>
  `;

  el("orderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { error } = await supabase.from("pickup_orders").insert({
      item_id: item.id,
      buyer_name: fd.get("buyer_name"),
      pickup_point: fd.get("pickup_point"),
      pickup_time: fd.get("pickup_time"),
      status: "pending",
    });
    if (error) return alert("บันทึกไม่สำเร็จ: " + error.message);
    await loadAll();
    showSuccess("ส่งคำขอนัดรับแล้ว", `สินค้า: ${item.title} สถานะเริ่มต้นเป็น pending`);
  });

  go("detail");
}

function renderMember() {
  const m = state.members[0];
  el("memberSummary").innerHTML = m
    ? `<strong>${escapeHtml(m.full_name)}</strong><div class="muted" style="color:#dce8e1">ย่าน ${escapeHtml(m.area_name)} · แต้มสะสม ${m.points} คะแนน</div>`
    : "ยังไม่มีข้อมูลสมาชิก";
}

function renderOrders() {
  el("ordersList").innerHTML = state.orders.map((o) => `
    <div class="order-row">
      <div class="order-top">
        <span>${escapeHtml(o.items?.title || "รายการสินค้า")}</span>
        <span>${escapeHtml(o.buyer_name)}</span>
      </div>
      <div class="muted">${escapeHtml(o.pickup_point)} · ${escapeHtml(o.pickup_time)}</div>
      <select class="input order-status" data-order-id="${o.id}">
        ${["pending", "confirmed", "completed", "cancelled"]
          .map((st) => `<option value="${st}" ${o.status === st ? "selected" : ""}>${st}</option>`)
          .join("")}
      </select>
    </div>
  `).join("");

  document.querySelectorAll(".order-status").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const { error } = await supabase
        .from("pickup_orders")
        .update({ status: sel.value })
        .eq("id", sel.dataset.orderId);
      if (error) alert("อัปเดตไม่สำเร็จ: " + error.message);
      else await loadAll();
    });
  });
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[m]));
}

document.addEventListener("click", (e) => {
  const goBtn = e.target.closest("[data-go]");
  if (goBtn) go(goBtn.dataset.go);

  const itemCard = e.target.closest("[data-open-item]");
  if (itemCard) openDetail(itemCard.dataset.openItem);

  const chip = e.target.closest(".chip");
  if (chip) {
    document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    state.category = chip.dataset.cat;
    render();
  }
});

el("searchInput").addEventListener("input", renderSearch);

el("sellForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const { error } = await supabase.from("items").insert({
    title: fd.get("title"),
    category: fd.get("category"),
    price: Number(fd.get("price")),
    location_label: fd.get("location_label"),
    distance_km: Number(fd.get("distance_km")) || 1.0,
    description: fd.get("description"),
    seller_name: state.members[0]?.full_name || "สมาชิกชุมชน",
    is_near_you: true,
    status: "available",
  });
  if (error) return alert("ลงขายไม่สำเร็จ: " + error.message);
  e.target.reset();S
  await loadAll();
  showSuccess("ลงขายสินค้าเรียบร้อย", "ข้อมูลถูกบันทึกลงตาราง items บน Supabase แล้ว");
});

loadAll();s