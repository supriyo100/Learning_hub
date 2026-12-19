import { memo, useRef, useState } from "react";
import { MODULES } from "../modules";
import { FIGURES, LABS } from "../modules/assets";
import type { Facet } from "../modules/types";
import Diagram from "./Diagram";
import { markdown } from "./markdown";
import { SIMS } from "./Sims";
import { useStored } from "./store";

const FACETS = [["what", "What"], ["why", "Why"], ["how", "How"], ["when", "When"], ["where", "Where"], ["trade", "Trade-offs"], ["prod", "Production example"], ["iq", "Interview questions"]] as const;

/* memo keeps React from resetting static content (opened <details>, "Copied" labels). */
const Html = memo(({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />);

function Labs() {
  const [done, setDone] = useStored<number[]>("labs", () => []);
  return (
    <div>
      {LABS.map((md, i) => (
        <details key={i}>
          <summary>{md.split("\n")[0].slice(2)}</summary>
          <label>
            <input type="checkbox" checked={done.includes(i)} onChange={(e) => setDone(e.target.checked ? [...done, i] : done.filter((n) => n !== i))} />{" "}
            I finished this lab
          </label>
          <Html html={markdown(md)} />
        </details>
      ))}
    </div>
  );
}

/* Module bodies are authored HTML with <div data-sim> and <div data-labs> placeholders. */
const SLOT = /(<div data-(?:sim="\w+"(?: class="[^"]*")?|labs)><\/div>)/;
function Body({ html }: { html: string }) {
  return (
    <>
      {html.split(SLOT).map((part, i) => {
        if (i % 2 === 0) return <Html key={i} html={part} />;
        if (part.includes("data-labs")) return <Labs key={i} />;
        const name = part.match(/data-sim="(\w+)"/)![1];
        const Sim = SIMS[name];
        return <div key={i} data-sim={name} className={part.match(/class="([^"]*)"/)?.[1]}><Sim /></div>;
      })}
    </>
  );
}

export default function Page({ id, done, toggleDone }: { id: string; done: string[]; toggleDone: (id: string) => void }) {
  const at = Math.max(0, MODULES.findIndex((m) => m.id === id));
  const m = MODULES[at];
  const next = MODULES[at + 1];
  const [tab, setTab] = useState<Facet | "iq">("what");
  const [zoom, setZoom] = useState<{ url: string; caption: string }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const figures = FIGURES.filter((f) => f.module === m.id);
  return (
    <>
      <p className="level">{m.level}</p>
      <h1>{m.title}</h1>
      <p className="lead">{m.lead}</p>
      <Body html={m.body} />
      {m.diagrams?.map((name) => <Diagram key={name} name={name} />)}
      <h2>In short</h2>
      <div className="tabs" role="tablist">
        {FACETS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      <div className="tabpanel" role="tabpanel">
        {tab === "iq"
          ? m.iq.map(([q, a]) => <details key={q}><summary dangerouslySetInnerHTML={{ __html: q }} /><p dangerouslySetInnerHTML={{ __html: a }} /></details>)
          : <div dangerouslySetInnerHTML={{ __html: m.facts[tab] }} />}
      </div>
      {figures.length > 0 && (
        <>
          <h2>Reference pictures</h2>
          <div className="figs">
            {figures.map((f) => (
              <figure key={f.slug}>
                <button type="button" onClick={() => { setZoom(f); dialog.current?.showModal(); }}>
                  <img loading="lazy" src={f.url} alt={f.caption} />
                </button>
                <figcaption><strong>{f.caption}</strong><p className="explain">{f.explain}</p><small>Source: {f.credit}</small></figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      <dialog ref={dialog}>
        {zoom && <><img src={zoom.url} alt={zoom.caption} /><p>{zoom.caption}</p></>}
        <form method="dialog"><button>Close</button></form>
      </dialog>
      <p className="row">
        <button type="button" className="primary" onClick={() => toggleDone(m.id)}>{done.includes(m.id) ? "Completed ✓" : "Mark complete"}</button>
        {next && <a href={`#/${next.id}`}>Next: {next.title}</a>}
      </p>
    </>
  );
}
