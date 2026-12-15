import { useEffect, useRef, useState } from "react";
import "./board.css";

export function Board() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    let disposed = false;
    let scene: ReturnType<typeof import("./board3d").drawBoard> | undefined;
    const el = canvas.current!;
    const gl = el.getContext("webgl2", { alpha: true, antialias: true });
    if (gl)
      void import("./board3d")
        .then((m) => {
          if (disposed) return;
          scene = m.drawBoard(el, gl);
          loaded(true);
        })
        .catch(() => loaded(false));
    return () => {
      disposed = true;
      scene?.dispose();
    };
  }, []);
  return (
    <figure className="boardViewer">
      <div className="modelArea">
        {!ready && <img src="/board-front.webp" alt="Dabao board" />}
        <canvas
          ref={canvas}
          style={{ visibility: ready ? "visible" : "hidden" }}
          aria-label="Dabao board. Drag to rotate or double-click to reset."
        />
      </div>
    </figure>
  );
}
