import { useEffect, useId, useState } from "react";
import { DIAGRAMS } from "../modules/assets";

type Shape = {
  id: string; type: string; x: number; y: number; width: number; height: number; points?: number[][];
  backgroundColor: string; strokeColor: string; text?: string; fontSize?: number;
};

function Excalidraw({ source, label }: { source: string; label: string }) {
  const marker = useId().replace(/:/g, "");
  const shapes: Shape[] = JSON.parse(source).elements;
  const xs = shapes.flatMap((e) => [e.x, e.x + (e.points ? e.points[1][0] : e.width)]);
  const ys = shapes.flatMap((e) => [e.y, e.y + (e.points ? e.points[1][1] : e.height)]);
  const x = Math.min(...xs) - 10;
  const y = Math.min(...ys) - 10;
  return (
    <svg viewBox={`${x} ${y} ${Math.max(...xs) - x + 10} ${Math.max(...ys) - y + 10}`} role="img" aria-label={label}>
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker>
      </defs>
      {shapes.map((e) => {
        if (e.type === "rectangle") return <rect key={e.id} x={e.x} y={e.y} width={e.width} height={e.height} rx={6} fill={e.backgroundColor} stroke={e.strokeColor} strokeWidth={2} />;
        if (e.type === "arrow") return <line key={e.id} x1={e.x} y1={e.y} x2={e.x + e.points![1][0]} y2={e.y + e.points![1][1]} stroke="#1e1e1e" strokeWidth={2} markerEnd={`url(#${marker})`} />;
        return e.text!.split("\n").map((line, i) => (
          <text key={`${e.id}-${i}`} x={e.x + e.width / 2} y={e.y + 15 + i * 20} textAnchor="middle" fontSize={e.fontSize! - 2} fontFamily="sans-serif">{line}</text>
        ));
      })}
    </svg>
  );
}

function Mermaid({ source }: { source: string }) {
  const id = "m" + useId().replace(/:/g, "");
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    import("mermaid")
      .then(({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict" });
        return mermaid.render(id, source);
      })
      .then((out) => { if (live) setSvg(out.svg); })
      .catch((error) => console.error("mermaid", error)); // the source stays readable
    return () => { live = false; };
  }, [id, source]);
  return svg ? <div className="mermaid-svg" dangerouslySetInnerHTML={{ __html: svg }} /> : <pre>{source}</pre>;
}

export default function Diagram({ name }: { name: string }) {
  const hand = name.startsWith("x:");
  const file = name.replace("x:", "");
  const label = file.replace(/_/g, " ");
  return (
    <figure className="diagram">
      {hand ? <Excalidraw source={DIAGRAMS[name]} label={label} /> : <Mermaid source={DIAGRAMS[name]} />}
      <figcaption>{label} (source: diagrams/{hand ? "excalidraw" : "mermaid"}/{file}.{hand ? "excalidraw" : "mmd"})</figcaption>
    </figure>
  );
}
