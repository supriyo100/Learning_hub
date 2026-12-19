/* Routing, rendering, search, progress, theme, copy. */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("ecr." + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("ecr." + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const ORDER = ["overview", "fundamentals", "architecture", "build", "push", "pull", "versioning", "lifecycle", "security", "public", "lambda", "ecs", "eks", "cicd", "boto3", "production", "interview", "labs"];
  const GROUPS = { overview: "Start here", build: "Build and ship", versioning: "Operate", lambda: "Integrate", production: "Master" };
  const modules = ORDER.map((id) => MODULES.find((m) => m.id === id)).filter(Boolean);
  const done = new Set(store.get("done", []));
  const FACETS = [["what", "What"], ["why", "Why"], ["how", "How"], ["when", "When"], ["where", "Where"], ["trade", "Trade-offs"], ["prod", "Production example"], ["iq", "Interview questions"]];
  const qa = (list) => list.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("");

  /* small Markdown subset used by labs/*.md */
  function markdown(md) {
    const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
    return md.split(/(```[a-z]*\n[\s\S]*?```)/).map((part) => {
      const code = part.match(/^```([a-z]*)\n([\s\S]*?)```$/);
      if (code) return C(code[1] || "text", code[2]);
      return part.split(/\n\n+/).filter((b) => b.trim()).map((b) => {
        b = b.trim();
        if (b.startsWith("# ")) return "";
        if (b.startsWith("## ")) return `<h4>${inline(b.slice(3))}</h4>`;
        if (b.startsWith("> ") || b.startsWith("⚠")) return `<div class="warn">${inline(b.replace(/^> /, ""))}</div>`;
        if (b.startsWith("- ")) return `<ul>${b.split("\n").map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
        return `<p>${inline(b)}</p>`;
      }).join("");
    }).join("");
  }

  function labs() {
    const ticked = new Set(store.get("labs", []));
    return LABS.map((md, i) => `<details><summary>${esc(md.split("\n")[0].slice(2))}</summary>
      <label><input type="checkbox" data-lab="${i}" ${ticked.has(i) ? "checked" : ""}> I finished this lab</label>${markdown(md)}</details>`).join("");
  }

  const excalidraw = (elements) => {
    const xs = elements.flatMap((e) => [e.x, e.x + (e.points ? e.points[1][0] : e.width)]);
    const ys = elements.flatMap((e) => [e.y, e.y + (e.points ? e.points[1][1] : e.height)]);
    const [x, y] = [Math.min(...xs) - 10, Math.min(...ys) - 10];
    const body = elements.map((e) => {
      if (e.type === "rectangle") return `<rect x="${e.x}" y="${e.y}" width="${e.width}" height="${e.height}" rx="6" fill="${e.backgroundColor}" stroke="${e.strokeColor}" stroke-width="2"/>`;
      if (e.type === "arrow") return `<line x1="${e.x}" y1="${e.y}" x2="${e.x + e.points[1][0]}" y2="${e.y + e.points[1][1]}" stroke="#1e1e1e" stroke-width="2" marker-end="url(#head)"/>`;
      return e.text.split("\n").map((line, i) => `<text x="${e.x + e.width / 2}" y="${e.y + 15 + i * 20}" text-anchor="middle" font-size="${e.fontSize - 2}" font-family="sans-serif">${esc(line)}</text>`).join("");
    }).join("");
    return `<svg viewBox="${x} ${y} ${Math.max(...xs) - x + 10} ${Math.max(...ys) - y + 10}" role="img"><defs><marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>${body}</svg>`;
  };

  const diagram = (name) => {
    const hand = name.startsWith("x:");
    const file = name.replace("x:", "");
    const inner = hand ? excalidraw(DIAGRAMS[name]) : `<pre class="mermaid">${esc(DIAGRAMS[name])}</pre>`;
    return `<figure class="diagram">${inner}<figcaption>${file.replace(/_/g, " ")} (source: diagrams/${hand ? "excalidraw" : "mermaid"}/${file}.${hand ? "excalidraw" : "mmd"})</figcaption></figure>`;
  };

  const figures = (id) => {
    const list = FIGURES.filter((f) => f.module === id);
    if (!list.length) return "";
    return `<h2>Reference pictures</h2><div class="figs">${list.map((f) => `<figure><button type="button" data-zoom="src/figures/${f.slug}.jpg"><img loading="lazy" src="src/figures/${f.slug}.jpg" alt="${esc(f.caption)}"></button><figcaption>${esc(f.caption)}<small>Source: ${esc(f.credit)}</small></figcaption></figure>`).join("")}</div>`;
  };

  function render() {
    const id = location.hash.slice(2) || "overview";
    if (id.startsWith("search/")) return search(decodeURIComponent(id.slice(7)));
    const at = Math.max(0, modules.findIndex((m) => m.id === id));
    const m = modules[at], next = modules[at + 1];
    const main = $("#main");
    main.innerHTML = `<p class="level">${m.level}</p><h1>${m.title}</h1><p class="lead">${m.lead}</p>
      ${m.body}${(m.diagrams || []).map(diagram).join("")}
      <h2>In short</h2><div class="tabs" role="tablist">${FACETS.map(([k, label], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${i === 0}">${label}</button>`).join("")}</div>
      <div class="tabpanel" role="tabpanel">${m.facts.what}</div>
      ${figures(m.id)}
      <p class="row"><button type="button" class="primary" data-done>${done.has(m.id) ? "Completed ✓" : "Mark complete"}</button>${next ? `<a href="#/${next.id}">Next: ${next.title}</a>` : ""}</p>`;
    main.onclick = (e) => {
      const t = e.target.closest("[data-tab],[data-done],[data-zoom]");
      if (!t) return;
      if (t.dataset.tab) {
        main.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b === t)));
        $(".tabpanel", main).innerHTML = t.dataset.tab === "iq" ? qa(m.iq) : m.facts[t.dataset.tab];
      } else if (t.dataset.zoom) {
        const alt = t.querySelector("img").alt;
        $("#zoom img").src = t.dataset.zoom;
        $("#zoom img").alt = alt;
        $("#zoom p").textContent = alt;
        $("#zoom").showModal();
      } else {
        done.has(m.id) ? done.delete(m.id) : done.add(m.id);
        store.set("done", [...done]);
        t.textContent = done.has(m.id) ? "Completed ✓" : "Mark complete";
        nav(m.id);
      }
    };
    const labHost = $("[data-labs]", main);
    if (labHost) {
      labHost.innerHTML = labs();
      labHost.onchange = (e) => {
        const ticked = new Set(store.get("labs", []));
        e.target.checked ? ticked.add(+e.target.dataset.lab) : ticked.delete(+e.target.dataset.lab);
        store.set("labs", [...ticked]);
      };
    }
    main.querySelectorAll("[data-sim]").forEach((el) => SIMS[el.dataset.sim](el));
    mermaidRun();
    nav(m.id);
    closeMenu();
    window.scrollTo(0, 0);
  }

  function mermaidRun() {
    if (!window.mermaid) return; // offline: the diagram source stays readable
    mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict" });
    mermaid.run({ querySelector: "#main pre.mermaid" }).catch((e) => console.error("mermaid", e));
  }

  function nav(current) {
    $("#nav").innerHTML = modules.map((m) => `${GROUPS[m.id] ? `<h4>${GROUPS[m.id]}</h4>` : ""}<a href="#/${m.id}" class="${done.has(m.id) ? "done" : ""}" ${m.id === current ? 'aria-current="page"' : ""}>${m.title}</a>`).join("");
    $("#bar").value = done.size;
    $("#count").textContent = `${done.size} of ${modules.length} modules complete`;
  }

  const text = (html) => { const d = document.createElement("template"); d.innerHTML = html.replace(/></g, "> <"); return d.content.textContent.replace(/\s+/g, " "); };
  let index;
  function search(query) {
    index ??= modules.map((m) => ({
      m,
      text: text([m.title, m.lead, m.body, ...Object.values(m.facts), qa(m.iq), m.id === "labs" ? LABS.map(markdown).join(" ") : "",
        FIGURES.filter((f) => f.module === m.id).map((f) => f.caption).join(" ")].join(" ")),
    }));
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = index.filter((x) => words.every((w) => x.text.toLowerCase().includes(w)));
    $("#main").onclick = null;
    $("#main").innerHTML = `<h1>Search: ${esc(query)}</h1><p>${hits.length} module(s) match.${hits.length ? "" : " Try a shorter word, such as digest or lifecycle."}</p>` + hits.map((x) => {
      const i = Math.max(0, x.text.toLowerCase().indexOf(words[0]) - 60);
      return `<a class="hit panel" href="#/${x.m.id}"><h3>${x.m.title}</h3>…${esc(x.text.slice(i, i + 200))}…</a>`;
    }).join("");
    nav("");
  }

  const closeMenu = () => { document.body.classList.remove("open"); $("#menu").setAttribute("aria-expanded", "false"); };
  $("#q").addEventListener("input", (e) => {
    const q = e.target.value.trim();
    history.replaceState(null, "", q ? "#/search/" + encodeURIComponent(q) : "#/overview");
    render();
    if (q) document.body.classList.toggle("open", false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
  });
  document.addEventListener("click", (e) => {
    const copy = e.target.closest("[data-copy]");
    if (!copy) return;
    const source = copy.parentElement.querySelector("code").textContent;
    const fallback = () => {
      const area = Object.assign(document.createElement("textarea"), { value: source });
      document.body.append(area); area.select();
      const ok = document.execCommand("copy"); area.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
    };
    const write = navigator.clipboard ? navigator.clipboard.writeText(source).catch(fallback) : fallback();
    write.then(() => { copy.textContent = "Copied"; }, () => { copy.textContent = "Select and copy"; })
      .finally(() => setTimeout(() => { copy.textContent = "Copy"; }, 1500));
  });
  const theme = (mode) => {
    document.documentElement.dataset.theme = mode;
    $("#theme").textContent = mode === "dark" ? "Light theme" : "Dark theme";
    store.set("theme", mode);
  };
  $("#theme").onclick = () => theme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  $("#menu").onclick = (e) => e.target.setAttribute("aria-expanded", String(document.body.classList.toggle("open")));
  theme(store.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  window.addEventListener("hashchange", render);
  render();
})();
