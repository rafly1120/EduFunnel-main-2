/* =====================================================================
   AMORY Perfume Analytics — UI layer
   Merender halaman dashboard dari AmoryData (data dummy, lihat
   js/amory_data.js). Auth/Supabase tetap ada di js/main.js.
   ===================================================================== */
(function () {
  "use strict";

  /* ------ Konfigurasi AI (belum terhubung) ------
     Isi endpoint (mis. gateway Hermes) agar chatbot memanggil backend.
     Kosong = mode demo (jawaban dari data dummy dashboard). */
  window.AMORY_AI_ENDPOINT = window.AMORY_AI_ENDPOINT || null;

  const C = { gold: "#B69A69", charcoal: "#292722", brown: "#8A7965", beige: "#E9E1D5", sand: "#CDBFA9", rose: "#A88F7A" };
  const PAGES = {
    overview: "Business Overview",
    funnel: "Sales Funnel",
    products: "Product Insights",
    channels: "Marketing Channels",
    customers: "Customer Insights",
    assistant: "Amory AI Assistant"
  };

  const state = { page: "overview", period: "7", channelMetric: "revenue", user: null, chat: [], thinking: false };
  let charts = [];
  const $ = (id) => document.getElementById(id);
  const nf = new Intl.NumberFormat("en-US");
  const num = (v) => nf.format(Math.round(v));
  const pct = (v, d) => (v).toFixed(d === undefined ? 1 : d) + "%";
  const rp = (v) => "Rp " + nf.format(Math.round(v));
  function rpShort(v) {
    if (v >= 1e9) return "Rp " + (v / 1e9).toFixed(2) + " bn";
    if (v >= 1e6) return "Rp " + (v / 1e6).toFixed(1) + " mn";
    return rp(v);
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ================= MODEL ================= */
  function buildModel() {
    const D = window.AmoryData, P = D.PERIODS[state.period];
    const f = P.funnel, stages = D.FUNNEL_STAGES;
    const funnel = stages.map((name, i) => ({
      name: name, value: f[i],
      ofVisitors: (f[i] / f[0]) * 100,
      convFromPrev: i === 0 ? 100 : (f[i] / f[i - 1]) * 100,
      dropFromPrev: i === 0 ? 0 : (1 - f[i] / f[i - 1]) * 100,
      lost: i === 0 ? 0 : f[i - 1] - f[i]
    }));
    const biggest = funnel.slice(1).reduce((a, b) => (b.dropFromPrev > a.dropFromPrev ? b : a));
    const biggestIdx = funnel.indexOf(biggest);
    const orders = f[4], revenue = P.revenue;

    const raw = D.PRODUCTS.map((p) => ({ p: p, rv: p.orders * f[4] * p.price }));
    const rvSum = raw.reduce((a, x) => a + x.rv, 0);
    const products = D.PRODUCTS.map((p, i) => {
      const views = f[1] * p.views, cart = f[2] * p.cart, ord = f[4] * p.orders;
      return { id: p.id, name: p.name, note: p.note, color: p.color, price: p.price,
        views: views, cart: cart, orders: ord, revenue: revenue * (raw[i].rv / rvSum), conv: (ord / views) * 100 };
    });

    const w = D.CHANNELS.map((c) => c.visitors * c.convFactor);
    const wSum = w.reduce((a, b) => a + b, 0);
    const rvw = D.CHANNELS.map((c, i) => (w[i] / wSum) * c.aov);
    const rvwSum = rvw.reduce((a, b) => a + b, 0);
    const channels = D.CHANNELS.map((c, i) => {
      const visitors = f[0] * c.visitors, ord = orders * (w[i] / wSum);
      return { name: c.name, visitors: visitors, orders: ord, revenue: revenue * (rvw[i] / rvwSum), conversion: (ord / visitors) * 100 };
    });

    const aov = revenue / orders;
    return {
      period: state.period, periodLabel: P.label, labels: P.labels, series: P.salesSeries,
      funnel: funnel, biggest: biggest, biggestPrev: funnel[biggestIdx - 1],
      visitors: f[0], orders: orders, revenue: revenue, conversion: (orders / f[0]) * 100,
      products: products, channels: channels,
      newCustomers: P.newCustomers, returningCustomers: P.returningCustomers,
      aov: aov, repeatRate: D.CUSTOMER.repeatRate[state.period],
      behavior: D.CUSTOMER.behavior, categories: D.CUSTOMER.categories
    };
  }

  /* ================= HELPERS UI ================= */
  function bottleSVG(color, size) {
    return `<svg class="bottle" width="${size || 64}" height="${(size || 64) * 1.4}" viewBox="0 0 64 90" aria-hidden="true">
      <rect x="24" y="2" width="16" height="10" rx="2" fill="${C.charcoal}"/>
      <rect x="28" y="12" width="8" height="6" fill="${C.gold}"/>
      <rect x="8" y="18" width="48" height="68" rx="8" fill="${color}" opacity=".92"/>
      <rect x="8" y="18" width="48" height="68" rx="8" fill="none" stroke="${C.gold}" stroke-width="1.2"/>
      <rect x="16" y="40" width="32" height="22" rx="2" fill="#F7F4EE" opacity=".9"/>
      <text x="32" y="55" text-anchor="middle" font-family="Georgia,serif" font-size="8" letter-spacing="2" fill="${C.charcoal}">AMORY</text>
      <path d="M14 26v54" stroke="#fff" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/></svg>`;
  }
  function statCard(label, value, hint) {
    return `<div class="card stat-card"><p class="stat-label">${label}</p><h3 class="stat-value">${value}</h3><p class="stat-hint">${hint || ""}</p></div>`;
  }
  function rankList(items, key, formatter, color) {
    const sorted = items.slice().sort((a, b) => b[key] - a[key]);
    const max = sorted[0][key];
    return `<ol class="rank-list">${sorted.map((x, i) => `
      <li><span class="rank-no">${i + 1}</span>
        <div class="rank-body"><div class="rank-row"><span>${x.name}</span><strong>${formatter(x[key])}</strong></div>
        <div class="bar"><span style="width:${(x[key] / max) * 100}%;background:${color || C.gold}"></span></div></div></li>`).join("")}</ol>`;
  }
  function destroyCharts() { charts.forEach((c) => c.destroy()); charts = []; }
  function chartBase() {
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: C.brown, font: { family: "Inter, sans-serif", size: 12 }, boxWidth: 10, usePointStyle: true } },
        tooltip: { backgroundColor: C.charcoal, titleColor: "#fff", bodyColor: "#F7F4EE", padding: 10, cornerRadius: 4 } },
      scales: { x: { grid: { display: false }, ticks: { color: C.brown } }, y: { grid: { color: "rgba(138,121,101,.15)" }, ticks: { color: C.brown }, beginAtZero: true } }
    };
  }
  function makeChart(id, config) {
    const el = $(id);
    if (!el) return;
    if (typeof Chart === "undefined") {
      el.parentElement.innerHTML = '<p class="chart-fallback">Chart.js failed to load. Data is still available in the tables.</p>';
      return;
    }
    charts.push(new Chart(el.getContext("2d"), config));
  }
  function funnelHTML(m, compact) {
    const max = m.funnel[0].value;
    return `<div class="funnel ${compact ? "compact" : ""}">${m.funnel.map((s, i) => {
      const w = Math.max((s.value / max) * 100, 24);
      const isBig = s === m.biggest;
      return `${i > 0 ? `<div class="funnel-link ${isBig ? "alert" : ""}"><span>${pct(s.convFromPrev)} continue</span><span>${pct(s.dropFromPrev)} drop-off</span></div>` : ""}
        <div class="funnel-stage" style="width:${w}%;--tone:${i}"><span class="fs-name">${s.name}</span><span class="fs-val">${num(s.value)}</span>${compact ? "" : `<span class="fs-pct">${pct(s.ofVisitors)} of visitors</span>`}</div>`;
    }).join("")}</div>`;
  }

  /* ================= PAGES ================= */
  function insightText(m) {
    const topP = m.products.slice().sort((a, b) => b.revenue - a.revenue)[0];
    const topC = m.channels.slice().sort((a, b) => b.revenue - a.revenue)[0];
    const bestConv = m.channels.slice().sort((a, b) => b.conversion - a.conversion)[0];
    return [
      `<strong>${topP.name}</strong> leads revenue with ${rpShort(topP.revenue)} (${pct((topP.revenue / m.revenue) * 100, 0)} of total).`,
      `<strong>${topC.name}</strong> brings the most revenue; <strong>${bestConv.name}</strong> converts best at ${pct(bestConv.conversion, 2)}.`,
      `The largest drop-off is <strong>${m.biggestPrev.name} → ${m.biggest.name}</strong> (${pct(m.biggest.dropFromPrev)}, ${num(m.biggest.lost)} shoppers).`
    ];
  }

  function renderOverview(m) {
    const top = m.products.slice().sort((a, b) => b.orders - a.orders);
    return `
      <div class="grid stats">
        ${statCard("Total Visitors", num(m.visitors), m.periodLabel)}
        ${statCard("Total Orders", num(m.orders), "Completed purchases")}
        ${statCard("Total Revenue", rpShort(m.revenue), rp(m.revenue))}
        ${statCard("Conversion Rate", pct(m.conversion, 2), "Visitors → Purchase")}
      </div>
      <div class="card insight-card"><p class="eyebrow">Key Insights</p><ul>${insightText(m).map((t) => `<li>${t}</li>`).join("")}</ul></div>
      <div class="grid two">
        <div class="card"><div class="card-head"><h3>Sales Performance</h3><span class="muted">Revenue · Rp million</span></div><div class="chart-box"><canvas id="salesChart"></canvas></div></div>
        <div class="card"><div class="card-head"><h3>Customer Conversion Funnel</h3><button class="link-btn" data-go="funnel">View details →</button></div>${funnelHTML(m, true)}</div>
      </div>
      <div class="grid two">
        <div class="card"><div class="card-head"><h3>Revenue Overview</h3><span class="muted">Share by product</span></div><div class="chart-box short"><canvas id="revenueChart"></canvas></div></div>
        <div class="card"><div class="card-head"><h3>Top Performing Products</h3><button class="link-btn" data-go="products">All products →</button></div>
          <div class="top-products">${top.slice(0, 4).map((p) => `<div class="tp">${bottleSVG(p.color, 34)}<div class="tp-info"><strong>${p.name}</strong><span>${num(p.orders)} orders</span></div><span class="tp-rev">${rpShort(p.revenue)}</span></div>`).join("")}</div></div>
      </div>`;
  }
  function afterOverview(m) {
    makeChart("salesChart", { type: "line", data: { labels: m.labels, datasets: [{ label: "Revenue (Rp mn)", data: m.series, borderColor: C.gold, backgroundColor: "rgba(182,154,105,.15)", fill: true, tension: 0.35, pointBackgroundColor: C.charcoal, pointRadius: 3 }] }, options: Object.assign(chartBase(), { plugins: { legend: { display: false }, tooltip: chartBase().plugins.tooltip } }) });
    makeChart("revenueChart", { type: "doughnut", data: { labels: m.products.map((p) => p.name), datasets: [{ data: m.products.map((p) => Math.round(p.revenue)), backgroundColor: [C.charcoal, C.gold, C.brown, C.sand, C.rose], borderColor: "#fff", borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "right", labels: { color: C.brown, usePointStyle: true, boxWidth: 8 } }, tooltip: { callbacks: { label: (c) => " " + c.label + ": " + rpShort(c.parsed) } } } } });
  }

  function renderFunnel(m) {
    return `
      <div class="card funnel-main"><div class="card-head"><h3>Customer Journey</h3><span class="muted">${m.periodLabel}</span></div>${funnelHTML(m, false)}</div>
      <div class="grid two">
        <div class="card highlight"><p class="eyebrow">Biggest Drop-off</p>
          <h3 class="big">${m.biggestPrev.name} → ${m.biggest.name}</h3>
          <p class="muted">${pct(m.biggest.dropFromPrev)} of shoppers leave at this step — <strong>${num(m.biggest.lost)}</strong> people lost.</p></div>
        <div class="card"><p class="eyebrow">Overall</p><h3 class="big">${pct(m.conversion, 2)}</h3><p class="muted">of visitors complete a purchase (${num(m.orders)} of ${num(m.visitors)}).</p></div>
      </div>
      <div class="card"><div class="card-head"><h3>Stage Breakdown</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Stage</th><th>Users</th><th>% of Visitors</th><th>Conversion from previous</th><th>Drop-off</th></tr></thead><tbody>
        ${m.funnel.map((s, i) => `<tr class="${s === m.biggest ? "row-alert" : ""}"><td>${s.name}</td><td>${num(s.value)}</td><td>${pct(s.ofVisitors)}</td><td>${i ? pct(s.convFromPrev) : "—"}</td><td>${i ? pct(s.dropFromPrev) + " (" + num(s.lost) + ")" : "—"}</td></tr>`).join("")}
        </tbody></table></div></div>`;
  }

  function renderProducts(m) {
    return `
      <div class="grid products">${m.products.map((p) => `<div class="card product-card">${bottleSVG(p.color, 56)}<h3>${p.name}</h3><p class="muted">${p.note}</p><p class="price">${rp(p.price)}</p></div>`).join("")}</div>
      <div class="grid three">
        <div class="card"><div class="card-head"><h3>Most Viewed</h3></div>${rankList(m.products, "views", num, C.sand)}</div>
        <div class="card"><div class="card-head"><h3>Most Added to Cart</h3></div>${rankList(m.products, "cart", num, C.gold)}</div>
        <div class="card"><div class="card-head"><h3>Most Purchased</h3></div>${rankList(m.products, "orders", num, C.charcoal)}</div>
      </div>
      <div class="grid two">
        <div class="card"><div class="card-head"><h3>Revenue per Product</h3><span class="muted">Rp million</span></div><div class="chart-box"><canvas id="productRevChart"></canvas></div></div>
        <div class="card"><div class="card-head"><h3>Product Conversion Rate</h3><span class="muted">Views → Purchase</span></div>${rankList(m.products, "conv", (v) => pct(v, 2), C.brown)}</div>
      </div>`;
  }
  function afterProducts(m) {
    makeChart("productRevChart", { type: "bar", data: { labels: m.products.map((p) => p.name.replace("Amory ", "")), datasets: [{ data: m.products.map((p) => Math.round(p.revenue / 1e6)), backgroundColor: C.gold, borderRadius: 3, maxBarThickness: 46 }] }, options: Object.assign(chartBase(), { plugins: { legend: { display: false }, tooltip: chartBase().plugins.tooltip } }) });
  }

  const CH_METRICS = { revenue: ["Revenue", (v) => rpShort(v), (v) => Math.round(v / 1e6)], visitors: ["Visitors", num, Math.round], orders: ["Orders", num, Math.round], conversion: ["Conversion rate (%)", (v) => pct(v, 2), (v) => +v.toFixed(2)] };
  function renderChannels(m) {
    const best = m.channels.slice().sort((a, b) => b.conversion - a.conversion)[0];
    return `
      <div class="card"><div class="card-head"><h3>Channel Performance Comparison</h3>
        <select id="channelMetric" class="inline-select" aria-label="Metric">${Object.keys(CH_METRICS).map((k) => `<option value="${k}" ${k === state.channelMetric ? "selected" : ""}>${CH_METRICS[k][0]}</option>`).join("")}</select></div>
        <div class="chart-box"><canvas id="channelChart"></canvas></div></div>
      <div class="card"><div class="card-head"><h3>Channel Details</h3><span class="muted">Best conversion: <strong>${best.name}</strong></span></div>
        <div class="table-wrap"><table><thead><tr><th>Channel</th><th>Visitors</th><th>Orders</th><th>Revenue</th><th>Conversion</th></tr></thead><tbody>
        ${m.channels.map((c) => `<tr><td>${c.name}</td><td>${num(c.visitors)}</td><td>${num(c.orders)}</td><td>${rp(c.revenue)}</td><td>${pct(c.conversion, 2)}</td></tr>`).join("")}
        </tbody></table></div></div>`;
  }
  function afterChannels(m) {
    const k = state.channelMetric, cfg = CH_METRICS[k];
    makeChart("channelChart", { type: "bar", data: { labels: m.channels.map((c) => c.name), datasets: [{ label: cfg[0] + (k === "revenue" ? " (Rp mn)" : ""), data: m.channels.map((c) => cfg[2](c[k])), backgroundColor: [C.charcoal, C.gold, C.brown, C.sand, C.rose], borderRadius: 3, maxBarThickness: 56 }] }, options: Object.assign(chartBase(), { plugins: { legend: { display: false }, tooltip: chartBase().plugins.tooltip } }) });
    const sel = $("channelMetric");
    if (sel) sel.onchange = function () { state.channelMetric = sel.value; render(); };
  }

  function renderCustomers(m) {
    const total = m.newCustomers + m.returningCustomers;
    return `
      <div class="grid stats">
        ${statCard("New Customers", num(m.newCustomers), pct((m.newCustomers / total) * 100, 0) + " of buyers")}
        ${statCard("Returning Customers", num(m.returningCustomers), pct((m.returningCustomers / total) * 100, 0) + " of buyers")}
        ${statCard("Average Order Value", rpShort(m.aov), rp(m.aov))}
        ${statCard("Repeat Purchase Rate", pct(m.repeatRate), "Customers with 2+ orders")}
      </div>
      <div class="grid two">
        <div class="card"><div class="card-head"><h3>New vs Returning</h3></div><div class="chart-box short"><canvas id="custChart"></canvas></div></div>
        <div class="card"><div class="card-head"><h3>Customer Purchase Behavior</h3><span class="muted">Orders per customer</span></div>
          ${rankList(m.behavior.map((b) => ({ name: b.label, v: b.share * 100 })), "v", (v) => pct(v, 0), C.gold)}
          <div class="divider"></div><p class="eyebrow">Purchase format</p>
          ${rankList(m.categories.map((b) => ({ name: b.label, v: b.share * 100 })), "v", (v) => pct(v, 0), C.brown)}</div>
      </div>`;
  }
  function afterCustomers(m) {
    makeChart("custChart", { type: "doughnut", data: { labels: ["New", "Returning"], datasets: [{ data: [m.newCustomers, m.returningCustomers], backgroundColor: [C.gold, C.charcoal], borderColor: "#fff", borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "right", labels: { color: C.brown, usePointStyle: true, boxWidth: 8 } } } } });
  }

  /* ================= AI ASSISTANT (UI) ================= */
  const SUGGESTIONS = ["Which perfume has the highest sales?", "What is our best marketing channel?", "How many visitors abandoned checkout?", "Summarize this month's performance."];
  function renderAssistant() {
    return `
      <div class="card chat-card">
        <div class="chat-banner"><span class="dot"></span> Demo mode — replies are generated from the sample data in this dashboard. The AI model is not connected yet.</div>
        <div class="chat-log" id="chatLog" aria-live="polite"></div>
        <div class="chips" id="chips">${SUGGESTIONS.map((s) => `<button type="button" class="chip" data-q="${esc(s)}">${esc(s)}</button>`).join("")}</div>
        <form class="chat-form" id="chatForm"><input type="text" id="chatInput" placeholder="Ask Amory about your sales, products or channels…" autocomplete="off" /><button type="submit" class="btn btn-dark" id="chatSend">Send</button></form>
      </div>`;
  }
  function paintChat() {
    const log = $("chatLog");
    if (!log) return;
    const welcome = `<div class="msg bot"><div class="bubble">Hello${state.user ? ", " + esc(state.user.name) : ""}. I'm Amory AI Assistant. Choose a suggested question or type your own.</div></div>`;
    log.innerHTML = welcome + state.chat.map((c) => `<div class="msg ${c.role}"><div class="bubble">${c.role === "user" ? esc(c.text) : c.text}</div></div>`).join("") + (state.thinking ? '<div class="msg bot"><div class="bubble typing"><i></i><i></i><i></i></div></div>' : "");
    log.scrollTop = log.scrollHeight;
    const send = $("chatSend"), input = $("chatInput");
    if (send) send.disabled = state.thinking;
    if (input) input.disabled = state.thinking;
  }
  function demoAnswer(q) {
    const m = buildModel(), t = q.toLowerCase();
    const topP = m.products.slice().sort((a, b) => b.orders - a.orders)[0];
    const topC = m.channels.slice().sort((a, b) => b.revenue - a.revenue)[0];
    if (/perfume|product|sales|parfum|best.?sell|highest/.test(t) && !/channel/.test(t))
      return `For ${m.periodLabel.toLowerCase()}, <strong>${topP.name}</strong> sells the most with ${num(topP.orders)} orders (${rpShort(topP.revenue)}).`;
    if (/channel|marketing|instagram|tiktok|google|referral/.test(t))
      return `<strong>${topC.name}</strong> is the top channel by revenue (${rpShort(topC.revenue)}, ${num(topC.visitors)} visitors, ${pct(topC.conversion, 2)} conversion).`;
    if (/abandon|checkout|cart/.test(t)) {
      const co = m.funnel[3], pu = m.funnel[4];
      return `${num(co.value - pu.value)} visitors reached checkout but did not purchase (${pct(pu.dropFromPrev)} checkout drop-off). Another ${num(m.funnel[2].value - co.value)} left after adding to cart.`;
    }
    if (/summar|performance|overview|month/.test(t))
      return `${m.periodLabel}: ${num(m.visitors)} visitors, ${num(m.orders)} orders, ${rpShort(m.revenue)} revenue, ${pct(m.conversion, 2)} conversion. ${insightText(m)[2]}`;
    return "I can answer questions about top products, marketing channels, checkout drop-off and performance summaries. Try one of the suggested questions.";
  }
  async function ask(q) {
    q = (q || "").trim();
    if (!q || state.thinking) return;
    state.chat.push({ role: "user", text: q });
    state.thinking = true; paintChat();
    let answer = null;
    if (window.AMORY_AI_ENDPOINT) {
      try {
        const res = await fetch(window.AMORY_AI_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, period: state.period }) });
        const data = await res.json();
        answer = esc(data.answer || "");
      } catch (e) { answer = "The AI endpoint could not be reached. Showing a sample-data answer instead: " + demoAnswer(q); }
    } else {
      await new Promise((r) => setTimeout(r, 900));
      answer = demoAnswer(q);
    }
    state.chat.push({ role: "bot", text: answer });
    state.thinking = false; paintChat();
  }
  function afterAssistant() {
    paintChat();
    $("chatForm").onsubmit = function (e) { e.preventDefault(); const i = $("chatInput"); const v = i.value; i.value = ""; ask(v); };
    document.querySelectorAll("#chips .chip").forEach((b) => { b.onclick = () => ask(b.dataset.q); });
  }

  /* ================= RENDER / NAV ================= */
  const VIEWS = {
    overview: [renderOverview, afterOverview], funnel: [renderFunnel], products: [renderProducts, afterProducts],
    channels: [renderChannels, afterChannels], customers: [renderCustomers, afterCustomers], assistant: [renderAssistant, afterAssistant]
  };
  function render() {
    destroyCharts();
    const m = buildModel(), v = VIEWS[state.page];
    $("app").innerHTML = '<div class="page-fade">' + v[0](m) + "</div>";
    $("pageTitle").textContent = PAGES[state.page];
    document.querySelectorAll(".menu-item[data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === state.page));
    if (v[1]) v[1](m);
    document.querySelectorAll("[data-go]").forEach((b) => { b.onclick = () => go(b.dataset.go); });
  }
  function go(page) { state.page = page; closeSidebar(); render(); window.scrollTo(0, 0); }
  function closeSidebar() { $("sidebar").classList.remove("open"); $("sidebarBackdrop").classList.remove("show"); }

  /* ================= MODAL ================= */
  function openModal(html) { $("modalBody").innerHTML = html; $("modalOverlay").hidden = false; }
  function closeModal() { $("modalOverlay").hidden = true; }
  function profileModal() {
    const u = state.user || {};
    openModal(`<h3>Profile</h3><div class="profile-row"><span class="avatar-lg">${esc((u.name || "A").charAt(0).toUpperCase())}</span><div><strong>${esc(u.name || "Amory User")}</strong><p class="muted">${esc(u.email || "—")}</p></div></div>`);
  }
  function settingsModal() {
    openModal(`<h3>Settings</h3><label class="field-label" for="defaultPeriod">Default period</label>
      <select id="defaultPeriod" class="inline-select wide"><option value="7">Last 7 Days</option><option value="month">This Month</option><option value="year">This Year</option></select>
      <p class="muted small">Saved in this browser only.</p><button type="button" class="btn btn-dark" id="saveSettings">Save</button>`);
    $("defaultPeriod").value = state.period;
    $("saveSettings").onclick = function () {
      try { localStorage.setItem("amory_default_period", $("defaultPeriod").value); } catch (e) { /* abaikan */ }
      state.period = $("defaultPeriod").value; $("dateFilter").value = state.period; closeModal(); render();
    };
  }

  /* ================= EXPORT ================= */
  function fileName(ext) { return "amory-report-" + state.period + "-" + new Date().toISOString().slice(0, 10) + "." + ext; }
  function download(content, name, type) {
    const url = URL.createObjectURL(new Blob([content], { type: type }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  function exportReport(type) {
    const m = buildModel();
    if (type === "json") {
      download(JSON.stringify({ app: "Amory Perfume Analytics", dataSource: "sample (dummy) data", period: m.periodLabel, visitors: m.visitors, orders: m.orders, revenue: Math.round(m.revenue), conversionRate: +m.conversion.toFixed(2), funnel: m.funnel, products: m.products, channels: m.channels }, null, 2), fileName("json"), "application/json");
    } else if (type === "csv") {
      const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
      const rows = [["Amory Perfume Analytics (sample data)", m.periodLabel], [], ["Funnel stage", "Users", "Conversion from previous %", "Drop-off %"]]
        .concat(m.funnel.map((s) => [s.name, Math.round(s.value), s.convFromPrev.toFixed(1), s.dropFromPrev.toFixed(1)]))
        .concat([[], ["Product", "Views", "Add to cart", "Orders", "Revenue", "Conversion %"]])
        .concat(m.products.map((p) => [p.name, Math.round(p.views), Math.round(p.cart), Math.round(p.orders), Math.round(p.revenue), p.conv.toFixed(2)]))
        .concat([[], ["Channel", "Visitors", "Orders", "Revenue", "Conversion %"]])
        .concat(m.channels.map((c) => [c.name, Math.round(c.visitors), Math.round(c.orders), Math.round(c.revenue), c.conversion.toFixed(2)]));
      download("\uFEFF" + rows.map((r) => r.map(q).join(",")).join("\n"), fileName("csv"), "text/csv;charset=utf-8");
    } else if (type === "pdf") {
      if (!window.jspdf) { alert("jsPDF failed to load."); return; }
      const doc = new window.jspdf.jsPDF(); let y = 20;
      const line = (t, b) => { if (y > 280) { doc.addPage(); y = 20; } doc.setFont("helvetica", b ? "bold" : "normal"); doc.text(String(t), 18, y); y += 7; };
      doc.setFontSize(16); line("AMORY — Perfume Analytics Report", true); doc.setFontSize(10);
      line("Period: " + m.periodLabel + "  (sample data)");
      line("Visitors: " + num(m.visitors) + " | Orders: " + num(m.orders) + " | Revenue: " + rp(m.revenue) + " | Conversion: " + pct(m.conversion, 2)); y += 3;
      line("Sales funnel", true); m.funnel.forEach((s) => line(s.name + ": " + num(s.value) + "  (" + pct(s.convFromPrev) + " from previous)")); y += 3;
      line("Products", true); m.products.forEach((p) => line(p.name + ": " + num(p.orders) + " orders, " + rp(p.revenue))); y += 3;
      line("Channels", true); m.channels.forEach((c) => line(c.name + ": " + num(c.visitors) + " visitors, " + num(c.orders) + " orders, " + pct(c.conversion, 2)));
      doc.save(fileName("pdf"));
    }
  }

  /* ================= START ================= */
  let wired = false;
  function wire() {
    if (wired) return; wired = true;
    document.querySelectorAll(".menu-item[data-page]").forEach((b) => { b.onclick = () => go(b.dataset.page); });
    $("dateFilter").onchange = function () { state.period = this.value; render(); };
    $("menuToggle").onclick = function () { $("sidebar").classList.add("open"); $("sidebarBackdrop").classList.add("show"); };
    $("sidebarBackdrop").onclick = closeSidebar;
    $("profileButton").onclick = profileModal;
    $("settingsButton").onclick = settingsModal;
    $("modalClose").onclick = closeModal;
    $("modalOverlay").onclick = function (e) { if (e.target === this) closeModal(); };
    const menu = $("exportMenu");
    $("reportToggle").onclick = function (e) { e.stopPropagation(); menu.hidden = !menu.hidden; };
    document.addEventListener("click", function () { menu.hidden = true; });
    document.querySelectorAll("[data-export]").forEach((b) => { b.onclick = () => { menu.hidden = true; exportReport(b.dataset.export); }; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeModal(); closeSidebar(); } });
  }
  async function start() {
    wire();
    try { const saved = localStorage.getItem("amory_default_period"); if (saved && window.AmoryData.PERIODS[saved]) state.period = saved; } catch (e) { /* abaikan */ }
    $("dateFilter").value = state.period;
    state.page = "overview";
    try { await window.AmoryData.load(); } catch (e) { console.error("Gagal memuat data Amory:", e); }
    render();
    try {
      const u = await getCurrentSupabaseUser();
      if (u) {
        state.user = { name: (u.user_metadata && u.user_metadata.full_name) || (u.email || "").split("@")[0], email: u.email };
        $("greetingText").textContent = "Welcome back, " + state.user.name;
      }
    } catch (e) { /* tetap tampil tanpa nama */ }
  }

  window.AmoryUI = { start: start, go: go };
})();
