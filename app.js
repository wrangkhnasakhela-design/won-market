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
  distFilter: "all",
  query: "",
};

const $ = (id) => document.getElementById(id);

function go(view) {
  document.querySelectorAll(".view").forEach((el) => el.classList.remove("active"));
  $(`view-${view}`)?.classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.go === view);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showSuccess(title, body) {
  $("successTitle").textContent = title;
  $("successBody").textContent = body;
  go("success");
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function fetchData() {
  const [itemsRes, membersRes, ordersRes] = await Promise.all([
    supabase.from("items").select("*").order("created_at", { ascending: false }),
    supabase.from("members").select("*").order("points", { ascending: false }),
    supabase.from("pickup_orders").select("*, items(title, price)").order("created_at", { ascending: false }),
  ]);

  if (itemsRes.error || membersRes.error || ordersRes.error) {
    $("dbStatus").textContent = "ตรวจ Key / SQL";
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
    <article class="item-card" data-item-id="${item.id}">
      <div class="item-thumb">${esc(item.category)}</div>
      ${item.is_near_you ? '<span class="tag-lime">ใกล้คุณ</span>' : ""}
      <strong>${esc(item.title)}</strong>
      <span class="price">฿${Number(item.price).toLocaleString()}</span>
      <span class="muted">${esc(item.location_label)} · ${item.distance_km} กม.</span>
    </article>
  `;
}

function renderExplore() {
  const list = state.category === "ทั้งหมด"
    ? state.items
    : state.items.filter((i) => i.category === state.category);
  $("exploreGrid").innerHTML = list.map(cardHtml).join("") || '<p class="muted">ยังไม่มีสินค้าในหมวดนี้</p>';
}

function renderSearch() {
  const q = state.query.trim().toLowerCase();
  const list = state.items.filter((i) => {
    const matchText = !q || i.title.toLowerCase().includes(q) || i.location_label.toLowerCase().includes(q);
    const matchDist = state.distFilter === "all" || Number(i.distance_km) <= 1.5;
    return matchText && matchDist;
  });
  $("searchMeta").textContent = `พบ ${list.length} รายการ`;
  $("searchGrid").innerHTML = list.map(cardHtml).join("") || '<p class="muted">ไม่พบรายการที่ค้นหา</p>';
}

function renderOrders() {
  $("orderCountBadge").textContent = `${state.orders.length} รายการ`;
  $("ordersList").innerHTML = state.orders.map((o) => `
    <div class="order-card">
      <div class="order-head">
        <span>${esc(o.items?.title || "สินค้า")}</span>
        <span class="price">฿${Number(o.items?.price || 0).toLocaleString()}</span>
      </div>
      <div class="muted">ผู้ขอรับ: ${esc(o.buyer_name)} · ${esc(o.pickup_point)} (${esc(o.pickup_time)})</div>
      ${o.message_text ? `<div>“${esc(o.message_text)}”</div>` : ""}
      <select class="input order-status" data-order-id="${o.id}">
        ${["pending", "confirmed", "completed", "cancelled"]
          .map((st) => `<option value="${st}" ${o.status === st ? "selected" : ""}>สถานะ: ${st}</option>`)
          .join("")}
      </select>
    </div>
  `).join("") || '<p class="muted">ยังไม่มีคำขอนัดรับ</p>';

  document.querySelectorAll(".order-status").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const { error } = await supabase
        .from("pickup_orders")
        .update({ status: sel.value })
        .eq("id", sel.dataset.orderId);
      if (error) alert("อัปเดตไม่สำเร็จ: " + error.message);
      else await fetchData();
    });
  });
}

function renderProfile() {
  const m = state.members[0];
  $("activeMemberCard").innerHTML = m
    ? `<span class="tag-lime">สมาชิกยืนยันตัวตน</span>
       <h1>${esc(m.full_name)}</h1>
       <p>ย่าน ${esc(m.area_name)} · แต้มสะสม <strong>${m.points}</strong> คะแนน</p>`
    : "<p>ยังไม่มีสมาชิก</p>";
}

function renderAll() {
  renderExplore();
  renderSearch();
  renderOrders();
  renderProfile();
}

function openDetail(itemId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;

  $("detailBox").innerHTML = `
    <div class="item-thumb" style="height:140px">${esc(item.category)} · ${esc(item.condition_label)}</div>
    <h3 style="margin:0">${esc(item.title)}</h3>
    <div class="price">฿${Number(item.price).toLocaleString()}</div>
    <p class="muted" style="margin:0">${esc(item.description || "นัดรับในพื้นที่สาธารณะ")}</p>
    <p class="muted" style="margin:0">ผู้ขาย: ${esc(item.seller_name)} (${esc(item.location_label)} · ${item.distance_km} กม.)</p>
    <form id="orderForm" class="stack">
      <input class="input" name="buyer_name" placeholder="ชื่อผู้ขอรับสินค้า" required />
      <input class="input" name="pickup_point" placeholder="จุดนัดรับ เช่น BTS อารีย์ ทางออก 3" required />
      <input class="input" name="pickup_time" placeholder="เวลานัดรับ เช่น วันนี้ 17:00 น." required />
      <input class="input" name="message_text" placeholder="ข้อความถึงผู้ขาย" />
      <button class="btn-primary" type="submit">ส่งคำขอนัดรับ</button>
    </form>
  `;

  $("orderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { error } = await supabase.from("pickup_orders").insert({
      item_id: item.id,
      buyer_name: fd.get("buyer_name"),
      pickup_point: fd.get("pickup_point"),
      pickup_time: fd.get("pickup_time"),
      message_text: fd.get("message_text"),
      status: "pending",
    });
    if (error) return alert("บันทึกไม่สำเร็จ: " + error.message);
    await fetchData();
    showSuccess("ส่งคำขอนัดรับแล้ว", `${item.title} ถูกบันทึกใน pickup_orders แล้ว`);
  });

  go("detail");
}

document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-go]");
  if (nav) go(nav.dataset.go);

  const card = e.target.closest("[data-item-id]");
  if (card) openDetail(card.dataset.itemId);

  const cat = e.target.closest("#categoryChips .chip");
  if (cat) {
    document.querySelectorAll("#categoryChips .chip").forEach((c) => c.classList.remove("active"));
    cat.classList.add("active");
    state.category = cat.dataset.cat;
    renderExplore();
  }

  const dist = e.target.closest("[data-dist]");
  if (dist) {
    document.querySelectorAll("[data-dist]").forEach((d) => d.classList.remove("active"));
    dist.classList.add("active");
    state.distFilter = dist.dataset.dist;
    renderSearch();
  }
});

$("quickSearch").addEventListener("input", (e) => {
  state.query = e.target.value;
  $("searchInput").value = e.target.value;
  renderSearch();
});

$("searchInput").addEventListener("input", (e) => {
  state.query = e.target.value;
  renderSearch();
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
    condition_label: fd.get("condition_label"),
    description: fd.get("description"),
    seller_name: state.members[0]?.full_name || "สมาชิกชุมชน",
    is_near_you: true,
    status: "available",
  });
  if (error) return alert("ลงขายไม่สำเร็จ: " + error.message);
  e.target.reset();
  await fetchData();
  showSuccess("ลงขายสินค้าแล้ว", "เพิ่มรายการใหม่ลงตาราง items เรียบร้อย");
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
  await fetchData();
  showSuccess("ลงทะเบียนสมาชิกแล้ว", "บันทึกข้อมูลลงตาราง members พร้อมแต้มเริ่มต้น 50");
});

fetchData();