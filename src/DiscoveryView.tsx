import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Download,
  Usb,
  ScanSearch,
  ChevronRight,
  FileCheck2,
  RotateCcw,
} from "lucide-react";
import {
  capture,
  analyze,
  controls,
  cores,
  observe,
  offsets,
  pairs,
  references,
  shrink,
  variants,
  type Case,
  type Matrix,
  type Sweep,
} from "./discovery";
import { guide, circuit, ids, report, evidence } from "./discoveryReport";
import { hex, type Link } from "./serial";
type Props = {
  visible: boolean;
  connected: boolean;
  link: Link;
  busy: boolean;
  wait: (b: boolean) => void;
  live: boolean;
  offline?: boolean;
};
async function readRecording(name: string) {
  const embedded = document.getElementById(name);
  if (embedded) return embedded.textContent!;
  const response = await fetch("/" + name + ".json");
  if (!response.ok) throw Error("Missing " + name);
  return response.text();
}
function save(name: string, body: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function label(c: Case) {
  return !c.matches
    ? "RTL mismatch"
    : c.delivered
      ? "All delivered"
      : c.missing.length + " missing";
}
const describe = (k: string) =>
  k
    .slice(1)
    .split("")
    .map((s, i) => "C" + i + " " + (s === "f" ? "off" : "+" + s))
    .join(", ");
function Grid({
  row,
  s,
  select,
  disabled,
}: {
  row: Case;
  s: Sweep;
  select: (k: string) => void;
  disabled: boolean;
}) {
  const depth = row.key[0];
  const [hover, setHover] = useState("");
  const choice = s.rows.get(depth + hover) ?? row;
  const index = variants.indexOf(row.key.slice(1));
  return (
    <div className="probeMap">
      <div className="probeLine">
        <h2>Timing map</h2>
        <small>624 cases per depth</small>
      </div>
      <div className="probeLine">
        <span>Preloaded words</span>
        <div className="depths">
          {[0, 1, 2, 3, 4].map((n) => (
            <button
              key={n}
              aria-pressed={n === row.depth}
              disabled={disabled}
              onClick={() => select(n + row.key.slice(1))}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="mapFrame">
        <span> C2 × C3 →</span>
        <span>C0 × C1 ↓</span>
        <div
          className="probePixels"
          role="group"
          aria-label="Timing combinations, navigate with arrow keys"
          onPointerLeave={() => setHover("")}
        >
          {variants.map((v, i) => {
            const r = s.rows.get(depth + v)!;
            const text = describe(r.key) + " · " + label(r);
            return (
              <button
                key={v}
                disabled={disabled}
                aria-label={text}
                title={text}
                tabIndex={index === i ? 0 : -1}
                aria-pressed={index === i}
                onPointerEnter={() => setHover(v)}
                onClick={() => select(r.key)}
                onKeyDown={(e) => {
                  const d = (
                    {
                      ArrowRight: 1,
                      ArrowLeft: -1,
                      ArrowDown: 25,
                      ArrowUp: -25,
                    } as Record<string, number>
                  )[e.key];
                  if (!d) return;
                  e.preventDefault();
                  const target = i + d;
                  if (!variants[target]) return;
                  setHover("");
                  select(depth + variants[target]);
                  (
                    e.currentTarget.parentElement?.children[
                      target
                    ] as HTMLElement
                  )?.focus();
                }}
                className={
                  !r.matches
                    ? "mismatch"
                    : "loss" + (r.delivered ? 0 : r.missing.length || 1)
                }
              />
            );
          })}
        </div>
      </div>
      <div className="mapKey">
        {["Intact", "−1", "−2", "−3"].map((t, i) => (
          <span key={i}>
            <i className={"loss" + i} />
            {t}
          </span>
        ))}
        {s.differences.length > 0 && (
          <span>
            <i className="mismatch" />
            RTL mismatch
          </span>
        )}
      </div>
      <p className="probeHover">
        {describe(choice.key)} · {label(choice)}
      </p>
      <details>
        <summary>How to read the map</summary>
        <p>
          Each square is a separate hardware test. Rows set C0 and C1, columns
          set C2 and C3. Both axes use the same ordered list of delay pairs.
          Each digit counts instructions before a write. The letter f parks a
          core. The all-off corner is excluded.
        </p>
        <code>{pairs.join(" ")}</code>
      </details>
    </div>
  );
}

function Lanes({
  row,
  select,
  disabled,
}: {
  row: Case;
  select: (key: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="probeTrace">
      <div className="probeLine">
        <strong>Write timing</strong>
        <small>Probe {row.key}</small>
      </div>
      <div className="probeLanes">
        <span>Core</span>
        {offsets.map((o) => (
          <span key={o}>{o === "f" ? "Off" : "+" + o}</span>
        ))}
        <span>Queue</span>
        {cores.map((i) => (
          <div className="probeLane" key={i}>
            <b>C{i}</b>
            {offsets.map((o) => {
              const chosen = row.key[i + 1] === o;
              const key = row.key.slice(0, i + 1) + o + row.key.slice(i + 2);
              return (
                <button
                  key={o}
                  disabled={disabled || key.endsWith("ffff")}
                  aria-label={
                    "Core " + i + (o === "f" ? " off" : " delay " + o)
                  }
                  aria-pressed={chosen}
                  className={
                    o === "f" ? "park" : row.missing.includes(i) ? "miss" : ""
                  }
                  onClick={() => select(key)}
                >
                  {chosen ? (o === "f" ? "×" : "C" + i) : "·"}
                </button>
              );
            })}
            <b className={row.missing.includes(i) ? "lost" : ""}>
              {!row.writers.includes(i)
                ? "—"
                : row.queued.includes(i)
                  ? "In"
                  : "Lost"}
            </b>
          </div>
        ))}
      </div>
      <div className="probeFifo">
        <small>F1</small>
        {Array.from({ length: 8 }, (_, i) => (
          <span
            key={i}
            className={
              i < row.depth
                ? "prefill"
                : i < row.depth + row.queued.length
                  ? "received"
                  : ""
            }
          >
            {i < row.depth
              ? "•"
              : i < row.depth + row.queued.length
                ? "C" + row.queued[i - row.depth]
                : ""}
          </span>
        ))}
      </div>
      <p>
        Choose a cell to move a write by whole instructions. Dots in F1 mark
        preloaded words.
      </p>
    </div>
  );
}

export function Discovery({
  visible,
  connected,
  link,
  busy,
  wait,
  live,
  offline = false,
}: Props) {
  const [data, setData] = useState<{
    s: Sweep;
    matrix: Matrix;
    source: string;
  }>();
  const [key, setKey] = useState(""),
    [stage, setStage] = useState<"root" | "min" | "fix" | "minfix">("root");
  const [error, setError] = useState(""),
    [progress, setProgress] = useState<number>(),
    [message, status] = useState("");
  const [rerun, setRerun] = useState("");
  const stop = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  function load(s: Sweep, matrix: Matrix, source: string) {
    setData({ s, matrix, source });
    setKey(s.first.key);
    setStage("root");
    setRerun("");
    status("");
  }
  useEffect(() => {
    if (!visible || data) return;
    let ignore = false;
    (async () => {
      const [rtl, saved] = await Promise.all([
        readRecording("probe-rtl"),
        readRecording("probe-board"),
      ]);
      const matrix = await references(rtl);
      const s = await analyze(JSON.parse(saved), matrix);
      if (!ignore) load(s, matrix, "Recorded Dabao A0");
    })().catch((e) => {
      if (!ignore) setError(String(e));
    });
    return () => {
      ignore = true;
    };
  }, [visible, data]);
  if (!visible) return null;
  if (!data)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <p role="status">Checking the recorded USB stream and simulated edges…</p>
    );
  const { s, matrix, source } = data;
  const root = s.rows.get(key)!;
  const min = shrink(root, s.rows);
  const reduced = stage === "min" || stage === "minfix";
  const base = reduced && min ? min : root;
  const fix = s.fixes.get(base.key);
  const row = (stage === "fix" || stage === "minfix") && fix ? fix : base;
  const collision = row.edges.find((e) => (e[1] & (e[1] - 1)) !== 0);
  const singles = min ? controls(min, s.rows) : [];
  function select(k: string) {
    setKey(k);
    setStage("root");
    setRerun("");
    status("");
    setError("");
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    stop.current = false;
    setError("");
    setRerun("");
    status("");
    try {
      await fn();
    } catch (e) {
      setError(String(e));
    } finally {
      wait(false);
      setProgress(undefined);
      status("");
    }
  }
  function sweep() {
    void run(async () => {
      setProgress(0);
      const doc = await capture(
        (req) => link.exchange(req),
        setProgress,
        () => stop.current,
      );
      load(await analyze(doc, matrix), matrix, "Live Dabao USB");
    });
  }
  function repeat(hardware: boolean) {
    void run(async () => {
      const rows = evidence(s, root);
      const records = [];
      const start = crypto.getRandomValues(new Uint32Array(1))[0];
      for (const [i, c] of rows.entries()) {
        status("Rechecking " + c.key + " · " + (i + 1) + " / " + rows.length);
        if (hardware) {
          const nonce = hex(start + i);
          const raw = await link.exchange("D" + nonce + c.key);
          const fresh = observe(c.key, nonce, raw, matrix.rows[c.key]);
          records.push(raw);
          if (raw.slice(10) !== c.raw.slice(10))
            throw Error("USB changed at " + c.key + " · " + raw);
          if (!fresh.matches) throw Error("USB differs from RTL at " + c.key);
        } else {
          const res = await fetch("/api/bio", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: "probe", probe: c.key }),
            signal: AbortSignal.timeout(30000),
          });
          const fresh = await res.json();
          if (
            !res.ok ||
            JSON.stringify(fresh) !== JSON.stringify(matrix.rows[c.key])
          )
            throw Error("Simulation failed or changed at " + c.key);
          records.push([c.key, fresh]);
        }
      }
      setRerun(
        JSON.stringify(
          {
            source: hardware ? "USB" : "BIO-sim",
            timestamp: new Date().toISOString(),
            records,
          },
          null,
          2,
        ),
      );
    });
  }
  const total = s.rows.size;
  return (
    <div className="discovery">
      <div className="probeTop">
        <div>
          <small className="eyebrow">BIO / FIFO 1 · {source}</small>
          <h1>Where did the writes go?</h1>
          <p>
            Every writer reported finishing. Check which messages reached the
            queue.
          </p>
        </div>
        <div className="probeActions">
          <button disabled={busy} onClick={() => input.current?.click()}>
            <FileCheck2 />
            Check file
          </button>
          <input
            ref={input}
            hidden
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                void run(async () => {
                  if (file.size > 1500000)
                    throw Error("Choose a single probe capture under 1.5 MB");
                  load(
                    await analyze(JSON.parse(await file.text()), matrix),
                    matrix,
                    "Imported USB capture",
                  );
                });
            }}
          />
          {!offline &&
            (progress !== undefined ? (
              <button
                onClick={() => {
                  stop.current = true;
                }}
              >
                Stop · {progress} / {total}
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy || !connected}
                title={
                  connected
                    ? "Launch a new sweep"
                    : "Connect a Dabao with probe firmware first"
                }
                onClick={sweep}
              >
                <ScanSearch />
                Run 3,120 on USB
              </button>
            ))}
        </div>
      </div>
      {progress !== undefined && (
        <progress
          value={progress}
          max={total}
          aria-label="USB sweep progress"
        />
      )}
      {error && (
        <div className="warning" role="alert">
          {error} The previous dataset remains selected.
        </div>
      )}
      <div className="probeTotals">
        {[
          [total, "distinct tests"],
          [total - s.differences.length, "match RTL"],
          [s.failures.length, "fail delivery"],
          [s.fixes.size, "verified repairs"],
        ].map(([v, t]) => (
          <div key={t}>
            <strong>{v.toLocaleString("en-US")}</strong>
            {t}
          </div>
        ))}
      </div>
      <div className="investigation">
        <div className="probeStudy">
          <div className="probeSteps">
            <button
              disabled={busy}
              aria-pressed={stage === "root"}
              onClick={() => setStage("root")}
            >
              Original
            </button>
            <ChevronRight />
            <button
              disabled={!min || busy}
              aria-pressed={stage === "min"}
              onClick={() => setStage("min")}
            >
              Minimize
            </button>
            <ChevronRight />
            <button
              disabled={!fix || busy}
              aria-pressed={stage === "fix" || stage === "minfix"}
              onClick={() => setStage(reduced ? "minfix" : "fix")}
            >
              Verify repair
            </button>
            <button
              disabled={busy}
              onClick={() => select(s.first.key)}
              aria-label="Reset to first finding"
            >
              <RotateCcw />
            </button>
          </div>
          <Lanes row={row} select={select} disabled={busy} />
          <div className="probeConclusion" aria-live="polite">
            <h2>
              {row.acks.length} completed · {row.queued.length} arrived
            </h2>
            <p>
              {!row.matches
                ? "The USB capture and simulated observations differ. Inspect the raw records."
                : row.delivered
                  ? row === fix
                    ? "The alternate timing delivered every ID on the board and in the simulation."
                    : "Every completed writer has exactly one entry."
                  : row.loss
                    ? "Missing " +
                      ids(row.missing) +
                      ". The board and RTL agree. The programming guide says competing writers wait their turn."
                    : "At least one ID was missing or repeated."}
            </p>
            {row.matches &&
              collision &&
              collision[3] === 1 &&
              collision[5] === 0 && (
                <p>
                  At simulated edge {collision[0]},{" "}
                  {ids(cores.filter((i) => collision[1] & (1 << i)))} requested
                  a write. F1 accepted C{collision[4]} with {8 - collision[2]}{" "}
                  slots free. No core stalled.
                </p>
              )}
            {stage === "min" && min && (
              <p>
                Smallest reproducer in the reduction search. {singles.length}{" "}
                single-core removals checked ·{" "}
                {singles.every((c) => c.delivered && c.matches)
                  ? "all delivered"
                  : "inspect controls below"}
                .
              </p>
            )}
            {row === fix && (
              <p>
                {row.writers
                  .filter((i) => row.key[i + 1] !== base.key[i + 1])
                  .map(
                    (i) =>
                      "C" +
                      i +
                      " moved from +" +
                      base.key[i + 1] +
                      " to +" +
                      row.key[i + 1],
                  )
                  .join(" · ")}
                .
              </p>
            )}
          </div>
        </div>
        <Grid row={row} s={s} select={select} disabled={busy} />
      </div>
      <div className="probeEvidence">
        <h2>Which rule predicts the queue?</h2>
        <p>
          Each rule predicts the result from the inputs alone. Select a
          counterexample to see where it breaks.
        </p>
        <div className="probeRules">
          {s.rules.map((rule) => (
            <div key={rule.name}>
              <span>{rule.name}</span>
              <progress
                value={rule.matches}
                max={total}
                aria-label={rule.name}
              />
              <code>
                {rule.matches} / {total}
              </code>
              {rule.example ? (
                <button
                  disabled={busy}
                  onClick={() => {
                    select(rule.example);
                    document
                      .querySelector(".investigation")
                      ?.scrollIntoView({ block: "start" });
                  }}
                >
                  Inspect {rule.example}
                </button>
              ) : (
                <strong>All matched</strong>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="probeEvidence">
        <div className="probeLine">
          <h2>Check the evidence</h2>
          {!offline && (
            <div className="probeActions">
              <button
                disabled={busy || !connected}
                onClick={() => repeat(true)}
              >
                <Usb />
                Repeat on USB
              </button>
              <button disabled={busy || !live} onClick={() => repeat(false)}>
                Rerun BIO-sim
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
        <p role="status">
          {message ||
            (rerun
              ? "Fresh " +
                JSON.parse(rerun).source +
                " results match all " +
                evidence(s, root).length +
                " selected tests."
              : "Each row is a separate experiment. Select a case to inspect its timing.")}{" "}
          {rerun && (
            <button onClick={() => save("recheck-" + key + ".json", rerun)}>
              Save recheck
            </button>
          )}
        </p>
        <div className="probeTable">
          <table>
            <thead>
              <tr>
                <th>Case</th>
                <th>Completed</th>
                <th>Added on board</th>
                <th>Added in RTL</th>
                <th>Delivery</th>
              </tr>
            </thead>
            <tbody>
              {evidence(s, root).map((c) => (
                <tr key={c.key} className={row === c ? "inspection" : ""}>
                  <td>
                    <button disabled={busy} onClick={() => select(c.key)}>
                      {c.key}
                    </button>
                  </td>
                  <td>{ids(c.acks)}</td>
                  <td>{ids(c.queued)}</td>
                  <td>{ids(c.rtl)}</td>
                  <td>{label(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details>
          <summary>Simulated clock edges and raw USB frame · {row.key}</summary>
          <p>
            Only BIO-sim measures clock edges. The board returns queue levels,
            payloads and acknowledgements. Compare the{" "}
            <a href={guide}>programming guide</a> with the{" "}
            <a href={circuit}>published RTL</a>.
          </p>
          {row.edges.map(([edge, mask, depth, we, value, stall]) => (
            <p key={edge}>
              <code>
                Edge {edge} · {ids(cores.filter((i) => mask & (1 << i)))} ·
                prior depth {depth} · write enable {we} · data {value} · stall
                mask {stall}
              </code>
            </p>
          ))}
          <code>{row.raw}</code>
        </details>
        <details>
          <summary>Method, limits and board checksum</summary>
          <p>
            Five starting depths × 624 timing combinations. All four cores
            rendezvous, then each writes once or parks. The delivery check
            requires exactly one copy of every active ID. The separate RTL check
            compares levels and drained data including the completion queue.
          </p>
          <p>
            The reducer searches for a loss of at least one originally missing
            ID with fewer writers, less prefill and smaller delays. Repairs
            separate writes in their original order, resolving ties by core
            number. Each proposed timing has a measured result in this sweep.
            This is a bounded experiment on one queue. The bundled data comes
            from one A0 board.
          </p>
          <p>
            Host time {s.doc.timestamp} · Seed {s.seed} · {matrix.version}
          </p>
          <code>SHA-256 {s.digest}</code>
          <p>
            The fingerprint checks the transcript. It cannot establish device
            identity.
          </p>
        </details>
        <div className="probeActions">
          <button onClick={() => save("probe-" + key + ".md", report(s, root))}>
            <Download />
            Engineering report
          </button>
          <button
            onClick={() =>
              save("probe-" + s.seed + ".json", JSON.stringify(s.doc, null, 1))
            }
          >
            <Download />
            Full USB capture
          </button>
          {source !== "Recorded Dabao A0" && (
            <button
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  load(
                    await analyze(
                      JSON.parse(await readRecording("probe-board")),
                      matrix,
                    ),
                    matrix,
                    "Recorded Dabao A0",
                  ),
                )
              }
            >
              Restore recording
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
