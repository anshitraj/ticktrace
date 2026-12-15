import { useState, type ReactNode } from "react";
import { ArrowRight, Cpu, Download, Play, Search } from "lucide-react";
import {
  check,
  contracts,
  count,
  find,
  groups,
  letters,
  predict,
  results,
  schedules,
  type RecordV1 as R,
} from "./core";

type Item = { s: string; x?: R; state: string };
type Props = {
  grid: Item[];
  chosen?: R;
  word: string;
  changeWord: (s: string) => void;
  slots: string;
  edit: (s: string) => void;
  contract: string;
  select: (s: string) => void;
  mode: string;
  sourceName: string;
  busy: boolean;
  blocked: boolean;
  valid: boolean;
  progress: string;
  cancel: () => void;
  run: (slots: string[]) => void;
  exportRows: (rows: R[]) => void;
  design: (x: R) => string;
  inspect: (x: R) => ReactNode;
  open: () => void;
};
const options = [
  ["0000", "All at once"],
  ["0102", "Readers 1 & 3 together"],
  ["0122", "Readers 3 & 4 together"],
  ["0123", "One at a time"],
];
const goals = [
  "Each card goes to one reader",
  "Everyone gets the first card",
  "Just show what happens",
];
const num = (s: string) => String(schedules.indexOf(s) + 1).padStart(2, "0");
const timing = (s: string) =>
  groups(s)
    .map((g) => g.map((c) => c + 1).join(" + "))
    .join(" → ");
const output = (x: R) => letters(results(x));
function Turns({ s }: { s: string }) {
  return (
    <svg viewBox="0 0 78 44" aria-hidden="true">
      {groups(s).map((g, i, list) => (
        <g
          key={i}
          transform={
            "translate(" + (39 + (i - (list.length - 1) / 2) * 18) + " 22)"
          }
        >
          <rect
            width="14"
            x="-7"
            y={-g.length * 5}
            height={g.length * 10}
            rx="5"
            fill="currentColor"
            opacity=".14"
          />
          {g.map((c, j) => (
            <circle
              key={c}
              cx="0"
              cy={(j - (g.length - 1) / 2) * 10}
              r="3.3"
              fill="currentColor"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
export function Explorer({
  grid,
  chosen,
  word,
  changeWord,
  slots,
  edit,
  contract,
  select,
  mode,
  sourceName,
  busy,
  blocked,
  valid,
  progress,
  cancel,
  run,
  exportRows,
  design,
  inspect,
  open,
}: Props) {
  const [query, search] = useState<string>(),
    [filter, filterBy] = useState("All");
  const target = query ?? (valid ? output(predict(word, "0102")) : "");
  const found = valid && [...target].length === 4 ? find(word, target) : [];
  const change = (s: string) => {
    changeWord(s);
    search(undefined);
    filterBy("All");
  };
  const sample = chosen ?? (valid ? predict(word, slots) : undefined);
  const saved = mode === "saved" || mode === "capture";
  const done = grid.flatMap((t) => (t.x ? [t.x] : []));
  const unique = sample ? check(sample, contracts[0]).unique : 0;
  const matches = done.filter((x) => design(x) === "Pass").length;
  const different = done.filter((x) => design(x) === "Fail").length;
  const filtered = grid.filter(
    ({ s, x, state }) =>
      filter === "All" ||
      filter === state ||
      +filter[0] === count(s) ||
      (x &&
        ((filter === "Duplicates" && check(x, contracts[0]).duplicates) ||
          (filter === "Design mismatch" && design(x) === "Fail"))),
  );
  return (
    <div className="explore">
      <div className="headline">
        <h1>Who gets which letter?</h1>
        <div className="wordControl">
          {["BOAT", "PASS"].map((w) => (
            <button
              key={w}
              disabled={busy}
              aria-pressed={word === w}
              onClick={() => change(w)}
            >
              {w}
            </button>
          ))}
          <label>
            Or type four letters
            <input
              aria-label="Input letters"
              value={word}
              spellCheck={false}
              disabled={busy}
              aria-invalid={!valid}
              onChange={(e) => change(e.target.value)}
            />
          </label>
        </div>
      </div>
      {!valid && <p role="alert">Use exactly four printable characters.</p>}
      <div
        className="pickTiming"
        aria-label="Choose when the four processors read"
      >
        {options.map(([s, title]) => (
          <button
            key={s}
            disabled={busy}
            aria-pressed={slots === s}
            onClick={() => edit(s)}
          >
            <Turns s={s} />
            {title}
          </button>
        ))}
      </div>
      <section className="paper exampleRun">
        <div className="exampleTop">
          <h2>
            {options.find((o) => o[0] === slots)?.[1] ?? "Custom timing"}{" "}
            <small>#{num(slots)}</small>
          </h2>
          <span>
            {chosen
              ? chosen.source === "model"
                ? "Browser prediction"
                : sourceName +
                  (chosen.origin === "USB" ? " · previous run" : "")
              : "Browser prediction"}
          </span>
        </div>
        {sample && (
          <>
            <div
              className="deliveries"
              key={sample.id + (chosen ? "" : "preview")}
            >
              {results(sample).map((value, i) => {
                const id = sample.jobs.indexOf(value);
                const dup =
                  results(sample).filter((v) => v === value).length > 1;
                return (
                  <div key={i} className={dup ? "shared" : ""}>
                    <div>
                      <Cpu size={16} />
                      Reader {i + 1}
                    </div>
                    <strong>{letters([value])}</strong>
                    <span>
                      Card 0{id + 1}
                      {dup ? " · shared" : ""}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="outcome">
              <b>
                {unique === 4
                  ? "All four cards read"
                  : unique + " of 4 cards read"}
              </b>
              {sample.tail.length > 0 && (
                <span>Still waiting　{letters(sample.tail)}</span>
              )}
              {contract !== contracts[0] && (
                <span>
                  {goals[contracts.indexOf(contract)]} ·{" "}
                  {check(sample, contract).verdict}
                </span>
              )}
            </div>
          </>
        )}
        {valid && saved && !chosen && (
          <p>
            No saved result for {word}. Pick BOAT or PASS, or use the browser
            model.
          </p>
        )}
        <div className="row">
          <button disabled={busy || !valid} onClick={open}>
            Open in workbench <ArrowRight />
          </button>
          {!saved && mode !== "model" && (
            <button
              className="primary"
              disabled={blocked}
              onClick={() => run([slots])}
            >
              <Play />
              {mode === "board" ? "Run on Dabao" : "Run simulation"}
            </button>
          )}
          {chosen && <small>Order　{timing(slots)}</small>}
        </div>
        {sample && (
          <details>
            <summary>Compare with the board and simulation</summary>
            {inspect(sample)}
          </details>
        )}
      </section>
      <section className="allTimings">
        <div className="headline">
          <div>
            <h2>Try all 75 timings</h2>
            <p>
              {contract === contracts[0]
                ? "Count how often every reader gets a different card."
                : goals[contracts.indexOf(contract)]}
            </p>
          </div>
          <div className="row">
            {busy ? (
              <button onClick={cancel}>Cancel sweep</button>
            ) : (
              <>
                {done.length > 0 && (
                  <button onClick={() => exportRows(done)}>
                    <Download />
                    Export results
                  </button>
                )}
                {progress && done.length < 75 && (
                  <button
                    disabled={blocked}
                    onClick={() =>
                      run(grid.filter((t) => !t.x).map((t) => t.s))
                    }
                  >
                    Run pending
                  </button>
                )}
                <button
                  className="primary"
                  disabled={blocked || (saved && done.length !== 75)}
                  onClick={() => run(schedules)}
                >
                  {saved ? "Review all 75" : "Run all 75"}
                </button>
              </>
            )}
          </div>
        </div>
        {(done.length > 0 || progress) && (
          <h3 aria-live="polite">
            {busy ? (
              <span>{progress || "Running…"}</span>
            ) : (
              <>
                {progress.startsWith("Stopped") && <span>{progress}</span>}
                {done.length > 0 && (
                  <>
                    {contract !== contracts[2] ? (
                      <>
                        <span className="Pass">
                          {grid.filter((t) => t.state === "Pass").length}{" "}
                          {contract === contracts[0]
                            ? "read all four cards"
                            : "sent card 01 to everyone"}
                        </span>
                        <span className="Fail">
                          {grid.filter((t) => t.state === "Fail").length}{" "}
                          {contract === contracts[0]
                            ? "read a card more than once"
                            : "missed the target"}
                        </span>
                      </>
                    ) : (
                      <span>{done.length} observed</span>
                    )}
                    {different > 0 && (
                      <span className="Fail">
                        {different} differ from the simulation
                      </span>
                    )}
                  </>
                )}
              </>
            )}
          </h3>
        )}
        <details className="timingList">
          <summary>Browse individual timings</summary>
          {!busy && done.length > 0 && mode !== "model" && (
            <p>
              Board and simulation agree on {matches} of {matches + different}{" "}
              compared timings.
              {done.length > matches + different
                ? " No matching " +
                  (mode === "board" || mode === "capture"
                    ? "simulation"
                    : "board result") +
                  " for " +
                  (done.length - matches - different) +
                  " timings."
                : ""}
            </p>
          )}
          <div className="row controls">
            <label>
              Show
              <select value={filter} onChange={(e) => filterBy(e.target.value)}>
                {[
                  "All",
                  "Pending",
                  "Pass",
                  "Fail",
                  "Observe",
                  "Duplicates",
                  "Design mismatch",
                  "1 group",
                  "2 groups",
                  "3 groups",
                  "4 groups",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <p>
              Readers joined by + go together. An arrow starts the next turn.
            </p>
          </div>
          <div className="scheduleList">
            {filtered.map(({ s, x, state }) => (
              <button
                disabled={busy}
                key={s}
                aria-pressed={slots === s}
                onClick={() => {
                  edit(s);
                  document
                    .querySelector(".exampleRun")
                    ?.scrollIntoView({ block: "center" });
                }}
              >
                <small>#{num(s)}</small>
                <span>{timing(s)}</span>
                <strong>{x ? output(x) : ""}</strong>
                <span className={state}>
                  {state === "Pending" ? "Not run" : state}
                </span>
              </button>
            ))}
            {!filtered.length && (
              <p>No matching timings. Try another filter.</p>
            )}
          </div>
        </details>
        <details>
          <summary>Change the rule or find an output</summary>
          <div className="row controls">
            <label>
              What should happen?
              <select
                disabled={busy}
                value={contract}
                onChange={(e) => {
                  select(e.target.value);
                  filterBy("All");
                }}
              >
                {contracts.map((c, i) => (
                  <option key={c} value={c}>
                    {goals[i]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Desired output
              <input
                value={target}
                onChange={(e) => search(e.target.value)}
                spellCheck={false}
              />
            </label>
            {found.length ? (
              <button
                disabled={busy}
                onClick={() => {
                  edit(found[0]);
                  document
                    .querySelector(".exampleRun")
                    ?.scrollIntoView({ block: "center" });
                }}
              >
                <Search />
                Select prediction #{num(found[0])}
              </button>
            ) : (
              <p>
                {!valid || [...target].length !== 4
                  ? "Enter four letters in both fields."
                  : "No timing produces " +
                    target +
                    " from " +
                    word +
                    " in the model."}
              </p>
            )}
          </div>
        </details>
      </section>
    </div>
  );
}
