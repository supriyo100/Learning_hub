/* Small builders used by module content. Loaded before the modules. */
window.MODULES = [];
window.M = (module) => window.MODULES.push(module);
window.esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* One pass over the raw text, so a highlight can never match inside another one. */
window.highlight = (lang, text) => {
  const words = {
    bash: "aws|docker|kubectl|export|git|cp|mkdir|curl|cd",
    python: "def|class|import|from|return|if|raise|try|except|with|for|in|as|None|True|False",
    dockerfile: "FROM|WORKDIR|COPY|RUN|ENV|ARG|EXPOSE|USER|CMD|ENTRYPOINT",
    hcl: "resource|variable|output|data|provider|terraform",
    yaml: "apiVersion|kind|metadata|spec|jobs|steps|on|name|uses|run",
    json: "true|false|null",
  }[lang] || "";
  const re = new RegExp(`((?:^|(?<=\\s))#[^\\n]*)|("(?:[^"\\\\\\n]|\\\\.)*"|'[^'\\n]*')|((?<=\\s)--?[a-z][a-z0-9-]*)${words ? `|\\b(${words})\\b` : ""}`, "gm");
  let out = "", at = 0;
  for (const m of text.matchAll(re)) {
    const cls = m[1] ? "tk-c" : m[2] ? "tk-s" : m[3] ? "tk-f" : "tk-k";
    out += esc(text.slice(at, m.index)) + `<span class="${cls}">${esc(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return out + esc(text.slice(at));
};
window.C = (lang, text) =>
  `<div class="code"><span class="lang">${lang}</span><button type="button" data-copy>Copy</button><pre><code>${highlight(lang, text.trim())}</code></pre></div>`;
window.T = (head, rows) =>
  `<div class="tablewrap"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
window.FLOW = (...steps) => `<ol class="flow">${steps.map((s) => `<li><span class="panel" style="margin:0;padding:8px 12px">${s}</span></li>`).join("")}</ol>`;
