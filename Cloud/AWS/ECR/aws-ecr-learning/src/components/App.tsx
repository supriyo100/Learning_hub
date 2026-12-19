import { Fragment, useEffect, useRef, useState } from "react";
import { GROUPS, MODULES } from "../modules";
import Page from "./Page";
import Search from "./Search";
import { useStored } from "./store";

const current = () => location.hash.slice(2) || "overview";

async function copy(button: HTMLElement) {
  const source = button.parentElement?.querySelector("code")?.textContent ?? "";
  try {
    await navigator.clipboard.writeText(source);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Select and copy";
  }
  setTimeout(() => { button.textContent = "Copy"; }, 1500);
}

export default function App() {
  const [route, setRoute] = useState(current);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useStored<string[]>("done", () => []);
  const [theme, setTheme] = useStored<string>("theme", () => (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  const searchbox = useRef<HTMLInputElement>(null);
  const query = route.startsWith("search/") ? decodeURIComponent(route.slice(7)) : "";

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    const onHash = () => { setRoute(current()); setOpen(false); window.scrollTo(0, 0); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName ?? "")) { e.preventDefault(); searchbox.current?.focus(); }
    };
    const onClick = (e: MouseEvent) => {
      const button = (e.target as Element).closest<HTMLElement>("[data-copy]");
      if (button) void copy(button);
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  const search = (value: string) => {
    const next = value.trim() ? "search/" + encodeURIComponent(value) : "overview";
    history.replaceState(null, "", "#/" + next);
    setRoute(next);
  };
  const toggleDone = (id: string) => setDone(done.includes(id) ? done.filter((d) => d !== id) : [...done, id]);
  const active = query ? "" : (MODULES.find((m) => m.id === route) ?? MODULES[0]).id;

  return (
    <>
      <button id="menu" type="button" aria-controls="rail" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
      <aside id="rail" className={open ? "open" : ""}>
        <a className="brand" href="#/overview">Amazon ECR<small>from first image to production</small></a>
        <label className="search">
          <span className="sr">Search the guide</span>
          <input ref={searchbox} type="search" placeholder="Search ( / )" autoComplete="off" value={query} onChange={(e) => search(e.target.value)} />
        </label>
        <nav id="nav" aria-label="Modules">
          {MODULES.map((m) => (
            <Fragment key={m.id}>
              {GROUPS[m.id] && <h4>{GROUPS[m.id]}</h4>}
              <a href={`#/${m.id}`} className={done.includes(m.id) ? "done" : ""} aria-current={m.id === active ? "page" : undefined}>{m.title}</a>
            </Fragment>
          ))}
        </nav>
        <div className="progress">
          <progress max={MODULES.length} value={done.length} />
          <span>{done.length} of {MODULES.length} modules complete</span>
        </div>
        <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "Light theme" : "Dark theme"}</button>
      </aside>
      <main id="main" tabIndex={-1}>
        {query ? <Search query={query} /> : <Page key={active} id={active} done={done} toggleDone={toggleDone} />}
      </main>
    </>
  );
}
