import { useEffect, useRef, useState } from "react";
import { Hand } from "lucide-react";
import { pins } from "./pinout";
import "./board.css";
export function Board() {
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<ReturnType<typeof import("./board3d").drawBoard> | null>(
      null,
    );
  const [side, setSide] = useState("Front"),
    [pin, select] = useState(0),
    [ready, loaded] = useState(false);
  useEffect(() => {
    let disposed = false;
    const el = canvas.current!;
    const gl = el.getContext("webgl2", { alpha: true, antialias: true });
    if (gl)
      void import("./board3d")
        .then((m) => {
          if (disposed) return;
          scene.current = m.drawBoard(el, gl);
          loaded(true);
        })
        .catch(() => loaded(false));
    return () => {
      disposed = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => {
    if (ready) scene.current?.view(side);
  }, [side, ready]);
  return (
    <figure className="boardViewer">
      <div className="modelArea">
        {!ready && (
          <img src={"/board-" + side.toLowerCase() + ".webp"} alt="" />
        )}
        <canvas
          ref={canvas}
          style={{
            visibility: ready ? "visible" : "hidden",
            pointerEvents: side === "Pins" ? "none" : "auto",
          }}
          aria-label="Illustration of the Dabao board. Drag to rotate or use the view buttons."
        />
        {side === "Pins" &&
          pins.map(([name, , id], i) => (
            <button
              key={id}
              className="pin"
              aria-label={"Pin " + id + " " + name}
              aria-pressed={i === pin}
              onFocus={() => select(i)}
              onPointerEnter={() => select(i)}
              onClick={() => select(i)}
              style={{
                left: 50 + (i < 16 ? 7.5 - i : i - 23.5) * 5.08 + "%",
                top: i < 16 ? "25.1%" : "74.9%",
              }}
            />
          ))}
      </div>
      {side === "Pins" && (
        <output>
          #{pins[pin][2]} {pins[pin][0]} · {pins[pin][1] || "Power / ground"}
        </output>
      )}
      <figcaption>
        {["Front", "Back", "Pins"].map((s) => (
          <button
            key={s}
            aria-pressed={side === s}
            onClick={() => {
              if (s === side) scene.current?.view(s);
              setSide(s);
            }}
          >
            {s === "Pins" && <Hand />}
            {s}
          </button>
        ))}
      </figcaption>
    </figure>
  );
}
