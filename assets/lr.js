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
    st.sec = null; render();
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
