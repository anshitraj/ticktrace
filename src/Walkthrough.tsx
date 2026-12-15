import { Board } from "./Board";
import { useState } from "react";
import {
  ArrowRight,
  RotateCcw,
  Play,
  CheckCircle2,
  AlertCircle,
  Usb,
  History,
  Cpu,
  Check,
  RefreshCw,
} from "lucide-react";
import {
  type RecordV1,
  results,
  compare,
  letters,
  cores,
  jobs,
  predict,
} from "./core";
import { isWriter, label, writerMatch, type Sample, type Report } from "./lab";
import type { Link } from "./serial";

export type DemoControls = {
  useBoard: () => void;
  bootloader: boolean;
  connectBoard: () => Promise<boolean>;
  simulate: (word: string, slots: string) => Promise<RecordV1>;
  live: boolean;
  remember: (sample: RecordV1) => void;
};
type Props = DemoControls & {
  refs: Map<string, Sample>;
  saved?: Report;
  link: Link;
  connected: boolean;
  busy: boolean;
  wait: (v: boolean) => void;
  warn: (s: string) => void;
  lost: () => void;
  report: () => void;
};
const number = (i: number) => String(i + 1).padStart(2, "0");
const tests = [
  { title: "Read together", slots: "0122", action: "Separate the readers" },
  { title: "Take turns reading", slots: "0123", action: "Try four writers" },
  { title: "Write together", slots: "0000", action: "Separate the writers" },
  {
    title: "Take turns writing",
    slots: "0123",
    action: "Open hardware report",
  },
];
const stories = [
  [
    "Four processors.",
    "Who read what?",
    "Each processor reads one letter from PASS. The last two read at the same time. Do they get the same S?",
  ],
  [
    "One card,",
    "read twice.",
    "Both processors read the first S on card 03. Nobody read the second S on card 04.",
  ],
  [
    "Same word.",
    "All four cards.",
    "The processors took turns. Each card was read exactly once.",
  ],
  [
    "Four sent.",
    "Only one arrived.",
    "All four processors sent a message at once. Only #01 made it into the queue.",
  ],
  [
    "All four messages",
    "arrived.",
    "The same four processors sent their messages one at a time.",
  ],
];
function Routes({ record, word }: { record?: Sample; word: string }) {
  const writing = record && isWriter(record);
  const ids = record
    ? writing
      ? record.queue
      : results(record).map((x) => record.jobs.indexOf(x))
    : [];
  function tile(i: number, top: boolean) {
    const id = top ? i : ids[i];
    const missed = !!record && top && !ids.includes(i);
    const duplicate = ids.filter((x) => x === id).length > 1;
    return (
      <div
        key={i}
        className={[
          "ticket",
          missed ? "stranded" : "",
          duplicate ? "double" : "",
          id === undefined ? "blank" : "",
        ].join(" ")}
      >
        <strong>
          {id === undefined ? (
            record ? (
              "–"
            ) : (
              <Cpu aria-hidden="true" />
            )
          ) : writing ? (
            number(id)
          ) : (
            ([...word][id] ?? "·")
          )}
        </strong>
        <span>
          {id === undefined
            ? record
              ? "Empty"
              : "Reader " + (i + 1)
            : missed
              ? writing
                ? "Missed"
                : "#" + number(i) + " left"
              : writing
                ? "Writer"
                : "Card " + number(id)}
        </span>
        {duplicate && top && <b>×2</b>}
      </div>
    );
  }
  return (
    <div className="circuit" aria-label="Illustrated Dabao experiment">
      <img src="/board.svg" alt="" width="600" height="470" />
      <div className="silk">DABAO　/　BIO</div>
      <div className="routeLabel">
        {writing ? "Writers" : "Letters in order"}
      </div>
      <div className="punch inputs">{cores.map((i) => tile(i, true))}</div>
      <svg
        className="routeLines"
        viewBox="0 0 400 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {cores.map((i) => (
          <g key={i}>
            <path d={"M" + (50 + 100 * i) + " 0v100"} className="idleLine" />
            {!record && (
              <path
                className="readyLine"
                d={"M" + (50 + 100 * i) + " 22v45m-6-7 6 7 6-7"}
              />
            )}
          </g>
        ))}
        {ids.map((v, i) => {
          const a = 50 + 100 * v,
            b = 50 + 100 * i;
          const d =
            "M" + a + " 0 V12 C" + a + " 55 " + b + " 45 " + b + " 82 V95";
          return (
            <g
              key={i}
              className={
                ids.indexOf(v) !== ids.lastIndexOf(v) ? "fork" : "trace"
              }
              style={{
                animationDelay:
                  (writing ? +record!.slots[v] : +record!.slots[i]) * 0.16 +
                  "s",
              }}
            >
              <path d={d} pathLength="1" className="wire" />
              <path d={d} pathLength="1" className="pulse" />
              <path className="tip" d={"M" + (b - 6) + " 85l6 9 6 -9"} />
            </g>
          );
        })}
      </svg>
      <div className="routeLabel bottom">
        {writing ? "Received" : "Readers"}
      </div>
      <div className="punch outputs">{cores.map((i) => tile(i, false))}</div>
    </div>
  );
}
function StageIcon({ step }: { step: number }) {
  const write = step > 1,
    ordered = step % 2;
  return (
    <svg viewBox="0 0 54 46" aria-hidden="true">
      {cores.map((i) => {
        const x = 9 + i * 12,
          y = ordered ? 30 - i * 5 : 20;
        return (
          <g key={i}>
            <path
              d={"M" + x + " 6v34"}
              stroke="currentColor"
              strokeDasharray="1 3"
              opacity=".45"
            />
            <rect
              x={x - 4.5}
              y={y - 5}
              width="9"
              height="11"
              rx="2.5"
              fill="currentColor"
            />
            <path
              d={
                write
                  ? "M" + (x - 2) + " " + (y + 1) + "l2 -2 2 2"
                  : "M" + (x - 2) + " " + (y - 1) + "l2 2 2 -2"
              }
              stroke="var(--paper)"
              fill="none"
              strokeWidth="1.6"
            />
          </g>
        );
      })}
      <rect
        x="3"
        y={write ? 1 : 41}
        width="48"
        height="4"
        rx="2"
        fill="currentColor"
        opacity=".55"
      />
    </svg>
  );
}
type Results = {
  port?: SerialPort;
  step: number;
  runs: Partial<Record<number, Sample>>;
  references: Partial<Record<number, RecordV1>>;
};
const empty: Results = { step: 0, runs: {}, references: {} };
export function Walkthrough({
  refs,
  saved,
  link,
  connected,
  busy,
  wait,
  warn,
  lost,
  report,
  connectBoard,
  bootloader,
  live,
  simulate,
  remember,
}: Props) {
  const [history, record] = useState<Results>(empty);
  const [draft, setWord] = useState("PASS"),
    [replay, repeat] = useState(0);
  const [checking, checkingNow] = useState(false);
  const current =
    history.port === link.port && !!history.port === connected
      ? history
      : empty;
  const { runs, step: stage } = current;
  const x = runs[stage],
    writing = x && isWriter(x);
  const offline = !!x && !connected;
  const word = offline && !["PASS", "BOAT"].includes(draft) ? "PASS" : draft;
  const ids = x ? (writing ? x.queue : results(x)) : [];
  const expected = x && (refs.get(label(x)) ?? current.references[stage]);
  const agrees =
    x &&
    expected &&
    (isWriter(x) && isWriter(expected)
      ? writerMatch(x, expected)
      : !isWriter(x) && !isWriter(expected)
        ? compare(x, expected)
        : "Inconclusive");
  const problem =
    !!x &&
    (expected
      ? agrees !== "Pass"
      : writing || compare(x, predict(x.word, x.slots)) !== "Pass");
  let valid = true;
  try {
    jobs(word);
    if (/\s/u.test(word)) valid = false;
  } catch {
    valid = false;
  }
  const blocked = busy || bootloader;
  function clear() {
    record(empty);
    warn("");
  }
  async function choose(next: number, example = offline, payload = word) {
    if (next === 5) {
      report();
      return;
    }
    if (blocked || (!example && !valid && next <= 2)) return;
    warn("");
    if (!example && !connected && !(await connectBoard())) return;
    const port = example ? undefined : link.port;
    if (!example && !port) return;
    const prev = current.port === port && payload === word ? current : empty;
    const { slots } = tests[next - 1],
      write = next > 2;
    wait(true);
    try {
      const result = example
        ? saved?.records.find(
            (r) => label(r) === (write ? "write/" : payload + "/") + slots,
          )
        : write
          ? await link.writeTrial(slots)
          : await link.run(word, slots);
      if (!result)
        throw Error("No recorded result for these letters. Use the live test.");
      if (!example && !isWriter(result)) remember(result);
      const capture = {
        port,
        step: next,
        runs: { ...prev.runs, [next]: result },
        references: { ...prev.references, [next]: undefined },
      };
      record(capture);
      repeat((v) => v + 1);
      if (!example && !isWriter(result) && !refs.has(label(result)) && live) {
        checkingNow(true);
        try {
          const reference = await simulate(word, slots);
          if (link.port === port) {
            remember(reference);
            record({
              ...capture,
              references: { ...capture.references, [next]: reference },
            });
          }
        } catch {
          warn("Board result saved. The circuit simulation could not run.");
        } finally {
          checkingNow(false);
        }
      }
    } catch (e) {
      warn(String(e));
      if (!example) lost();
    } finally {
      wait(false);
    }
  }
  const custom = word !== "PASS";
  const source = offline
    ? "Recorded example"
    : connected
      ? x
        ? "Live Dabao · USB"
        : "Dabao ready · USB"
      : bootloader
        ? "Start the installed app"
        : "Dabao · USB required";
  const [first, accent, line] = problem
    ? ["Unexpected", "result.", "Check the numbers in Test details."]
    : custom && stage === 0
      ? [
          "Who gets",
          "each letter?",
          "Each processor reads one letter. Watch what happens when the last two read at the same time.",
        ]
      : custom && stage === 1
        ? [
            "One card,",
            "read twice.",
            "Readers 3 and 4 both read " +
              [...word][2] +
              " (#03). " +
              [...word][3] +
              " (#04) stayed behind.",
          ]
        : custom && stage === 2
          ? [
              "Four readers.",
              "All four cards.",
              "The processors took turns. Each card was read exactly once.",
            ]
          : stories[stage];
  const before = stage === 2 || stage === 4 ? runs[stage - 1] : undefined;
  const countBefore =
    before &&
    (isWriter(before) ? before.queue.length : new Set(results(before)).size);
  return (
    <div className="walk">
      <div className="lesson">
        <section className="lessonText">
          <span className="demoSource">
            {offline ? <History /> : <Usb />}
            {source}
          </span>
          <div key={stage} className="story" aria-live="polite">
            <h1>
              {first}
              <br />
              <em>
                {accent}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 300 16"
                  preserveAspectRatio="none"
                >
                  <path pathLength="1" d="M4 12Q120 -3 295 9" />
                </svg>
              </em>
            </h1>
            <p>{line}</p>
          </div>
          {!x && (
            <label className="liveWord">
              Your four letters
              <input
                aria-label="Your four letters"
                aria-invalid={!valid}
                value={word}
                spellCheck={false}
                autoComplete="off"
                disabled={busy}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setWord(e.target.value);
                  clear();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && valid && !e.nativeEvent.isComposing)
                    void choose(1, false);
                }}
              />
              {!valid && (
                <span role="alert">Enter four characters, no spaces.</span>
              )}
            </label>
          )}
          <div className="demoActions">
            <button
              className="heroAction"
              onClick={() => choose(stage + 1)}
              disabled={blocked || (!valid && stage < 2)}
            >
              {!stage && <Play fill="currentColor" />}
              {checking
                ? "Checking simulation…"
                : busy
                  ? "Please wait…"
                  : !stage
                    ? "Run live test"
                    : tests[stage - 1].action}
              {stage > 0 && <ArrowRight />}
            </button>
            {x ? (
              <button className="restart" disabled={busy} onClick={clear}>
                <RotateCcw />
                {offline ? "Back to live test" : "Change word"}
              </button>
            ) : (
              !connected && (
                <button
                  className="restart"
                  disabled={blocked || !saved}
                  onClick={() => {
                    if (!["PASS", "BOAT"].includes(word)) {
                      void choose(1, true, "PASS");
                    } else void choose(1, true);
                  }}
                >
                  See an example
                </button>
              )
            )}
          </div>
          {x && (
            <div className="verdict" aria-live="polite">
              <span>
                {countBefore !== undefined ? countBefore + " → " : ""}
                {writing
                  ? ids.length + " of 4 received"
                  : new Set(ids).size + " of 4 cards · " + letters(ids)}
              </span>
              <span className={problem ? "absent" : "ok"}>
                {problem ? <AlertCircle /> : <CheckCircle2 />}
                {problem
                  ? "Check result"
                  : checking
                    ? "Comparing…"
                    : expected
                      ? "Matches simulation"
                      : "USB result only"}
              </span>
            </div>
          )}
        </section>
        <div className="boardStage">
          {x ? <Routes key={replay} record={x} word={word} /> : <Board />}
        </div>
      </div>
      <div className="testBar">
        <div className="testStrip" role="group" aria-label="Choose a test">
          {tests.map(({ title }, i) => (
            <button
              key={title}
              disabled={blocked || (!valid && i < 2)}
              onClick={() => choose(i + 1)}
              aria-pressed={stage === i + 1}
            >
              <StageIcon step={i} />
              <span>
                <small>
                  {number(i)} {runs[i + 1] && <Check aria-label="Recorded" />}
                </small>
                {title}
              </span>
            </button>
          ))}
        </div>
        <div className="underBoard">
          <details>
            <summary>How it works</summary>
            <p>
              Each card represents one letter in the shared queue. Its number
              tells you where it started. If two processors read at the same
              time, they can both get the same card. Compare the numbers to see
              which cards they read.
            </p>
            <p>
              {offline
                ? "This example uses an earlier USB recording."
                : "Run live test asks Chrome for the Dabao CDC port if needed. Each click runs the selected test on the board."}{" "}
              The arrows replay deliveries at reading speed. Only the simulation
              shows clock edges.
            </p>
            <p>
              Readers and writers 1–4 correspond to BIO 0–3 in All tools. This
              drawing illustrates data flow.
            </p>
          </details>
          {x && (
            <>
              <button
                className="bare"
                disabled={busy}
                onClick={() => choose(stage)}
              >
                <RefreshCw />
                {connected ? "Run again" : "Replay"}
              </button>
              <details>
                <summary>Test details</summary>
                <pre>
                  {JSON.stringify({ result: x, simulation: expected }, null, 2)}
                </pre>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
