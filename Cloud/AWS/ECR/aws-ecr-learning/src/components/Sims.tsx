import { useEffect, useState, type ReactNode } from "react";
import { C } from "../modules/helpers";
import * as Engine from "./lifecycle-engine";
import { ARCH, ERRORS, FINDINGS, STAGES, URI } from "./simData";

const Html = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;
const Pairs = ({ pairs }: { pairs: [string, string][] }) => (
  <dl>{pairs.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}-v`} dangerouslySetInnerHTML={{ __html: v }} />])}</dl>
);

type PickerProps<T> = { items: T[]; render: (item: T) => ReactNode; listClass?: string; at: number; setAt: (i: number) => void };
function Picker<T extends { name: string }>({ items, render, listClass = "flow", at, setAt }: PickerProps<T>) {
  return (
    <>
      <ol className={listClass}>
        {items.map((it, i) => (
          <li key={it.name}>
            <button type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{it.name}</button>
          </li>
        ))}
      </ol>
      <div className="panel" aria-live="polite">{render(items[at])}</div>
    </>
  );
}

function Arch() {
  const [at, setAt] = useState(0);
  return <Picker items={ARCH} at={at} setAt={setAt} render={(s) => (<><h3>{s.name}</h3><Html html={s.what} /><Pairs pairs={[["Produces", s.artifact]]} /></>)} />;
}

function Errors() {
  const [at, setAt] = useState(0);
  return <Picker items={ERRORS} at={at} setAt={setAt} render={(s) => (
    <><h3>{s.name}</h3><Pairs pairs={[["Cause", s.cause], ["Fix", s.fix]]} /><p>Diagnose with:</p><Html html={C("bash", s.check)} /></>
  )} />;
}

function Uri() {
  const [at, setAt] = useState(0);
  return <Picker items={URI} at={at} setAt={setAt} listClass="uri" render={(s) => (<><h3>{s.part}</h3><p>{s.why}</p></>)} />;
}

function Timeline() {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (at >= STAGES.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setAt(at + 1), 2200);
    return () => clearTimeout(timer);
  }, [playing, at]);
  const go = (i: number) => { setPlaying(false); setAt((i + STAGES.length) % STAGES.length); };
  return (
    <>
      <div className="row">
        <button type="button" onClick={() => go(at - 1)}>Previous</button>
        <button type="button" onClick={() => { if (!playing) setAt(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play"}</button>
        <button type="button" onClick={() => go(at + 1)}>Next</button>
      </div>
      <Picker items={STAGES} at={at} setAt={go} listClass="stages" render={(s) => (
        <><h3>{s.name}</h3><p>{s.what}</p>
          <Pairs pairs={[["Performed by", s.who], ["Artifact", s.artifact], ["Next stage expects", s.next], ["Common failure", s.fail]]} />
          <Html html={C("bash", s.cmd)} /></>
      )} />
    </>
  );
}

const LAYERS = [
  ["FROM python:3.13-slim", "Base OS and Python. Shared by every image built on it."],
  ["WORKDIR /app", "Sets the working directory."],
  ["COPY requirements.txt .", "Changes only when dependencies change."],
  ["RUN pip install -r requirements.txt", "The big layer. Cached while requirements are unchanged."],
  ["COPY main.py .", "Your code. Changes on almost every build."],
];

function Layers() {
  const [change, setChange] = useState(0);
  const [writable, setWritable] = useState(false);
  const first = change === 0 ? 99 : change === 1 ? 4 : 2;
  const toggle = (n: number) => setChange(change === n ? 0 : n);
  return (
    <>
      <div className="row">
        <button type="button" aria-pressed={change === 1} onClick={() => toggle(1)}>Edit main.py</button>
        <button type="button" aria-pressed={change === 2} onClick={() => toggle(2)}>Edit requirements.txt</button>
        <button type="button" onClick={() => setWritable(!writable)}>{writable ? "docker rm" : "docker run"}</button>
      </div>
      {writable && <div className="panel layer rw"><b>Container layer (writable)</b>: logs, temp files. Gone after docker rm.</div>}
      {LAYERS.map(([code, note], i) => (
        <div key={code} className={`panel layer${i >= first ? " rebuilt" : ""}`} style={{ margin: "3px 0", padding: "8px 12px" }}>
          <code>{code}</code><br />
          <small>{i >= first ? "rebuilt and pushed again" : change ? "reused from cache" : note}</small>
        </div>
      )).reverse()}
      <p>The <b>image</b> is the read-only stack. A <b>container</b> is that stack plus one writable layer and a running process.</p>
    </>
  );
}

/* Digest fingerprint: the same content always draws the same stripes. */
function Fingerprint({ digest }: { digest: string }) {
  let h = 2166136261;
  return (
    <span className="fp" role="img" aria-label={`fingerprint of ${digest}`}>
      {Array.from({ length: 12 }, (_, i) => {
        h = Math.imul(h ^ digest.charCodeAt(i % digest.length) ^ i, 16777619) >>> 0;
        return <i key={i} style={{ background: `hsl(${h % 360} 62% ${36 + (h % 28)}%)` }} />;
      })}
    </span>
  );
}

const DIGESTS = ["sha256:4f1c9a", "sha256:9ab27d", "sha256:c03e51", "sha256:7de8b2", "sha256:12af04", "sha256:e55c90"];
const initialTags = (): Engine.TagState =>
  ["v1.0.0", "latest", "staging"].reduce((s, t) => Engine.pushTag(s, t, DIGESTS[0], false).state, { tags: {}, digests: [] } as Engine.TagState);
const start = () => ({ state: initialTags(), immutable: false, pinned: false, deployed: "latest", running: DIGESTS[0], n: 1, log: "" });

function Versioning() {
  const [v, set] = useState(start);
  const push = (tag: string, digest: string, n = v.n) => {
    const out = Engine.pushTag(v.state, tag, digest, v.immutable);
    set({ ...v, n, state: out.state, log: out.error ? `push ${tag}: ${out.error}. The tag stays where it was.` : `push ${tag} → ${digest}` });
  };
  const build = () => (v.n >= DIGESTS.length
    ? set({ ...v, log: "That is every build in this demo. Press Reset." })
    : push(`v1.0.${v.n}`, DIGESTS[v.n], v.n + 1));
  const resolved = v.pinned ? v.running : v.state.tags[v.deployed];
  return (
    <>
      <div className="row">
        <label><input type="checkbox" checked={v.immutable} onChange={(e) => set({ ...v, immutable: e.target.checked })} /> Immutable repository</label>
        <button type="button" className="primary" onClick={build}>Build and push a new version</button>
        <button type="button" onClick={() => push("latest", DIGESTS[v.n - 1])}>Push newest build as latest</button>
        <button type="button" onClick={() => set(start())}>Reset</button>
      </div>
      {[...v.state.digests].reverse().map((d) => {
        const tags = Object.keys(v.state.tags).filter((t) => v.state.tags[t] === d);
        return (
          <div key={d} className={`digest${d === resolved ? " live" : ""}`}>
            <Fingerprint digest={d} /><code>{d}</code>
            {tags.length ? tags.map((t) => <span key={t} className="tag">{t}</span>) : <span className="tag none">untagged</span>}
            {d === resolved && <b>new tasks start this</b>}
          </div>
        );
      })}
      <div className="row">
        <label>Deploy{" "}
          <select value={v.deployed} onChange={(e) => set({ ...v, deployed: e.target.value, running: v.state.tags[e.target.value] })}>
            {Object.keys(v.state.tags).map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={v.pinned} onChange={(e) => set({ ...v, pinned: e.target.checked, running: v.state.tags[v.deployed] })} /> Pin the digest in the manifest</label>
      </div>
      <p aria-live="polite">{v.log}</p>
      <p>{v.pinned
        ? <>The manifest says <code>@{resolved}</code>. Pushes cannot change what runs.</>
        : <>The manifest says <code>:{v.deployed}</code>, which resolves to <code>{resolved}</code> at the moment a task starts.</>}</p>
    </>
  );
}

const img = (id: string, pushed: number, tags = [id]): Engine.Image => ({ id, tags, pushed, pulled: null });
const BASE = [img("dev-001", 20), img("dev-002", 9), img("dev-003", 2), img("test-001", 30), img("test-002", 12),
  img("staging-001", 40), img("prod-001", 400), img("prod-002", 45), img("untagged-image", 21, [])];
const EXTRA = [3, 4, 5, 6, 7].map((i) => img(`test-00${i}`, 12 - i)).concat([2, 3, 4].map((i) => img(`staging-00${i}`, 30 - i * 6)));

type Row = { on: boolean; p: number; label: string; kind: "age" | "count"; n: number; sel: Pick<Engine.Selection, "tagStatus" | "tagPatternList"> };
const tagged = (pattern: string) => ({ tagStatus: "tagged" as const, tagPatternList: [pattern] });
const RULES: Row[] = [
  { on: true, p: 1, label: "Retain production: prod*, keep newest", kind: "count", n: 100, sel: tagged("prod*") },
  { on: true, p: 2, label: "Expire dev* older than (days)", kind: "age", n: 7, sel: tagged("dev*") },
  { on: true, p: 3, label: "test*: keep newest", kind: "count", n: 5, sel: tagged("test*") },
  { on: true, p: 4, label: "staging*: keep newest", kind: "count", n: 3, sel: tagged("staging*") },
  { on: true, p: 5, label: "Expire untagged older than (days)", kind: "age", n: 14, sel: { tagStatus: "untagged" } },
  { on: false, p: 6, label: "Broad cleanup: * older than (days)", kind: "age", n: 30, sel: tagged("*") },
];
const toPolicy = (rows: Row[]): Engine.Policy => ({
  rules: rows.filter((r) => r.on).sort((a, b) => a.p - b.p).map((r) => ({
    rulePriority: r.p,
    description: r.label,
    selection: { ...r.sel, countType: r.kind === "age" ? "sinceImagePushed" : "imageCountMoreThan", ...(r.kind === "age" ? { countUnit: "days" } : {}), countNumber: r.n },
    action: { type: "expire" },
  })),
});

function Lifecycle() {
  const [rows, setRows] = useState(RULES);
  const [more, setMore] = useState(false);
  const images = more ? BASE.concat(EXTRA) : BASE;
  const policy = toPolicy(rows);
  const errors = Engine.validate(policy);
  const result = errors.length ? null : Engine.evaluate(images, policy);
  const gone = result ? Object.values(result).filter((v) => v.outcome === "expired").length : 0;
  const edit = (i: number, change: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  const number = (i: number, key: "p" | "n", label: string) => (
    <input type="number" min={1} aria-label={label} value={rows[i][key]} onChange={(e) => edit(i, { [key]: parseInt(e.target.value, 10) || 0 })} />
  );
  return (
    <>
      <div className="tablewrap"><table>
        <thead><tr><th>On</th><th>Rule</th><th>Priority</th><th>Number</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.label}>
            <td><input type="checkbox" aria-label={`enable ${r.label}`} checked={r.on} onChange={(e) => edit(i, { on: e.target.checked })} /></td>
            <td>{r.label}</td>
            <td>{number(i, "p", `priority of ${r.label}`)}</td>
            <td>{number(i, "n", `number for ${r.label}`)}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="row">
        <button type="button" aria-pressed={more} onClick={() => setMore(!more)}>Add a month of builds</button>
        <button type="button" onClick={() => setRows(rows.map((r, i) => ({ ...r, on: r.on || i === 5, p: i === 5 ? 1 : i + 2 })))}>Mistake: broad rule first</button>
        <button type="button" onClick={() => { setRows(RULES); setMore(false); }}>Reset</button>
      </div>
      {!result ? (
        <div className="warn" role="alert"><b>ECR would reject this policy.</b>{errors.map((e) => <div key={e}>{e}</div>)}</div>
      ) : (
        <>
          <p aria-live="polite"><b>{gone} of {images.length}</b> images would expire. Nothing is deleted: this runs in your browser.</p>
          <div className="tablewrap"><table>
            <thead><tr><th>Image</th><th>Age in days</th><th>Result</th><th>Why</th></tr></thead>
            <tbody>{images.map((i) => (
              <tr key={i.id}><td><code>{i.id}</code></td><td>{i.pushed}</td>
                <td><span className={result[i.id].outcome}>{result[i.id].outcome}</span></td><td>{result[i.id].reason}</td></tr>
            ))}</tbody>
          </table></div>
        </>
      )}
      <details><summary>Policy JSON for these settings</summary><Html html={C("json", JSON.stringify(policy, null, 2))} /></details>
    </>
  );
}

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
function Scan() {
  const [gate, setGate] = useState(1);
  const blocking = FINDINGS.filter((f) => SEVERITIES.indexOf(f[0]) <= gate).length;
  return (
    <>
      <div className="note">Illustrative findings. These packages and versions are made up.</div>
      <label>Block the release at{" "}
        <select value={gate} onChange={(e) => setGate(+e.target.value)}>
          {SEVERITIES.map((s, i) => <option key={s} value={i}>{s} and above</option>)}
        </select>
      </label>
      <div className="tablewrap"><table>
        <thead><tr><th>Severity</th><th>Finding</th><th>Fixed in</th><th>Action</th></tr></thead>
        <tbody>{FINDINGS.map(([severity, finding, fixed, action]) => (
          <tr key={finding}><td><span className={`sev ${severity}`}>{severity}</span></td><td>{finding}</td><td>{fixed}</td><td>{action}</td></tr>
        ))}</tbody>
      </table></div>
      <p aria-live="polite"><b className={blocking ? "expired" : "retained"}>{blocking ? `Release blocked: ${blocking} finding(s)` : "Release allowed"}</b></p>
    </>
  );
}

export const SIMS: Record<string, () => ReactNode> = {
  arch: Arch, timeline: Timeline, errors: Errors, uri: Uri, layers: Layers, versioning: Versioning, lifecycle: Lifecycle, scan: Scan,
};
