import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, StepForward } from "lucide-react";
import { cores, groups, letters, results, type RecordV1 } from "./core";
export const colors = ["#ff814b", "#88b5ff", "#64d6aa", "#f4cb61"];
export function Scope({ r, auto }: { r: RecordV1; auto: boolean }) {
  const gs = groups(r.slots),
    ids = results(r),
    n = gs.length;
  const play = auto && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [step, set] = useState(play ? 0 : n),
    [playing, toggle] = useState(play),
    [speed, rate] = useState(1);
  useEffect(() => {
    if (!playing) return;
    if (step === n) {
      toggle(false);
      return;
    }
    const t = setTimeout(() => set(step + 1), 900 / speed);
    return () => clearTimeout(t);
  }, [playing, step, n, speed]);
  const remain =
    step === n
      ? r.tail
      : step === 0
        ? r.jobs
        : r.jobs.slice(
            4 - (r.source === "model" ? 4 - step : r.levels[step + 1] & 15),
          );
  const x = (i: number) => 221 + i * 91;
  return (
    <section className="scope">
      <div className="scopebar">
        <span>
          <i />{" "}
          {r.source === "model"
            ? "Reference model"
            : r.source === "rtl"
              ? "RTL simulation"
              : "Physical Dabao"}{" "}
          · {r.origin}
        </span>
        <span>REQUESTED GROUPS / {n}</span>
      </div>
      <svg
        viewBox="0 0 850 365"
        role="img"
        aria-label={
          "FIFO " +
          r.word +
          " to cores " +
          letters(ids) +
          " in requested groups " +
          r.slots
        }
      >
        <text x="30" y="32">
          INPUT FIFO · F0
        </text>
        <text x="516" y="32">
          DELIVERY BY CORE
        </text>
        {cores.map((i) => (
          <g key={i}>
            <rect
              x={30 + i * 80}
              y="47"
              width="72"
              height="72"
              rx="4"
              fill={remain.includes(r.jobs[i]) ? "#fffaf0" : "#303633"}
              stroke={remain[0] === r.jobs[i] ? "var(--mint)" : "#535955"}
              strokeWidth={remain[0] === r.jobs[i] ? 3 : 1}
            />
            <text
              x={66 + i * 80}
              y="100"
              className="big"
              style={{
                fill: remain.includes(r.jobs[i]) ? "#171a19" : "#adb4ad",
              }}
            >
              {letters([r.jobs[i]])}
            </text>
            <text x={66 + i * 80} y="141" textAnchor="middle">
              {remain[0] === r.jobs[i] ? "#0" + (i + 1) + " •" : "#0" + (i + 1)}
            </text>
            <rect
              x={516 + i * 78}
              y="47"
              width="70"
              height="72"
              rx="4"
              stroke={colors[i]}
              fill={colors[i]}
              fillOpacity=".09"
            />
            <text
              className="big"
              x={551 + i * 78}
              y="100"
              key={String(+r.slots[i] < step)}
              style={{ fill: colors[i] }}
            >
              {+r.slots[i] < step ? letters([ids[i]]) : "·"}
            </text>
            <text x={551 + i * 78} y="141" className="tag" textAnchor="middle">
              C{i}
              {+r.slots[i] < step ? " · #0" + (ids[i] >>> 21) : ""}
            </text>
          </g>
        ))}
        <path
          d="M389 83H461l-16-16m16 16-16 16"
          stroke="var(--mint)"
          strokeWidth="4"
          fill="none"
        />
        <path d="M30 161H820" stroke="#3e4440" />
        <text x="30" y="188">
          PROCESSOR
        </text>
        <text x="740" y="188">
          CARD
        </text>
        {cores.map((i) => (
          <g key={i}>
            <rect
              x={x(i) - 44}
              y="197"
              width="88"
              height="154"
              fill={i === step - 1 ? "#ffffff0c" : "transparent"}
            />
            <text
              x={x(i)}
              y="188"
              textAnchor="middle"
              style={{ fill: i === step - 1 ? "#fff" : "#a1a9a3" }}
            >
              0{i + 1}
            </text>
            <path
              stroke="#404642"
              strokeDasharray="3 5"
              d={"M" + x(i) + " 197v154"}
            />
          </g>
        ))}
        {gs.map(
          (g, i) =>
            g.length > 1 &&
            i < step && (
              <path
                key={i}
                stroke="#f5f3e6"
                strokeWidth="2"
                d={
                  "M" +
                  x(i) +
                  " " +
                  (215 + g[0] * 39) +
                  "V" +
                  (215 + g.at(-1)! * 39)
                }
              />
            ),
        )}
        {cores.map((c) => {
          const y = 215 + c * 39,
            active = +r.slots[c] < step,
            color = colors[c],
            cx = x(+r.slots[c]);
          return (
            <g key={c}>
              <rect x="30" y={y - 11} width="5" height="22" fill={color} />
              <text x="48" y={y + 5} className="lane">
                BIO {c}
              </text>
              <path d={"M125 " + y + "H716"} stroke="#474e49" />
              {active && (
                <g className="arrival">
                  <path
                    d={"M" + cx + " " + y + "H717"}
                    stroke={color}
                    strokeWidth="2"
                    className="trace"
                  />
                  <rect
                    x={cx - 16}
                    y={y - 14}
                    width="32"
                    height="28"
                    rx="3"
                    fill={color}
                  />
                  <text x={cx} y={y + 6} className="sample">
                    {letters([ids[c]])}
                  </text>
                  <text
                    x="740"
                    y={y + 5}
                    style={{ fill: color }}
                    className="lane"
                  >
                    #0{ids[c] >>> 21}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="transport">
        <button
          onClick={() => {
            if (step === n) set(0);
            toggle(!playing);
          }}
        >
          {playing ? <Pause /> : step === n ? <RotateCcw /> : <Play />}
          {playing ? "Pause" : step === n ? "Replay" : "Play"}
        </button>
        <button
          aria-label="Next group"
          onClick={() => {
            toggle(false);
            set(step === n ? 0 : step + 1);
          }}
        >
          <StepForward />
        </button>
        <input
          aria-label="Replay position"
          type="range"
          min="0"
          max={n}
          value={step}
          onChange={(e) => {
            toggle(false);
            set(+e.target.value);
          }}
        />
        <span>
          {step} / {n}
        </span>
        <select
          aria-label="Replay speed"
          value={speed}
          onChange={(e) => rate(+e.target.value)}
        >
          {[0.5, 1, 2].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
