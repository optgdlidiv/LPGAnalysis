// LPG / ALP lobby availability dashboard. Reads data/index.json and data/daily/<date>.csv.
const GROUPS = [
  { key: "cas", label: "Casualty (leave/sick/absent)", color: "var(--cas)", cols: ["cas_leave", "cas_sick", "cas_absent"] },
  { key: "trg", label: "Training", color: "var(--trg)", prefix: "trg_" },
  { key: "nd", label: "Non-drafted (TLC/CC/misc)", color: "var(--nd)", prefix: "nd_" },
  { key: "coach", label: "Coaching / SPL trains", color: "var(--coach)", cols: ["misc_coaching_spl"] },
  { key: "le", label: "LE / ECR", color: "var(--le)", cols: ["misc_le_ecr"] },
  { key: "misc", label: "Other misc (officiating, tower wagon, etc.)", color: "var(--misc)",
    cols: ["misc_tower_wagon", "misc_et_duty", "misc_u_suspension", "misc_boff_enquiry", "misc_u_dpo", "misc_officiating", "misc_ba_positive"] },
  { key: "ol", label: "Working other lobby", color: "var(--ol)", prefix: "ol_", optional: true },
];
const LABELS = {
  cas_leave: "Leave", cas_sick: "Sick", cas_absent: "Absent",
  trg_traffic_ch: "Trg: Traffic CH", trg_safety_camp: "Trg: Safety camp", trg_dmu_emu_ref: "Trg: DMU/EMU ref",
  trg_ac_refe: "Trg: AC refresher", trg_nvt_pme: "Trg: NVT/PME", trg_ucli_btc_acc_comp: "Trg: U/CLI/BTC/ACC/comp",
  trg_lhandling_other: "Trg: L/handling/other", trg_lr: "Trg: LR", trg_etc_gzb: "Trg: ETC/GZB",
  trg_dtc_tkd: "Trg: DTC/TKD", trg_pre_coaching: "Trg: Pre coaching",
  nd_tlc_prc_spm: "ND: TLC/PRC SPM", nd_ndbh_tlc_prc: "ND: NDBH TLC PRC", nd_cc_ga_lobby: "ND: CC GA lobby",
  nd_etc_cyz: "ND: ETC CYZ", nd_rly_bd_other: "ND: Rly BD/other",
  misc_tower_wagon: "Tower wagon", misc_et_duty: "ET duty", misc_u_suspension: "Under suspension",
  misc_boff_enquiry: "B/off enquiry", misc_u_dpo: "U/DPO", misc_officiating: "Officiating",
  misc_coaching_spl: "Coaching / SPL trains", misc_le_ecr: "LE / ECR", misc_ba_positive: "BA +ve",
  ol_subtotal: "Working other lobby",
};
// Display names for lobby codes that aren't obvious.
const LOBBY_NAMES = { JHI: "JHI (Jind)" };
const SUBTOTALS = { cas_subtotal: "cas_", trg_subtotal: "trg_", nd_total: "nd_", misc_subtotal: "misc_", ol_subtotal: "ol_" };

const state = { dates: [], data: {}, date: null, crew: "LPG", incOL: true, trendLobby: "Division", sel: "Division", hideZero: true, reason: null };
const $ = (id) => document.getElementById(id);
const fmtPct = (x) => (isFinite(x) ? x.toFixed(1) + "%" : "–");

function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).filter(Boolean).map((l) => {
    const v = l.split(","), o = {};
    head.forEach((h, i) => {
      const s = (v[i] ?? "").trim();
      o[h] = ["date", "crew_type", "lobby"].includes(h) ? s.toUpperCase() : (s === "" ? 0 : Number(s));
    });
    o.date = (v[head.indexOf("date")] || "").trim();
    if (LOBBY_NAMES[o.lobby]) o.lobby = LOBBY_NAMES[o.lobby];
    return o;
  });
}

function colsOf(g, row) {
  if (g.cols) return g.cols;
  return Object.keys(row).filter((k) => k.startsWith(g.prefix) && !(k in SUBTOTALS));
}
function groupVal(g, row) { return colsOf(g, row).reduce((s, c) => s + (row[c] || 0), 0); }
function activeGroups() { return GROUPS.filter((g) => !g.optional || state.incOL); }
function unavail(row) { return activeGroups().reduce((s, g) => s + groupVal(g, row), 0); }
function avail(row) { return row.or - unavail(row); }
function availPct(row) { return row.or > 0 ? (100 * avail(row)) / row.or : NaN; }

function rowsFor(date, crew) {
  return (state.data[date] || []).filter((r) => r.crew_type === crew && r.lobby !== "TOTAL");
}
function totalOf(rows) {
  const t = { lobby: "Division", or: 0 };
  rows.forEach((r) => Object.keys(r).forEach((k) => { if (typeof r[k] === "number") t[k] = (t[k] || 0) + r[k]; }));
  return t;
}

// Use only the days that have a sheet for the current crew type (LPG and ALP can arrive separately).
function syncDates() {
  state.dates = state.allDates.filter((d) => rowsFor(d, state.crew).length);
  if (!state.dates.includes(state.date)) state.date = state.dates[state.dates.length - 1];
  $("date").innerHTML = state.dates.slice().reverse().map((d) => `<option ${d === state.date ? "selected" : ""}>${d}</option>`).join("");
}

async function load() {
  const idx = await (await fetch("data/index.json", { cache: "no-store" })).json();
  state.allDates = idx.dates.slice().sort();
  await Promise.all(state.allDates.map(async (d) => {
    const res = await fetch(`data/daily/${d}.csv`, { cache: "no-store" });
    state.data[d] = res.ok ? parseCSV(await res.text()) : [];
  }));
  // Links can open a given view, e.g. ?crew=ALP&lobby=DLI
  const q = new URLSearchParams(location.search);
  if (q.get("crew")) state.crew = q.get("crew").toUpperCase();
  const ql = (q.get("lobby") || "").toUpperCase();
  if (ql) state.sel = state.trendLobby = ql === "DIVISION" ? "Division" : (LOBBY_NAMES[ql] || ql);
  if (q.get("reason")) state.reason = q.get("reason");
  if (q.get("date")) state.date = q.get("date");
  document.querySelectorAll("#crew button").forEach((x) => x.classList.toggle("on", x.dataset.v === state.crew));
  syncDates();
  $("date").onchange = (e) => { state.date = e.target.value; render(); };
  document.querySelectorAll("#crew button").forEach((b) => b.onclick = () => {
    state.crew = b.dataset.v;
    document.querySelectorAll("#crew button").forEach((x) => x.classList.toggle("on", x === b));
    syncDates();
    render();
  });
  $("trendLobby").onchange = (e) => { state.trendLobby = e.target.value; renderTrend(); };
  $("hideZero").onchange = (e) => { state.hideZero = e.target.checked; render(); };
  document.querySelector(".detail").addEventListener("click", (e) => {
    if (e.target.closest(".close")) { state.reason = null; render(); return; }
    const t = e.target.closest("[data-reason]"); if (!t) return;
    state.reason = state.reason === t.dataset.reason ? null : t.dataset.reason;
    render();
    if (state.reason) $("reasonDetail").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
  $("tiles").onclick = (e) => {
    const t = e.target.closest(".tile"); if (!t) return;
    state.sel = t.dataset.lobby; state.trendLobby = state.sel; render();
    history.replaceState(null, "", `?crew=${state.crew}&lobby=${encodeURIComponent(state.sel.split(" ")[0])}`);
    if (window.innerWidth < 860) document.querySelector(".detail").scrollIntoView({ behavior: "smooth" });
  };
  render();
}

function render() {
  const rows = rowsFor(state.date, state.crew);
  const tot = totalOf(rows);
  renderKPIs(rows, tot);
  renderLegend();
  renderLobbyBars(rows);
  const selRow = state.sel === "Division" ? tot : rows.find((r) => r.lobby === state.sel);
  if (!selRow) state.sel = "Division";
  renderTiles(rows, tot);
  renderDetail(selRow || tot);
  renderMatrix(rows, tot);
  renderOtherLobby(rows, tot);
  renderChecks();
  const lobbies = ["Division", ...rows.map((r) => r.lobby)];
  if (!lobbies.includes(state.trendLobby)) state.trendLobby = "Division";
  $("trendLobby").innerHTML = lobbies.map((l) => `<option ${l === state.trendLobby ? "selected" : ""}>${l}</option>`).join("");
  renderTrend();
  if (window.lrSync) window.lrSync(state);
}

function renderKPIs(rows, tot) {
  const i = state.dates.indexOf(state.date);
  const prev = i > 0 ? totalOf(rowsFor(state.dates[i - 1], state.crew)) : null;
  const delta = (cur, p, pct) => {
    if (p == null) return `<div class="d">no earlier day yet</div>`;
    const d = cur - p, cls = d >= 0 ? "up" : "down";
    return `<div class="d"><span class="${cls}">${d >= 0 ? "+" : ""}${pct ? d.toFixed(1) + " pts" : d}</span> vs ${state.dates[i - 1]}</div>`;
  };
  const worst = rows.filter((r) => r.or > 0).sort((a, b) => availPct(a) - availPct(b))[0];
  const top = activeGroups().map((g) => [g, groupVal(g, tot)]).sort((a, b) => b[1] - a[1])[0];
  const U = unavail(tot);
  $("kpis").innerHTML = [
    ["On roll (OR)", tot.or, `<div class="d">Sanctioned ${tot.ss}</div>`],
    ["Available for goods", avail(tot), delta(avail(tot), prev && avail(prev))],
    ["Availability", fmtPct(availPct(tot)), delta(availPct(tot), prev && availPct(prev), true)],
    ["Not available", U, `<div class="d">${fmtPct((100 * U) / tot.or)} of OR</div>`],
    ["Biggest reason", top[1], `<div class="d">${top[0].label} (${fmtPct((100 * top[1]) / U)})</div>`],
    ["Weakest lobby", worst ? worst.lobby : "–", worst ? `<div class="d">${fmtPct(availPct(worst))} available (${avail(worst)} of ${worst.or})</div>` : ""],
  ].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${d}</div>`).join("");
}

function renderLegend() {
  $("legend").innerHTML = [{ label: "Available", color: "var(--avail)" }, ...activeGroups()]
    .map((g) => `<span><i style="background:${g.color}"></i>${g.label}</span>`).join("");
}

function renderLobbyBars(rows) {
  const sorted = rows.filter((r) => r.or > 0).sort((a, b) => availPct(a) - availPct(b));
  const maxOR = Math.max(...sorted.map((r) => r.or));
  $("lobbyBars").innerHTML = sorted.map((r) => {
    const segs = [{ label: "Available", color: "var(--avail)", v: Math.max(avail(r), 0) },
      ...activeGroups().map((g) => ({ label: g.label, color: g.color, v: groupVal(g, r) }))];
    const inner = segs.filter((s) => s.v > 0).map((s) =>
      `<span style="width:${(100 * s.v) / r.or}%;background:${s.color}" data-tip="${r.lobby}: ${s.label} ${s.v} (${fmtPct((100 * s.v) / r.or)})"></span>`).join("");
    return `<div class="row"><div class="n">${r.lobby}</div>
      <div><div class="bar" style="width:${Math.max(8, (100 * r.or) / maxOR)}%">${inner}</div></div>
      <div class="p" title="${avail(r)} of ${r.or} available">${fmtPct(availPct(r))}</div></div>`;
  }).join("") + (rows.some((r) => r.or === 0) ? `<p class="sub">Lobbies with no crew on roll are hidden: ${rows.filter((r) => r.or === 0).map((r) => r.lobby).join(", ")}.</p>` : "");
}

function renderTiles(rows, tot) {
  const tile = (r) => {
    const p = availPct(r), cls = p < 50 ? "bad" : p < 70 ? "warn" : "";
    return `<button class="tile ${cls} ${r.lobby === state.sel ? "sel" : ""}" data-lobby="${r.lobby}">
      <div class="t">${r.lobby}</div><div class="a">${fmtPct(p)}</div>
      <div class="s">${avail(r)} available of ${r.or}<br>${unavail(r)} not available</div></button>`;
  };
  $("tiles").innerHTML = tile(tot) + rows.filter((r) => r.or > 0).map(tile).join("");
}

function renderDetail(r) {
  const U = unavail(r), A = avail(r);
  $("detailTitle").textContent = `${r.lobby === "Division" ? "Whole division" : r.lobby} · ${state.crew} · ${state.date}`;
  $("detailStats").innerHTML = `
    <div class="dstat"><div class="l">On roll (OR)</div><div class="v">${r.or}</div><div class="p">Sanctioned ${r.ss}</div></div>
    <div class="dstat un"><div class="l">Not available</div><div class="v">${U}</div><div class="p">${fmtPct((100 * U) / r.or)} of OR</div></div>
    <div class="dstat av"><div class="l">Available for goods</div><div class="v">${A}</div><div class="p">${fmtPct((100 * A) / r.or)} of OR</div></div>`;
  renderReasons(r, U);
  renderTopTrend(r);
  renderReasonDetail(r);
}

// --- reason helpers ---
const REASON_NAME = {};
const REASON_COLOR = {};
function initReasonNames() {
  SECTIONS.forEach((sec) => sec.items.forEach(([c, n, col]) => {
    REASON_NAME[c] = sec.ol ? `Working at ${n}` : (sec.title === "Training" ? `Training: ${n}` : n);
    REASON_COLOR[c] = col || sec.color;
  }));
}
let TOP_COLORS = {};
const PALETTE = ["#d1495b", "#00798c", "#edae49", "#30638e", "#8d6cab", "#2e9e6b"];

// Row for a lobby (or Division) on a given date and the current crew type.
function rowAt(date, lobby) {
  const rows = rowsFor(date, state.crew);
  return lobby === "Division" ? totalOf(rows) : rows.find((x) => x.lobby === lobby);
}

// Clustered bar chart: one cluster per day (last 7 days), one bar per series, value label on each bar.
// series: [{name, key, color, pts:[{d, v, label}]}]
function barChart(series, opts = {}) {
  const dates = opts.dates || state.dates.slice(-7);
  const W = opts.w || 760, H = opts.h || 260, L = 36, R = 10, T = 36, B = 30;
  const raw = Math.max(1, ...series.flatMap((s) => s.pts.filter((p) => dates.includes(p.d)).map((p) => p.v)));
  const stepY = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((k) => k * 4 >= raw) || Math.ceil(raw / 4);
  const ymax = stepY * 4;
  const y = (v) => T + ((ymax - v) * (H - T - B)) / ymax;
  const cw = (W - L - R) / dates.length, gap = Math.min(28, cw * 0.18);
  const bw = Math.min(opts.maxBar || 90, (cw - gap) / series.length);
  const fs = bw < 40 ? 10 : 12;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  for (let k = 0; k <= 4; k++) s += `<line x1="${L}" x2="${W - R}" y1="${y(stepY * k)}" y2="${y(stepY * k)}" stroke="#e3e6eb"/><text x="${L - 6}" y="${y(stepY * k) + 4}" text-anchor="end">${stepY * k}</text>`;
  dates.forEach((d, i) => {
    const cx = L + i * cw + cw / 2, x0 = cx - (bw * series.length) / 2;
    if (dates.length > 1 || opts.showDate) s += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${d.slice(5)}</text>`;
    series.forEach((ln, j) => {
      const q = ln.pts.find((p) => p.d === d); if (!q) return;
      const x = x0 + j * bw + 2, w = bw - 4, top = y(q.v);
      s += `<rect class="pt" ${ln.key ? `data-reason="${ln.key}"` : ""} x="${x}" y="${top}" width="${w}" height="${Math.max(0, y(0) - top)}" rx="3" fill="${ln.color}" data-tip="${ln.name}, ${q.d}: ${q.label}"/>`;
      const attrs = `class="vl" ${ln.key ? `data-reason="${ln.key}" cursor="pointer"` : ""} text-anchor="middle" style="font-size:${fs}px"`;
      if (bw >= 80) s += `<text ${attrs} x="${x + w / 2}" y="${top - 5}">${q.label}</text>`;
      else {
        const [n, pc] = q.label.split(" ");
        s += `<text ${attrs} x="${x + w / 2}" y="${top - 18}"><tspan x="${x + w / 2}">${n}</tspan><tspan x="${x + w / 2}" dy="13" style="font-weight:500">${pc || ""}</tspan></text>`;
      }
    });
  });
  return s + `</svg>`;
}

function reasonItems(r) {
  return SECTIONS.flatMap((sec) => sec.items.map(([c]) => [c, r[c] || 0]));
}

function renderTopTrend(r) {
  const U = unavail(r);
  const top = reasonItems(r).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]);
  if (!top.length) { $("topTrend").innerHTML = `<p class="sub">No staff unavailable.</p>`; return; }
  TOP_COLORS = Object.fromEntries(top.map((c, i) => [c, PALETTE[i]]));
  const series = top.map((c, i) => ({
    name: REASON_NAME[c], key: c, color: PALETTE[i],
    pts: state.dates.map((d) => {
      const row = rowAt(d, state.sel); if (!row) return null;
      const u = unavail(row), v = row[c] || 0;
      return { d, v, label: `${v} (${u ? fmtPct((100 * v) / u) : "–"})` };
    }).filter(Boolean),
  }));
  $("topTrend").innerHTML = barChart(series, { showDate: true, dates: [state.date] }) +
    `<div class="lgd">${series.map((s) => `<button data-reason="${s.key}" class="${s.key === state.reason ? "on" : ""}"><i style="background:${s.color}"></i>${s.name}: ${(s.pts.find((p) => p.d === state.date) || {}).label || 0}</button>`).join("")}</div>` +
    "";
}

function renderReasonDetail(r) {
  const c = state.reason;
  if (!c) { $("reasonDetail").innerHTML = ""; return; }
  const name = REASON_NAME[c], color = TOP_COLORS[c] || REASON_COLOR[c];
  // Across lobbies, selected day
  const rows = rowsFor(state.date, state.crew).filter((x) => x.or > 0);
  const tot = totalOf(rowsFor(state.date, state.crew));
  const list = [...rows, tot].map((x) => ({ lobby: x.lobby, v: x[c] || 0, or: x.or, u: unavail(x) }));
  const lob = list.filter((x) => x.lobby !== "Division").sort((a, b) => b.v - a.v);
  const max = Math.max(1, ...lob.map((x) => x.v));
  const bars = lob.map((x) => `<div class="lrow ${x.lobby === state.sel ? "me" : ""}"><div>${x.lobby}</div><div class="bw" style="display:flex;align-items:center;gap:8px">
      <div class="b" style="height:12px;border-radius:3px;width:${(70 * x.v) / max}%;background:${color};min-width:${x.v ? 2 : 0}px"></div>
      <span class="lab" style="font-size:12px;${x.v ? "" : "color:#a4abb6"}">${x.v} (${x.or ? fmtPct((100 * x.v) / x.or) : "–"} of OR)</span></div></div>`).join("");
  // Trend for the selected lobby: count, with % of unavailable
  const pts = state.dates.map((d) => {
    const row = rowAt(d, state.sel); if (!row) return null;
    const u = unavail(row), v = row[c] || 0;
    return { d, v, label: `${v} (${u ? fmtPct((100 * v) / u) : "–"})` };
  }).filter(Boolean);
  const cur = r[c] || 0, U = unavail(r);
  $("reasonDetail").innerHTML = `<div class="rdet"><button class="close">Close</button>
    <h3>${name}</h3>
    <p class="sub">${state.sel === "Division" ? "Whole division" : state.sel}: <b>${cur}</b> staff, ${U ? fmtPct((100 * cur) / U) : "–"} of unavailable staff and ${fmtPct((100 * cur) / r.or)} of OR. Division total: ${tot[c] || 0}.</p>
    <div class="cols">
      <div><b>Day-wise trend, ${state.sel === "Division" ? "whole division" : state.sel}</b>${barChart([{ name, color, pts }], { w: 440, h: 220, maxBar: 60, showDate: true })}</div>
      <div><b>By lobby, ${state.date}</b><div style="margin-top:6px">${bars}</div></div>
    </div></div>`;
}

// Every reason column on the sheet, in the sheet's order and with the sheet's names.
const SECTIONS = [
  { title: "Casualty", color: "var(--cas)", items: [["cas_leave", "Leave"], ["cas_sick", "Sick"], ["cas_absent", "Absent"]] },
  { title: "Training", color: "var(--trg)", items: [["trg_traffic_ch", "Traffic CH"], ["trg_safety_camp", "Safety camp"],
    ["trg_dmu_emu_ref", "DMU/EMU ref"], ["trg_ac_refe", "AC refe CYZ/T-18/PCDM/P3 P4"], ["trg_nvt_pme", "NVT/PME"],
    ["trg_ucli_btc_acc_comp", "U/CLI/BTC/ACC/others/comp"], ["trg_lhandling_other", "L/handling/other"], ["trg_lr", "LR"],
    ["trg_etc_gzb", "ETC/GZB/TRG"], ["trg_dtc_tkd", "DTC/TKD/TRG"], ["trg_pre_coaching", "Pre coaching"]] },
  { title: "Non-drafted TLC/CC/misc", color: "var(--nd)", items: [["nd_tlc_prc_spm", "TLC/PRC SPM division"],
    ["nd_ndbh_tlc_prc", "NDBH TLC PRC"], ["nd_cc_ga_lobby", "CC GA lobby"], ["nd_etc_cyz", "ETC CYZ"], ["nd_rly_bd_other", "Rly BD/other"]] },
  { title: "Miscellaneous", color: "var(--misc)", items: [["misc_tower_wagon", "Tower wagon"], ["misc_et_duty", "ET duty"],
    ["misc_u_suspension", "U/suspension"], ["misc_boff_enquiry", "B/off enquiry"], ["misc_u_dpo", "U/DPO"],
    ["misc_officiating", "Officiating"], ["misc_coaching_spl", "Working in coaching + SPL trains", "var(--coach)"],
    ["misc_le_ecr", "LE/ECR", "var(--le)"], ["misc_ba_positive", "BA +ve"]] },
  { title: "Working other lobby", color: "var(--ol)", ol: true, items: [["ol_dli_ndls", "DLI/NDLS"], ["ol_ghh", "GHH"], ["ol_dee", "DEE"],
    ["ol_gzb", "GZB"], ["ol_anvt", "ANVT"], ["ol_rok", "ROK"], ["ol_tkd", "TKD"], ["ol_ssb", "SSB"], ["ol_mtc_lko", "MTC/LKO"],
    ["ol_krjn", "KRJN"], ["ol_jind", "JHI (Jind)"], ["ol_pnp", "PNP"], ["ol_nzm", "NZM"], ["ol_others", "Others"]] },
];

function renderReasons(r, U) {
  const secs = SECTIONS.filter((sec) => !sec.ol || state.incOL);
  const max = Math.max(1, ...secs.flatMap((sec) => sec.items.map(([c]) => r[c] || 0)));
  const pct = (v) => (U > 0 ? fmtPct((100 * v) / U) : "–");
  let html = "";
  secs.forEach((sec) => {
    const tot = sec.items.reduce((a, [c]) => a + (r[c] || 0), 0);
    const rows = sec.items.filter(([c]) => !state.hideZero || (r[c] || 0) > 0);
    if (state.hideZero && tot === 0) return;
    html += `<div class="rsec"><div><i style="background:${sec.color}"></i>${sec.title}</div><div class="lab">${tot} (${pct(tot)})</div></div>`;
    html += rows.map(([c, name, col]) => {
      const v = r[c] || 0;
      return `<div class="rrow click ${v ? "" : "zero"} ${c === state.reason ? "on" : ""}" data-reason="${c}"><div>${name}</div><div class="bw">
        <div class="b" style="width:${(78 * v) / max}%;background:${col || sec.color}"></div>
        <span class="lab">${v} <small>(${pct(v)})</small></span></div></div>`;
    }).join("");
  });
  $("reasons").innerHTML = html;
}

function renderMatrix(rows, tot) {
  const gs = activeGroups();
  const cell = (v, or) => {
    const a = or > 0 ? Math.min(v / or, 0.6) / 0.6 : 0;
    return `<td style="background:rgba(209,73,91,${(a * 0.55).toFixed(2)})">${v || ""}</td>`;
  };
  const line = (r, cls = "") => `<tr class="${cls}"><td>${r.lobby}</td><td>${r.ss}</td><td>${r.or}</td>
    ${gs.map((g) => cell(groupVal(g, r), r.or)).join("")}<td>${unavail(r)}</td><td>${avail(r)}</td><td>${fmtPct(availPct(r))}</td></tr>`;
  $("matrix").innerHTML = `<thead><tr><th>Lobby</th><th>SS</th><th>OR</th>${gs.map((g) => `<th title="${g.label}">${g.label.split(" (")[0]}</th>`).join("")}
    <th>Not avail.</th><th>Avail.</th><th>Avail. %</th></tr></thead>
    <tbody>${rows.map((r) => line(r)).join("")}${line(tot, "tot")}</tbody>`;
}

const OL_NAMES = { ol_dli_ndls: "DLI/NDLS", ol_ghh: "GHH", ol_dee: "DEE", ol_gzb: "GZB", ol_anvt: "ANVT", ol_rok: "ROK",
  ol_tkd: "TKD", ol_ssb: "SSB", ol_mtc_lko: "MTC/LKO", ol_krjn: "KRJN", ol_jind: "JHI (Jind)", ol_pnp: "PNP", ol_nzm: "NZM", ol_others: "Others" };
function renderOtherLobby(rows, tot) {
  const cols = Object.keys(OL_NAMES).filter((c) => (tot[c] || 0) > 0);
  const from = rows.filter((r) => (r.ol_subtotal || 0) > 0);
  if (!from.length) { $("otherLobby").innerHTML = `<tbody><tr><td>No crew working at other lobbies on this day.</td></tr></tbody>`; return; }
  const line = (r, cls = "") => `<tr class="${cls}"><td>${r.lobby}</td>${cols.map((c) => `<td>${r[c] || ""}</td>`).join("")}<td>${r.ol_subtotal}</td><td>${fmtPct((100 * r.ol_subtotal) / r.or)}</td></tr>`;
  $("otherLobby").innerHTML = `<thead><tr><th>Home lobby</th>${cols.map((c) => `<th>${OL_NAMES[c]}</th>`).join("")}<th>Total</th><th>% of OR</th></tr></thead>
    <tbody>${from.map((r) => line(r)).join("")}${line(tot, "tot")}</tbody>`;
}

function renderChecks() {
  const all = (state.data[state.date] || []).filter((r) => r.crew_type === state.crew);
  const out = [];
  all.forEach((r) => {
    Object.entries(SUBTOTALS).forEach(([st, p]) => {
      if (!(st in r)) return;
      const s = Object.keys(r).filter((k) => k.startsWith(p) && !(k in SUBTOTALS)).reduce((a, k) => a + r[k], 0);
      if (s !== r[st]) out.push(`${r.lobby}: ${st} printed ${r[st]}, items add to ${s}`);
    });
    if (r.lobby === "TOTAL") return;
    const ex = groupVal(GROUPS[0], r) + groupVal(GROUPS[1], r) + groupVal(GROUPS[2], r) + r.misc_subtotal;
    const inc = ex + r.ol_subtotal;
    if (r.rep_total_unavailable != null && r.rep_total_unavailable !== ex && r.rep_total_unavailable !== inc)
      out.push(`${r.lobby}: sheet's total unavailable ${r.rep_total_unavailable} matches neither ${ex} (without other lobby) nor ${inc} (with it)`);
    else if (r.ol_subtotal > 0)
      out.push(`${r.lobby}: sheet's total ${r.rep_total_unavailable} ${r.rep_total_unavailable === inc ? "includes" : "leaves out"} ${r.ol_subtotal} working other lobby`);
  });
  const T = all.find((r) => r.lobby === "TOTAL");
  if (T && T.rep_total_unavailable + T.rep_available !== T.or)
    out.push(`TOTAL row: unavailable ${T.rep_total_unavailable} + available ${T.rep_available} = ${T.rep_total_unavailable + T.rep_available}, but OR is ${T.or}`);
  $("checks").innerHTML = out.length ? out.map((x) => `<li>${x}</li>`).join("") : `<li class="ok">All subtotals on the sheet add up.</li>`;
}

function renderTrend() {
  const series = (lobby) => state.dates.map((d) => {
    const rows = rowsFor(d, state.crew);
    const r = lobby === "Division" ? totalOf(rows) : rows.find((x) => x.lobby === lobby);
    return r && r.or > 0 ? { d, v: availPct(r) } : null;
  }).filter(Boolean);
  const lines = [{ name: "Division", color: "var(--ink)", pts: series("Division") }];
  if (state.trendLobby !== "Division") lines.push({ name: state.trendLobby, color: "var(--coach)", pts: series(state.trendLobby) });
  const W = 520, H = 220, L = 38, R = 10, T = 10, B = 28, n = state.dates.length;
  const x = (i) => (n === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (n - 1));
  const y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
  [0, 25, 50, 75, 100].forEach((g) => s += `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" stroke="#e3e6eb"/><text x="${L - 6}" y="${y(g) + 4}" text-anchor="end">${g}%</text>`);
  const step = Math.ceil(n / 8);
  state.dates.forEach((d, i) => { if (i % step === 0 || i === n - 1) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${d.slice(5)}</text>`; });
  lines.forEach((ln) => {
    const p = ln.pts.map((q) => [x(state.dates.indexOf(q.d)), y(q.v), q]);
    if (p.length > 1) s += `<polyline fill="none" stroke="${ln.color}" stroke-width="2" points="${p.map((a) => a[0] + "," + a[1]).join(" ")}"/>`;
    p.forEach(([cx, cy, q]) => s += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="${ln.color}" data-tip="${ln.name} ${q.d}: ${fmtPct(q.v)}"/>`);
  });
  s += `</svg><div class="legend">${lines.map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`).join("")}</div>`;
  if (n === 1) s += `<p class="sub">Only one day of data so far. The line builds as daily sheets are added.</p>`;
  $("trend").innerHTML = s;
}

// tooltip
const tip = Object.assign(document.createElement("div"), { className: "tip" });
document.body.appendChild(tip);
document.addEventListener("mousemove", (e) => {
  const t = e.target.closest("[data-tip]");
  if (!t) return (tip.style.display = "none");
  tip.textContent = t.dataset.tip; tip.style.display = "block";
  tip.style.left = e.clientX + 12 + "px"; tip.style.top = e.clientY + 12 + "px";
});

initReasonNames();
load().catch((e) => { document.querySelector("main").innerHTML = `<section class="card">Could not load data: ${e.message}. Open this page through a web server (for example GitHub Pages), not as a local file.</section>`; });
