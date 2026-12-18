/* SQL practice: runs SQLite in the browser (sql.js, pure-JS build) and grades by comparing result sets. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const LS_KEY = "sqlprac.v1";
  let state = { solved: {}, drafts: {}, revealed: {} };
  try { Object.assign(state, JSON.parse(localStorage.getItem(LS_KEY) || "{}")); } catch (e) { /* storage may be blocked */ }
  const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } };

  let db = null;
  let current = PROBLEMS[0];
  let activeTable = "events";
  const TABLES = ["users", "events", "labels", "predictions", "ab_assignments", "features", "employees"];

  /* ---------- database ---------- */
  function openDb(SQL) {
    db = new SQL.Database();
    db.run(buildSeedSQL());
  }

  function runSql(sql) {
    const t0 = performance.now();
    const res = db.exec(sql);
    const ms = performance.now() - t0;
    const last = res.length ? res[res.length - 1] : null;
    return { columns: last ? last.columns : [], rows: last ? last.values : [], ms, empty: !last };
  }

  /* ---------- grading ---------- */
  const norm = (v) => (v === null ? "∅" : typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v).trim());
  const key = (row) => row.map(norm).join("␟");

  function compare(got, want, ordered) {
    if (got.columns.length !== want.columns.length) {
      return { ok: false, reason: `Expected ${want.columns.length} column${want.columns.length === 1 ? "" : "s"}, your query returns ${got.columns.length}.`, missing: [], extra: [] };
    }
    const wantKeys = want.rows.map(key), gotKeys = got.rows.map(key);
    const bag = (arr) => arr.reduce((m, k) => (m.set(k, (m.get(k) || 0) + 1), m), new Map());
    const wb = bag(wantKeys), gb = bag(gotKeys);
    const missing = new Set(), extra = new Set();
    wb.forEach((n, k) => { if ((gb.get(k) || 0) < n) missing.add(k); });
    gb.forEach((n, k) => { if ((wb.get(k) || 0) < n) extra.add(k); });
    if (missing.size || extra.size || got.rows.length !== want.rows.length) {
      let reason = `${got.rows.length} row${got.rows.length === 1 ? "" : "s"} returned, ${want.rows.length} expected.`;
      if (got.rows.length === want.rows.length) reason = "Same number of rows, but some values differ.";
      return { ok: false, reason, missing, extra };
    }
    if (ordered && wantKeys.some((k, i) => k !== gotKeys[i])) {
      return { ok: false, reason: "Right rows, wrong order. This question asks for a specific ORDER BY.", missing, extra, order: true };
    }
    return { ok: true, missing, extra };
  }

  /* ---------- rendering helpers ---------- */
  function gridHTML(res, opts = {}) {
    const { mark = null, markClass = "", limit = 100 } = opts;
    if (res.empty) return `<p class="muted">The query ran but returned no result set (it didn't SELECT anything).</p>`;
    const head = res.columns.map((c) => `<th>${esc(c)}</th>`).join("");
    const body = res.rows.slice(0, limit).map((r) => {
      const cls = mark && mark.has(key(r)) ? ` class="${markClass}"` : "";
      return `<tr${cls}>` + r.map((v) => (v === null ? `<td class="null">∅</td>` : typeof v === "number" ? `<td class="num">${esc(v)}</td>` : `<td>${esc(v)}</td>`)).join("") + "</tr>";
    }).join("");
    const more = res.rows.length > limit ? `<p class="muted small">Showing ${limit} of ${res.rows.length} rows.</p>` : "";
    return `<div class="gridwrap"><table class="grid"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${more}`;
  }

  /* ---------- nav ---------- */
  function renderNav() {
    const tiers = [...new Set(PROBLEMS.map((p) => p.tier))];
    $("#nav").innerHTML = tiers.map((t) => {
      const items = PROBLEMS.filter((p) => p.tier === t);
      const done = items.filter((p) => state.solved[p.id]).length;
      return `<section><h2>${esc(t)} <span class="count">${done}/${items.length}</span></h2><ol>` +
        items.map((p) => {
          const s = state.solved[p.id];
          return `<li><a href="#${p.id}" class="${p.id === current.id ? "on" : ""}" data-id="${p.id}"><span class="mark ${s || ""}" aria-label="${s === "clean" ? "solved" : s === "assisted" ? "solved with the solution revealed" : "not solved"}"></span>${esc(p.title)}</a></li>`;
        }).join("") + "</ol></section>";
    }).join("");
    const total = PROBLEMS.length;
    const n = Object.keys(state.solved).length;
    const clean = Object.values(state.solved).filter((v) => v === "clean").length;
    $("#progress").innerHTML = `<strong>${n}</strong> of ${total} solved` + (n ? `<span class="muted"> (${clean} without peeking)</span>` : "");
    $("#bar span").style.width = (n / total) * 100 + "%";
  }

  /* ---------- schema panel ---------- */
  function renderSchema() {
    $("#tabs").innerHTML = TABLES.map((t) => `<button role="tab" aria-selected="${t === activeTable}" class="${t === activeTable ? "on" : ""} ${current.tables.includes(t) ? "used" : ""}" data-t="${t}">${t}</button>`).join("");
    const cols = db.exec(`PRAGMA table_info(${activeTable})`)[0].values;
    const cnt = db.exec(`SELECT COUNT(*) FROM ${activeTable}`)[0].values[0][0];
    const sample = runSql(`SELECT * FROM ${activeTable} LIMIT 5`);
    $("#schema-body").innerHTML =
      `<p class="note">${esc(TABLE_NOTES[activeTable])}</p>` +
      `<ul class="cols">${cols.map((c) => `<li><span>${esc(c[1])}</span><em>${esc(c[2] || "")}${c[5] ? " · key" : ""}</em></li>`).join("")}</ul>` +
      `<p class="muted small">${cnt} rows. First five:</p>` + gridHTML(sample);
  }

  /* ---------- problem view ---------- */
  function selectProblem(id, push = true) {
    const p = PROBLEMS.find((x) => x.id === id) || PROBLEMS[0];
    current = p;
    if (push && location.hash !== "#" + p.id) history.replaceState(null, "", "#" + p.id);
    $("#p-title").textContent = p.title;
    $("#p-src").textContent = p.src;
    $("#p-tier").textContent = p.tier;
    $("#p-prompt").innerHTML = p.prompt;
    $("#p-tables").innerHTML = p.tables.map((t) => `<button data-t="${t}">${t}</button>`).join("");
    $("#hint").hidden = true; $("#hint").innerHTML = "";
    $("#solution").hidden = true; $("#solution").innerHTML = "";
    $("#verdict").hidden = true; $("#verdict").innerHTML = "";
    $("#output").innerHTML = `<p class="muted">Run a query to see rows here. Ctrl+Enter runs it.</p>`;
    $("#concept").hidden = true;
    $("#editor").value = state.drafts[p.id] ?? "-- Write your query here\n";
    if (state.solved[p.id] || state.revealed[p.id]) showConcept();
    if (p.tables.length && !p.tables.includes(activeTable)) activeTable = p.tables[0];
    renderNav(); renderSchema();
    $("#main").scrollTo ? $("#main").scrollTo(0, 0) : null;
  }

  function showConcept() {
    $("#concept").hidden = false;
    $("#concept-body").textContent = current.concept;
  }

  function setVerdict(kind, html) {
    const v = $("#verdict");
    v.hidden = false;
    v.className = "verdict " + kind;
    v.innerHTML = html;
  }

  /* ---------- actions ---------- */
  function onRun() {
    const sql = $("#editor").value;
    state.drafts[current.id] = sql; save();
    try {
      const res = runSql(sql);
      $("#verdict").hidden = true;
      $("#output").innerHTML = `<p class="muted small">${res.empty ? "No result set" : res.rows.length + " row" + (res.rows.length === 1 ? "" : "s")} in ${res.ms.toFixed(0)} ms</p>` + gridHTML(res);
      return res;
    } catch (e) {
      setVerdict("err", `<strong>SQL error.</strong> ${esc(e.message)}`);
      return null;
    }
  }

  function onCheck() {
    const sql = $("#editor").value;
    state.drafts[current.id] = sql; save();
    let got;
    try { got = runSql(sql); } catch (e) { setVerdict("err", `<strong>SQL error.</strong> ${esc(e.message)}`); return; }
    if (got.empty) { setVerdict("bad", `<strong>No result set.</strong> Your query needs to end with a SELECT.`); return; }
    const want = runSql(current.solution);
    const r = compare(got, want, current.ordered);
    $("#output").innerHTML = `<p class="muted small">${got.rows.length} row${got.rows.length === 1 ? "" : "s"} in ${got.ms.toFixed(0)} ms</p>` + gridHTML(got);
    if (r.ok) {
      const how = state.revealed[current.id] ? "assisted" : "clean";
      if (state.solved[current.id] !== "clean") state.solved[current.id] = how;
      save();
      setVerdict("ok", `<strong>Matches the expected result.</strong> ${got.rows.length} row${got.rows.length === 1 ? "" : "s"}${current.ordered ? ", order correct" : ""}.`);
      showConcept(); renderNav();
    } else {
      const wantCols = want.columns.map(esc).join(", ");
      setVerdict("bad",
        `<strong>Not yet.</strong> ${esc(r.reason)}` +
        `<div class="diff"><div><h3>Yours</h3>${gridHTML(got, { mark: r.extra, markClass: "extra", limit: 12 })}</div>` +
        `<div><h3>Expected <span class="muted small">(${esc(wantCols)})</span></h3>${gridHTML(want, { mark: r.missing, markClass: "missing", limit: 12 })}</div></div>` +
        `<p class="muted small legend"><span class="sw extra"></span>row you returned that isn't expected <span class="sw missing"></span>expected row you're missing. Values compare at 2 decimals; column names don't matter.</p>`);
    }
  }

  function onHint() {
    const h = $("#hint");
    h.hidden = !h.hidden;
    h.innerHTML = h.hidden ? "" : `<strong>Hint.</strong> ${esc(current.hint)}`;
  }

  function onSolution() {
    const s = $("#solution");
    if (!s.hidden) { s.hidden = true; return; }
    state.revealed[current.id] = true; save();
    s.hidden = false;
    s.innerHTML = `<div class="soltop"><strong>One valid solution</strong><button id="copy-sol" class="ghost">Copy into editor</button></div><pre>${esc(current.solution)}</pre>`;
    $("#copy-sol").onclick = () => { $("#editor").value = current.solution; state.drafts[current.id] = current.solution; save(); };
    showConcept();
  }

  function onReset() {
    state.drafts[current.id] = "-- Write your query here\n";
    $("#editor").value = state.drafts[current.id];
    $("#verdict").hidden = true;
    save();
  }

  /* ---------- wire up ---------- */
  function wire() {
    $("#run").onclick = onRun;
    $("#check").onclick = onCheck;
    $("#hintbtn").onclick = onHint;
    $("#solbtn").onclick = onSolution;
    $("#clear").onclick = onReset;
    $("#editor").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); e.shiftKey ? onCheck() : onRun(); }
      if (e.key === "Tab") {
        e.preventDefault();
        const t = e.target, s = t.selectionStart;
        t.value = t.value.slice(0, s) + "  " + t.value.slice(t.selectionEnd);
        t.selectionStart = t.selectionEnd = s + 2;
      }
    });
    $("#editor").addEventListener("input", () => { state.drafts[current.id] = $("#editor").value; save(); });
    $("#nav").addEventListener("click", (e) => {
      const a = e.target.closest("a[data-id]");
      if (a) { e.preventDefault(); selectProblem(a.dataset.id); }
    });
    const pickTable = (e) => { const b = e.target.closest("button[data-t]"); if (b) { activeTable = b.dataset.t; renderSchema(); } };
    $("#tabs").addEventListener("click", pickTable);
    $("#p-tables").addEventListener("click", pickTable);
    $("#resetdb").onclick = () => { openDb(SQLMOD); renderSchema(); $("#output").innerHTML = `<p class="muted">Database restored to its starting data.</p>`; };
    $("#resetall").onclick = () => {
      if (!$("#resetall").dataset.armed) { $("#resetall").dataset.armed = "1"; $("#resetall").textContent = "Click again to erase progress"; setTimeout(() => { delete $("#resetall").dataset.armed; $("#resetall").textContent = "Reset progress"; }, 3000); return; }
      state = { solved: {}, drafts: {}, revealed: {} }; save(); delete $("#resetall").dataset.armed; $("#resetall").textContent = "Reset progress"; selectProblem(current.id, false);
    };
    window.addEventListener("hashchange", () => selectProblem(location.hash.slice(1), false));
  }

  let SQLMOD = null;
  function start() {
    $("#loading").textContent = "Loading the SQL engine…";
    initSqlJs().then((SQL) => {
      SQLMOD = SQL;
      openDb(SQL);
      wire();
      $("#loading").hidden = true;
      $("#app").hidden = false;
      selectProblem(location.hash.slice(1) || PROBLEMS[0].id, false);
    }).catch((e) => { $("#loading").textContent = "The SQL engine failed to load: " + e.message; });
  }
  if (typeof initSqlJs === "undefined") { $("#loading").textContent = "The SQL engine script did not load. Check your connection and reload."; } else { start(); }
})();
