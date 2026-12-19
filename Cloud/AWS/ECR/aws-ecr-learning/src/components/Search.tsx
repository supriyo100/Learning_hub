import { MODULES } from "../modules";
import { FIGURES, LABS } from "../modules/assets";
import { markdown } from "./markdown";

const text = (html: string) => {
  const t = document.createElement("template");
  t.innerHTML = html.replace(/></g, "> <");
  return (t.content.textContent ?? "").replace(/\s+/g, " ");
};
let index: { id: string; title: string; text: string }[] | undefined;
const build = () => MODULES.map((m) => ({
  id: m.id,
  title: m.title,
  text: text([m.title, m.lead, m.body, ...Object.values(m.facts), ...m.iq.flat(), m.id === "labs" ? LABS.map(markdown).join(" ") : "",
    ...FIGURES.filter((f) => f.module === m.id).map((f) => `${f.caption} ${f.explain}`)].join(" ")),
}));

export default function Search({ query }: { query: string }) {
  index ??= build();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = index.filter((x) => words.every((w) => x.text.toLowerCase().includes(w)));
  return (
    <>
      <h1>Search: {query}</h1>
      <p>{`${hits.length} module(s) match.${hits.length ? "" : " Try a shorter word, such as digest or lifecycle."}`}</p>
      {hits.map((x) => {
        const from = Math.max(0, x.text.toLowerCase().indexOf(words[0]) - 60);
        return <a key={x.id} className="hit panel" href={`#/${x.id}`}><h3>{x.title}</h3>…{x.text.slice(from, from + 200)}…</a>;
      })}
    </>
  );
}
