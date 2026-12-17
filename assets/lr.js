// Route knowledge (LR) by section. Reads data/lr/index.json and data/lr/<LOBBY>_<date>.json (counts only, no names).
(() => {
  const CODES = [
    { k: "Y", label: "Not due", color: "#7fd37f" },
    { k: "Y#", label: "Due within 15 days", color: "#ffeb3b" },
    { k: "Y$", label: "Partial section", color: "#ffa726" },
    { k: "Y*", label: "Over due", color: "#f8a5c2" },
    { k: "N", label: "No LR", color: "#eceff3" },
  ];
  const STATUS = { REST: "Rest", SIGNON: "Signed on", SGNOFF: "Signed off", BOOKED: "Booked", CALLED: "Called",
    LEAVE: "Leave", ABSEN: "Absent", NONRUN: "Non-run" };
  const can = (c) => (c.Y || 0) + (c["Y#"] || 0);
  const tot = (c) => Object.values(c).reduce((s, v) => s + v, 0);
  const $ = (id) => document.getElementById(id);
  const st = { files: [], cur: null, data: null, sec: null, lobby: null };
  // Sheet lobby code (dashboard tiles) -> CMS lobby code
  const SHEET_TO_CMS = { JHI: "JIND" };
  // Private name list: the VIEWER Apps Script web app (cms-automation/apps_script/viewer.gs), "Only myself" access,
  // so names open only after Google sign-in with the owner's account. Nothing with names is stored in this repo.
  // Paste its /exec URL here; leave "" to hide the name links.
  const VIEWER_URL = "https://script.google.com/macros/s/AKfycbwHobMZdoHxgdhuHLIWW6RWcUg34qoClTKvAsGl4W10KVoEqm2gKCFxESVvnY-Q96bO/exec";
  const vlink = (q) => VIEWER_URL + (Object.values(q).some(Boolean) ? "?" : "") + Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const ext = (href, text, cls = "") => `<a class="${cls}" href="${href}" target="_blank" rel="noopener">${text}</a>`;
  let ready = false, pending = null;

  async function init() {
    try {
      st.files = (await (await fetch("data/lr/index.json", { cache: "no-store" })).json()).files || [];
    } catch { st.files = []; }
    st.files.sort((a, b) => (a.date < b.date ? 1 : -1));
    $("lrPick").onchange = (e) => load(+e.target.value);
    $("lrLegend").innerHTML = CODES.map((c) => `<span><i style="background:${c.color};border:1px solid #c9ced6"></i>${c.label} (${c.k})</span>`).join("");
    $("lrBars").onclick = (e) => { const r = e.target.closest("[data-sec]"); if (!r) return; st.sec = st.sec === r.dataset.sec ? null : r.dataset.sec; render(); };
    $("lrDetail").onclick = (e) => { if (e.target.closest(".close")) { st.sec = null; render(); } };
    ready = true;
    if (pending) window.lrSync(pending);
  }

  // Called by app.js on every render: show LR only for the selected lobby tile (LPG only).
  window.lrSync = (appState) => {
    if (!ready) { pending = appState; return; }
    const code = String(appState.sel || "").split(" ")[0].toUpperCase();
    const cms = SHEET_TO_CMS[code] || code;
    const idx = st.files.map((f, i) => [f, i]).filter(([f]) => f.lobby === cms);
    const show = appState.crew === "LPG" && appState.sel !== "Division" && idx.length > 0;
    $("lrCard").style.display = show ? "" : "none";
    if (!show || st.lobby === cms) return;
    st.lobby = cms;
    $("lrPick").innerHTML = idx.map(([f, i]) => `<option value="${i}">${f.date}</option>`).join("");
    load(idx[0][1]);
  };

  async function load(i) {
    st.cur = st.files[i];
    st.data = await (await fetch(`data/lr/${st.cur.file}`, { cache: "no-store" })).json();
    if (st.avail === undefined) {
      try { st.avail = await (await fetch("data/avail/latest.json", { cache: "no-store" })).json(); } catch { st.avail = null; }
    }
    st.routes = st.routes || {};
    const lob = st.data.lobby;
    if (!(lob in st.routes)) {
      try { const r = await fetch(`data/lr_routes/${lob}.json`, { cache: "no-store" }); st.routes[lob] = r.ok ? await r.json() : null; } catch { st.routes[lob] = null; }
    }
    st.sec = null; render();
  }

  function renderRoutes() {
    const R = st.routes && st.routes[st.data.lobby];
    const has = !!(R && R.routes && R.routes.length);
    $("lrSecWrap").open = !has;
    if (!has) { $("lrRoutes").innerHTML = ""; return; }
    const A = st.avail, W = (A && A.window_h) || 4;
    const AB = (A && A.lobbies && A.lobbies[R.lobby] && A.lobbies[R.lobby].beats) || null;
    const per = R.period ? `${R.period[0]} to ${R.period[1]}` : "";
    const cov = R.routes.reduce((x, r) => x + r.own_bookings, 0);
    const rows = R.routes.map((r) => {
      const name = (r.route_name || "").replace(/-*\s*\(\d+\)\s*$/, "") || `Route ${r.route}`;
      const n = r.crew_total || 0, c = r.codes || {}, lab = `Route ${r.route}`;
      const canN = r.can_stretch != null ? r.can_stretch : r.can_route;
      const segs = CODES.filter((x) => c[x.k]).map((x) => {
        const w = (100 * c[x.k]) / n, txt = w >= 9 ? `${x.k} ${c[x.k]}` : w >= 2.5 ? `${c[x.k]}` : "";
        return `<span style="width:${w}%;background:${x.color}" data-tip="${name}: ${x.label} (${x.k}) ${c[x.k]} of ${n}">${txt}</span>`;
      }).join("");
      const a = (AB && AB[lab]) || {};
      const av = (k) => { const v = a[k] || 0; return v && VIEWER_URL ? ext(vlink({ lobby: R.lobby, sec: lab, grp: "HQ" }), v) : (AB ? v : "–"); };
      const stretch = (r.stretch || []).map((x) => x.split("-")[0]).concat((r.stretch || []).slice(-1).map((x) => x.split("-").slice(-1)[0])).join(" → ");
      return `<tr><td><b>${name}</b><div class="muted">Route ${r.route} · ${R.lobby} crew work ${stretch}</div></td>
        <td>${r.own_bookings}<div class="muted">${r.own_lpgs} LPGs</div></td>
        <td style="min-width:260px"><div class="bar lrbar">${segs}</div></td><td><b>${canN}</b> <span class="muted">of ${n}</span></td>
        <td class="avn">${av("hq_now")}</td><td class="avn">${av("hq_next")}</td></tr>`;
    }).join("");
    $("lrRoutes").innerHTML = `
      <h3>Busiest routes of ${R.lobby}</h3>
      <div class="asof">${asof(R.routes[0].printed, "CMS route LR fetched")}${A ? ` · ${asof(A.printed, "rest report fetched")}` : ""} · busiest routes from bookings ${per}</div>
      <p class="sub">Top ${R.routes.length} routes by bookings of ${R.lobby}'s own LPGs (${cov} of ${R.own_total}; other lobbies' crew not counted).
        Each LPG gets one code per route: the worst of his codes on the sections ${R.lobby} crew work on that route (up to the farthest point they were booked to).
        Can work = Y or Y#. Available = ${R.lobby} LPGs on the rest list at ${R.lobby} who can work the route, rest over now or within ${W} h.${VIEWER_URL ? " Click a number for the names." : ""}</p>
      <div class="tablewrap"><table class="rtab"><thead><tr><th>Route</th><th>Bookings</th><th>LR of ${R.lobby} LPGs</th><th>Can work</th><th>Available now</th><th>Next ${W} h</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }


  // "15-12-2026 17:17" -> Date / "5:17 PM, 15 Dec"
  const parseT = (t) => { const m = /(\d+)-(\d+)-(\d+)\s+(\d+):(\d+)/.exec(t || ""); return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]) : null; };
  const fmtT = (t) => { const d = parseT(t); return d ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }) + ", " + d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : t; };
  function asof(t, what) {
    const d = parseT(t); if (!d) return `${what} ${t}`;
    const min = Math.round((Date.now() - d) / 60000);
    const ago = min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ${min % 60} min ago` : `${Math.floor(min / 1440)} days ago`;
    return `<b>${what} at ${fmtT(t)}</b> <span class="${min > 120 ? "old" : ""}">(${ago})</span>`;
  }

  function renderAvail() {
    const A = st.avail, L = A && A.lobbies && A.lobbies[st.data.lobby];
    if (!L) { $("lrAvail").innerHTML = ""; $("lrSecAvail").innerHTML = ""; return; }
    const c = L.crew || {}, v = (o, k) => (o && o[k]) || 0;
    const tot = (o) => v(o, "hq_now") + v(o, "hq_next") + v(o, "os_now") + v(o, "os_next");
    const order = Object.keys(st.data.sections).sort((a, b) => can(st.data.sections[b]) - can(st.data.sections[a]));
    const from = Object.entries(L.os_from || {}).map(([k, n]) => `${k} ${n}`).join(", ");
    const lob = st.data.lobby, V = !!VIEWER_URL;
    const cell = (o, k, s, grp) => { const n = v(o, k); return n && V ? ext(vlink({ lobby: lob, sec: s, grp }), n) : (n || ""); };
    const names = V ? `<div class="namebar">Names (private, Google sign-in):
        ${ext(vlink({ lobby: lob }), `${lob} available LPGs`, "nbtn")}
        ${ext(vlink({ lobby: lob, format: "csv" }), `Download ${lob} list`, "nbtn ghost")}
        ${ext(vlink({}), "All available LPGs (names)", "nbtn")}
        ${ext(vlink({ format: "csv" }), "Download all", "nbtn ghost")}</div>` : "";
    $("lrAvail").innerHTML = `
      <h3>Available LPGs at ${st.data.lobby}: now and next ${A.window_h} h</h3>
      <div class="asof">${asof(A.printed, "CMS rest report fetched")} · counts up to ${fmtT(A.until)} · LR report of ${fmtT(st.data.printed)}</div>${names}
      <p class="sub">"Now" = rest already over and still on the rest list;
        "next ${A.window_h} h" = coming out of rest by ${A.until.split(" ")[1]}. HQ = ${st.data.lobby} crew; OS = outstation crew of other lobbies resting here.</p>
      <div class="dstats">
        <div class="dstat av"><div class="l">HQ crew (${st.data.lobby})</div><div class="v">${v(c, "hq_now") + v(c, "hq_next")}</div><div class="p">${v(c, "hq_now")} now · ${v(c, "hq_next")} in next ${A.window_h} h</div></div>
        <div class="dstat"><div class="l">OS crew (other lobbies)</div><div class="v">${v(c, "os_now") + v(c, "os_next")}</div><div class="p">${v(c, "os_now")} now · ${v(c, "os_next")} in next ${A.window_h} h${from ? " · " + from : ""}</div></div>
        <div class="dstat"><div class="l">Data checks</div><div class="v">${(L.lr_unknown || 0) + (L.stale || 0)}</div><div class="p">${L.lr_unknown || 0} without LR data · ${L.stale || 0} with rest ended over 24 h ago (left out)</div></div>
      </div>
`;
    $("lrSecAvail").innerHTML = `<h3>Available LPGs per section</h3>
      <div class="tablewrap"><table><thead><tr><th>Section</th><th>HQ now</th><th>HQ next ${A.window_h} h</th><th>OS now</th><th>OS next ${A.window_h} h</th><th>Total</th></tr></thead><tbody>
      ${order.map((s) => { const o = L.sections[s] || {}; return `<tr><td>${V && tot(o) ? ext(vlink({ lobby: lob, sec: s }), s) : s}</td><td>${cell(o, "hq_now", s, "HQ")}</td><td>${cell(o, "hq_next", s, "HQ")}</td><td>${cell(o, "os_now", s, "OS")}</td><td>${cell(o, "os_next", s, "OS")}</td><td><b>${tot(o) && V ? ext(vlink({ lobby: lob, sec: s }), tot(o)) : tot(o)}</b></td></tr>`; }).join("")}
      </tbody></table></div>`;
  }

  function render() {
    const d = st.data, n = d.crew_total;
    $("lrInfo").textContent = `${d.lobby} lobby · ${n} LPGs · CMS LR report printed ${d.printed}` +
      (Object.keys(d.problems || {}).length ? ` · data checks: ${Object.entries(d.problems).map(([k, v]) => `${k} (${v})`).join(", ")}` : " · data checks passed");
    const secs = Object.entries(d.sections).sort((a, b) => can(b[1]) - can(a[1]));
    $("lrBars").innerHTML = secs.map(([s, c]) => {
      const segs = CODES.filter((x) => c[x.k]).map((x) =>
        {
        const w = (100 * c[x.k]) / n;
        const txt = w >= 9 ? `${x.k} ${c[x.k]}` : w >= 2.5 ? `${c[x.k]}` : "";
        return `<span style="width:${w}%;background:${x.color}" data-tip="${s}: ${x.label} (${x.k}) ${c[x.k]} of ${n}">${txt}</span>`;
      }).join("");
      return `<div class="lrrow ${st.sec === s ? "on" : ""}" data-sec="${s}"><div class="n">${s}</div>
        <div class="bar lrbar">${segs}</div>
        <div class="p"><b>${can(c)}</b> <small>can work</small></div></div>`;
    }).join("");
    renderDetail();
    renderAvail();
    renderRoutes();
  }

  function renderDetail() {
    const d = st.data, s = st.sec;
    if (!s) { $("lrDetail").innerHTML = ""; return; }
    const c = d.sections[s], bys = d.sections_by_status[s] || {};
    const rows = Object.entries(bys).sort((a, b) => can(b[1]) - can(a[1]) || tot(b[1]) - tot(a[1]));
    const cell = (v) => `<td>${v || ""}</td>`;
    const sum = (k) => rows.reduce((t, [, x]) => t + (x[k] || 0), 0);
    $("lrDetail").innerHTML = `<div class="rdet"><button class="close">Close</button>
      <h3>${s} · ${d.lobby} · ${d.printed}</h3>
      <div class="dstats">
        <div class="dstat av"><div class="l">Can work this section (Y + Y#)</div><div class="v">${can(c)}</div><div class="p">of ${d.crew_total} LPGs · ${c["Y#"] || 0} due within 15 days</div></div>
        <div class="dstat"><div class="l">Partial section (Y$)</div><div class="v">${c["Y$"] || 0}</div><div class="p">LR for part of the section only</div></div>
        <div class="dstat un"><div class="l">Over due or no LR</div><div class="v">${(c["Y*"] || 0) + (c.N || 0)}</div><div class="p">${c["Y*"] || 0} over due · ${c.N || 0} no LR</div></div>
      </div>
      <h3>By crew status at print time</h3>
      <p class="sub">Status as shown on the LR report. Who is actually available will come from the availability report later.</p>
      <div class="tablewrap"><table><thead><tr><th>Crew status</th><th>Can work</th>${CODES.map((x) => `<th><i class="sw" style="background:${x.color}"></i>${x.k}<br><small>${x.label}</small></th>`).join("")}<th>Total</th></tr></thead><tbody>
      ${rows.map(([k, x]) => `<tr><td>${STATUS[k] || k}</td><td><b>${can(x)}</b></td>${CODES.map((y) => cell(x[y.k])).join("")}<td>${tot(x)}</td></tr>`).join("")}
      <tr class="tot"><td>Total</td><td>${can(c)}</td>${CODES.map((y) => `<td>${sum(y.k) || ""}</td>`).join("")}<td>${tot(c)}</td></tr>
      </tbody></table></div></div>`;
  }

  init();
})();
