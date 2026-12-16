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
    if (!R || !R.routes || !R.routes.length) { $("lrRoutes").innerHTML = ""; return; }
    const per = R.period ? `${R.period[0]} to ${R.period[1]}` : "";
    const cov = R.routes.reduce((a, r) => a + r.own_bookings, 0);
    const rows = R.routes.map((r) => {
      const bt = (r.beats || []).filter((b) => b.bookings > 0);
      const head = `<tr class="rhead"><td colspan="6"><b>Route ${r.route}</b> ${r.route_name ? "· " + r.route_name.replace(/-?\(\d+\)$/, "") : ""}
        <span class="muted">· ${r.own_bookings} bookings by ${R.lobby} LPGs (${r.own_lpgs} LPGs)${r.all_bookings > r.own_bookings ? ` · ${r.all_bookings - r.own_bookings} by other lobbies' crew, not counted` : ""}</span></td></tr>`;
      return head + bt.map((b) => {
        const pct = r.crew_total ? Math.round((b.can / r.crew_total) * 100) : 0;
        const lab = `Route ${r.route} ${b.beat}`;
        const AB = (st.avail && st.avail.lobbies && st.avail.lobbies[R.lobby] && st.avail.lobbies[R.lobby].beats) || null;
        const a = (AB && AB[lab]) || {};
        const av = (n) => n ? (VIEWER_URL ? ext(vlink({ lobby: R.lobby, sec: lab, grp: "HQ" }), n) : n) : (AB ? "0" : "–");
        return `<tr><td>${b.beat}</td><td>${b.bookings}</td><td class="secs">${b.sections.join(" → ")}${b.dest_on_route ? "" : ' <span class="muted" title="Destination is not the end of a section: checked up to the farthest booked point on this route">*</span>'}</td>
          <td><div class="rbar"><i style="width:${pct}%"></i><span>${b.can} of ${r.crew_total} (${pct}%)</span></div></td><td class="avn">${av(a.hq_now || 0)}</td><td class="avn">${av(a.hq_next || 0)}</td></tr>`;
      }).join("");
    }).join("");
    $("lrRoutes").innerHTML = `
      <h3>Busiest routes of ${R.lobby} and LPGs with LR for them</h3>
      <div class="asof">${asof(R.routes[0].printed, "CMS route LR fetched")}${st.avail ? ` · ${asof(st.avail.printed, "rest report fetched")}` : ""} · busiest routes from bookings ${per}</div>
      <p class="sub">Busiest routes counted from bookings of ${R.lobby}'s own LPGs only (top ${R.routes.length} cover ${cov} of ${R.own_total}).
        Each line is a beat actually booked (from-to). An LPG can work a beat when every section from ${R.lobby} up to the destination is
        Y or Y# (Y* over due, Y$ partial and N do not count). * = destination is not a section end, checked up to the farthest booked point.
        Available = ${R.lobby}'s own LPGs on the rest list at ${R.lobby} with this LR, rest over now or within the next ${(st.avail && st.avail.window_h) || 4} h.${VIEWER_URL ? " Click a number for the names." : ""}</p>
      <div class="tablewrap"><table class="rtab"><thead><tr><th>Beat</th><th>Bookings</th><th>Sections needed</th><th>LPGs with LR for it</th><th>Available now</th><th>Next ${(st.avail && st.avail.window_h) || 4} h</th></tr></thead>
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
    if (!L) { $("lrAvail").innerHTML = ""; return; }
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
        "next ${A.window_h} h" = coming out of rest by ${A.until.split(" ")[1]}. HQ = ${st.data.lobby} crew; OS = outstation crew of other lobbies resting here,
        checked against their own lobby's LR. Counted under every section where the LR is Y or Y#.</p>
      <div class="dstats">
        <div class="dstat av"><div class="l">HQ crew (${st.data.lobby})</div><div class="v">${v(c, "hq_now") + v(c, "hq_next")}</div><div class="p">${v(c, "hq_now")} now · ${v(c, "hq_next")} in next ${A.window_h} h</div></div>
        <div class="dstat"><div class="l">OS crew (other lobbies)</div><div class="v">${v(c, "os_now") + v(c, "os_next")}</div><div class="p">${v(c, "os_now")} now · ${v(c, "os_next")} in next ${A.window_h} h${from ? " · " + from : ""}</div></div>
        <div class="dstat"><div class="l">Data checks</div><div class="v">${(L.lr_unknown || 0) + (L.stale || 0)}</div><div class="p">${L.lr_unknown || 0} without LR data · ${L.stale || 0} with rest ended over 24 h ago (left out)</div></div>
      </div>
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
