import { Walkthrough, type DemoControls } from "./Walkthrough";
import { beginRequest, parseOpening, verifyHardware } from "./proof";
import { CheckFile, Receipt, useReceipt } from "./Receipt";
import { useEffect, useState, useRef } from "react";
import { Download, Play, ArrowRight } from "lucide-react";
import { colors } from "./Scope";
import { groups, schedules, cores, compare } from "./core";
import {
  references,
  isWriter,
  writerMatch,
  validateWriter,
  repairs,
  newReport,
  plan,
  summarize,
  portable,
  reportText,
  label,
  hex,
  type Report,
  type Sample,
  type Writer,
} from "./lab";
import type { Link } from "./serial";

type Props = {
  page: number;
  demo: DemoControls;
  report: () => void;
  mode: string;
  link: Link;
  connected: boolean;
  busy: boolean;
  wait: (v: boolean) => void;
  warn: (v: string) => void;
  lost: () => void;
};
async function load(file: string) {
  const res = await fetch("/" + file + ".json");
  if (!res.ok) throw Error("Missing " + file);
  return res.json();
}
function save(name: string, value: unknown) {
  const a = document.createElement("a"),
    md = typeof value === "string";
  a.download = "dabao-processor-lab-" + name + (md ? ".md" : ".json");
  a.href = URL.createObjectURL(
    new Blob([md ? value : JSON.stringify(value)], {
      type: md ? "text/markdown" : "application/json",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function lastReport(): Report | undefined {
  try {
    return (
      JSON.parse(localStorage.getItem("last-stress") || "null") || undefined
    );
  } catch {
    return;
  }
}
const groupText = (s: string) =>
  groups(s)
    .map((g) => g.join("+"))
    .join(" → ");
const names: Record<string, string> = {
  board: "Dabao · USB",
  capture: "Saved Dabao",
  saved: "Saved RTL",
  live: "Live RTL",
};
export function Labs({
  demo,
  report: openReport,
  page,
  mode,
  link,
  connected,
  busy,
  wait,
  warn,
  lost,
}: Props) {
  const [refs, setRefs] = useState<Map<string, Sample>>(),
    [saved, setSaved] = useState<Writer[]>([]),
    [loadError, setError] = useState("");
  const [slots, setSlots] = useState("0000"),
    [view, setView] = useState<{ record: Writer; mode: string }>(),
    [prior, setPrior] = useState<Writer>(),
    [observed, store] = useState<Writer[]>([]);
  const [seed, setSeed] = useState(""),
    [total, setTotal] = useState(1125);
  const [savedRun, setSavedRun] = useState<Report>(),
    [last, setLast] = useState<Report | undefined>(lastReport);
  const [running, setRunning] = useState(false),
    [snapshot, snap] = useState<Report>();
  const stop = useRef(false);
  useEffect(() => {
    Promise.all(["rtl", "pass-rtl", "writers-rtl"].map(load))
      .then((a) => setRefs(references(a.flat())))
      .catch((e) => setError(String(e)));
    load("writers-silicon")
      .then((a) => setSaved(a.map(validateWriter)))
      .catch((e) => setError(String(e)));
  }, []);
  useEffect(() => {
    if (
      ((page === 5 && mode === "capture") || (page === 6 && !connected)) &&
      !savedRun &&
      refs
    )
      load("hardware")
        .then(async (r) => {
          summarize(r, refs);
          if (!(await verifyHardware(r)))
            throw Error("Missing hardware checksum");
          setSavedRun(r);
        })
        .catch((e) => setError(String(e)));
  }, [page, mode, refs, savedRun, connected]);
  useEffect(() => {
    if (refs && last)
      try {
        summarize(last, refs);
      } catch {
        setLast(undefined);
        setError("Invalid local capture. Run the test again.");
      }
  }, [refs, last]);
  const physical = mode === "board";
  const report = running ? snapshot : physical ? last : savedRun;
  const receipt = useReceipt(running ? undefined : report);
  if (page !== 4 && page !== 5 && page !== 6) return null;
  if (!refs || !saved.length)
    return (
      <p role="status">{loadError || "Loading measured reference data…"}</p>
    );
  if (page === 6)
    return (
      <>
        {loadError && <p role="alert">{loadError}</p>}
        <Walkthrough
          {...demo}
          refs={refs}
          saved={savedRun}
          link={link}
          connected={connected}
          busy={busy}
          wait={wait}
          warn={warn}
          lost={lost}
          report={openReport}
        />
      </>
    );
  const lookup = (s: string) => refs.get("write/" + s) as Writer;
  const captured = (s: string) => saved.find((x) => x.slots === s)!;
  const blocked = busy || (physical && !connected);
  async function writer(s: string, repair = false) {
    wait(true);
    warn("");
    setSlots(s);
    setView(undefined);
    try {
      let x: Writer;
      if (mode === "board") x = await link.writeTrial(s);
      else if (mode === "live") {
        const response = await fetch("/api/bio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ word: "CORE", slots: s, kind: "write" }),
          signal: AbortSignal.timeout(30000),
        });
        if (!response.ok) throw Error("RTL simulation failed");
        x = validateWriter(await response.json());
        if (x.source !== "rtl" || x.slots !== s)
          throw Error("Incompatible simulation");
      } else x = mode === "capture" ? captured(s) : lookup(s);
      if (!x) throw Error("No writer evidence");
      setPrior(repair ? record : undefined);
      setView({ record: x, mode });
      if (physical) {
        store((a) => [x, ...a].slice(0, 75));
        try {
          localStorage.setItem("latest-writer", JSON.stringify(x));
        } catch {
          warn("Storage full. Export the writer result now.");
        }
      }
    } catch (e) {
      warn(
        String(e) +
          (physical ? " · Check the writer firmware. " + link.raw : ""),
      );
      if (physical) lost();
    } finally {
      wait(false);
    }
  }
  const record =
    view?.mode === mode && view.record.slots === slots
      ? view.record
      : mode === "capture"
        ? captured(slots)
        : mode === "saved"
          ? lookup(slots)
          : undefined;
  if (page === 4) {
    const rtl = record?.source === "rtl" ? record : lookup(slots),
      board = record?.source === "board" ? record : captured(slots);
    const verdict = record ? writerMatch(board, rtl) : "Inconclusive";
    const queued = record?.queue ?? [],
      missing = cores.filter((i) => !queued.includes(i));
    return (
      <>
        <div className="title">
          <div>
            <small className="eyebrow">BIO / WRITERS / FIFO 1</small>
            <h1>Which messages arrived?</h1>
          </div>
          <button
            disabled={!record || busy}
            onClick={() =>
              save("writers", {
                selected: record,
                rtl,
                board,
                observations: observed,
              })
            }
          >
            <Download />
            Export evidence
          </button>
        </div>
        <div className="work labwork">
          <fieldset disabled={busy}>
            <h2>Write schedule</h2>
            <div className="choices">
              {[
                ["0000", "All together"],
                ["0011", "Two pairs"],
                ["0123", "One at a time"],
                ["3210", "Reverse order"],
              ].map(([s, n]) => (
                <button
                  key={s}
                  aria-pressed={s === slots}
                  onClick={() => writer(s)}
                  disabled={blocked}
                >
                  {n}
                  <code>{groupText(s)}</code>
                </button>
              ))}
            </div>
            <label>
              All 75 groupings
              <select
                value={slots}
                onChange={(e) => {
                  setSlots(e.target.value);
                  setPrior(undefined);
                  setView(undefined);
                }}
              >
                {schedules.map((s, i) => (
                  <option value={s} key={s}>
                    #{i + 1}　{groupText(s)}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Plus signs group cores together. Arrows mark separate releases.
            </p>
            <button
              className="primary"
              disabled={blocked}
              onClick={() => writer(slots)}
            >
              <Play />
              {busy
                ? "Running…"
                : physical
                  ? "Run on Dabao"
                  : mode === "live"
                    ? "Run live RTL"
                    : "Replay writes"}
            </button>
          </fieldset>
          <section className="scope">
            <div className="scopebar">
              <span>
                <i />
                {names[mode]} · {record ? record.id.slice(0, 8) : "Ready"}
              </span>
              <span>GROUPS / {groupText(slots)}</span>
            </div>
            <div className="queueViz">
              <div className="qhead">
                <span>Writer</span>
                <span>Group</span>
                <span>In queue</span>
                <span>Checked in</span>
              </div>
              {cores.map((c) => (
                <div className="qrow" key={c}>
                  <b style={{ color: colors[c] }}>BIO {c}</b>
                  <span>0{+slots[c] + 1}</span>
                  <span
                    className={
                      !record ? "" : queued.includes(c) ? "ok" : "absent"
                    }
                  >
                    {!record ? "—" : queued.includes(c) ? "Yes" : "Missing"}
                  </span>
                  <span>{record?.acks.includes(c) ? "✓ Done" : "—"}</span>
                </div>
              ))}
              <div className="queueLine">
                <div>
                  <small>QUEUE ORDER</small>
                  <strong>
                    {record ? queued.length + " of 4" : "Awaiting run"}
                  </strong>
                </div>
                {cores.map((i) => (
                  <b key={i} style={{ color: colors[queued[i]] ?? "#78817b" }}>
                    {queued[i] ?? "·"}
                  </b>
                ))}
              </div>
            </div>
          </section>
        </div>
        <section className="readout">
          <div className="response">
            <div aria-live="polite">
              {record ? (
                <>
                  <b>
                    {prior && view?.mode === mode
                      ? "Before " +
                        prior.queue.length +
                        " → After " +
                        queued.length +
                        " queued. "
                      : ""}
                    {missing.length
                      ? "Missing from the queue · BIO " + missing.join(", ")
                      : "All four IDs arrived."}
                  </b>
                  All four cores checked in.{" "}
                  <strong className={verdict}>
                    {physical ? "Dabao vs RTL" : "Saved board vs RTL"} ·{" "}
                    {verdict}
                  </strong>
                </>
              ) : (
                "Run this schedule to collect a new observation."
              )}
            </div>
            {record && missing.length > 0 && groups(slots).length < 4 && (
              <button
                disabled={blocked}
                className="black"
                onClick={() => writer(repairs(slots)[0].slots, true)}
              >
                Separate the writes
                <ArrowRight />
              </button>
            )}
          </div>
        </section>
        <details className="paper">
          <summary>Manual and simulation details</summary>
          <div className="split">
            <section className="paper">
              <h2>What the manual leads us to expect</h2>
              <p>
                The{" "}
                <a href="https://baochip.github.io/baochip-1x/ch02-00-bio-overview.html#details-of-the-fifo-and-gpios">
                  BIO guide
                </a>{" "}
                says competing writers wait their turn. With space for four, we
                would expect all four IDs.
              </p>
              <p>
                On our Dabao A0, only the lowest numbered core in each
                simultaneous group reached FIFO 1. All four continued to FIFO 0.
                Separate releases delivered all four IDs. This finding is
                specific to the tested program and board.
              </p>
            </section>
            <section className="paper">
              <h2>
                {mode === "live" && record ? "Live" : "Saved"} RTL · write edges
              </h2>
              <p>
                Clock edges come from simulation. USB reports queue contents and
                levels.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Edge</th>
                    <th>Writers</th>
                    <th>Queued</th>
                    <th>Waiting¹</th>
                  </tr>
                </thead>
                <tbody>
                  {rtl.edges?.map((e) => (
                    <tr key={e.edge}>
                      <td>{e.edge}</td>
                      <td>{e.cores.join(" + ")}</td>
                      <td>{e.data}</td>
                      <td>
                        {e.cores.filter((c) => e.stall & (1 << c)).join(", ") ||
                          "None"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <small>
                ¹ Requesting cores with stall asserted on that edge.
              </small>
            </section>
          </div>
        </details>
        {record && (
          <details className="paper">
            <summary>Inspect raw board and simulator records</summary>
            <pre>{JSON.stringify({ board, rtl }, null, 2)}</pre>
          </details>
        )}
      </>
    );
  }
  async function stress() {
    if (!refs || !connected || running) return;
    const id = hex(crypto.getRandomValues(new Uint32Array(1))[0]);
    const request = beginRequest(
      id,
      total,
      seed === "" ? undefined : Number(seed),
    );
    const next = newReport(Number(seed), total, "Chrome Web Serial");
    next.format = "sametick-lab-2";
    stop.current = false;
    setRunning(true);
    snap({ ...next, records: [] });
    wait(true);
    warn("");
    let priorDeviations = 0;
    const checkpoint = () => {
      try {
        localStorage.setItem("last-stress", JSON.stringify(next));
      } catch {
        warn("Storage full. Download the full JSON before leaving.");
      }
    };
    try {
      const opening = await link.exchange(request);
      next.proof = { opening };
      next.seed = parseOpening(request, opening).seed;
      const trials = plan(next.seed, total);
      const seen = new Set<string>();
      for (const t of trials) {
        if (stop.current) break;
        const x =
          t.test === "write"
            ? await link.writeTrial(t.slots)
            : await link.run(t.test, t.slots);
        if (seen.has(x.id)) throw Error("Duplicate request ID");
        seen.add(x.id);
        const ref = refs.get(label(x))!;
        const match =
          isWriter(x) && isWriter(ref)
            ? writerMatch(x, ref)
            : !isWriter(x) && !isWriter(ref)
              ? compare(x, ref)
              : "Inconclusive";
        next.records.push(x);
        if (match !== "Pass") priorDeviations++;
        if (next.records.length % 15 === 0 || match !== "Pass")
          snap({ ...next, records: next.records.slice() });
        if (next.records.length % 225 === 0 || match !== "Pass") checkpoint();
      }
      next.proof.closing = await link.exchange("E" + id);
      await verifyHardware(next);
    } catch (e) {
      next.error = {
        trial: next.records.length + 1,
        reason: String(e),
        raw: link.raw,
      };
      warn("Stopped · " + String(e));
      lost();
    } finally {
      checkpoint();
      setLast(next);
      setRunning(false);
      wait(false);
      if (priorDeviations)
        warn(priorDeviations + " mismatches retained in this report.");
    }
  }
  let summary;
  try {
    summary = report ? summarize(report, refs) : undefined;
  } catch {
    return <p role="alert">Stored evidence failed validation.</p>;
  }
  const lastRecord = report?.records.at(-1);
  const validSeed = /^\d*$/.test(seed) && Number(seed) <= 0xffffffff;
  const issues = summary
    ? [...new Set([...summary.deviations, ...summary.unstable])]
    : [];
  return (
    <>
      <div className="title">
        <div>
          <small className="eyebrow">HARDWARE REPORT / 225 TEST CASES</small>
          <h1>Does the chip match the simulation?</h1>
        </div>
      </div>
      <div className="work labwork">
        <fieldset>
          <h2>{physical ? "Test your Dabao" : "Recorded on Dabao"}</h2>
          <p>
            {physical
              ? "Dabao picks the order. Starting replaces the last local report."
              : "225 cases, five runs each. Connect your Dabao to test it now."}
          </p>
          {physical ? (
            <>
              <label>
                Number of tests
                <select
                  value={total}
                  disabled={busy}
                  onChange={(e) => setTotal(+e.target.value)}
                >
                  {[225, 1125, 2250].map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString("en-US")} · {n / 225} per case
                    </option>
                  ))}
                </select>
              </label>
              <details open={seed !== "" ? true : undefined}>
                <summary>Repeat a test order (optional)</summary>
                <label>
                  Order number
                  <input
                    placeholder="Blank for a random order"
                    value={seed}
                    inputMode="numeric"
                    disabled={busy}
                    onChange={(e) => setSeed(e.target.value)}
                  />
                </label>
                <p className={validSeed ? "" : "Fail"}>
                  Enter 0 to 4294967295 from an earlier report, or leave blank.
                </p>
              </details>
            </>
          ) : null}
          {running ? (
            <button
              onClick={() => {
                stop.current = true;
              }}
            >
              Stop after current trial
            </button>
          ) : physical ? (
            <button
              className="primary"
              disabled={blocked || !validSeed}
              onClick={stress}
            >
              <Play />
              Start stress test
            </button>
          ) : (
            <button
              className="primary"
              disabled={busy || demo.bootloader}
              onClick={() =>
                connected ? demo.useBoard() : void demo.connectBoard()
              }
            >
              <Play />
              {connected ? "Use connected board" : "Connect for a live test"}
            </button>
          )}
        </fieldset>
        <section className="scope">
          <div className="scopebar">
            <span>
              <i />
              {running
                ? "Live USB"
                : physical
                  ? "Last local USB test"
                  : "Saved board recording"}
            </span>
            <span>{report?.proof ? "ORDER / " + report.seed : ""}</span>
          </div>
          <div className="stressViz">
            <small>BOARD RESULTS MATCHING SIMULATION</small>
            <div className="bigCount">
              {summary?.matched ?? "—"} <em>/ {report?.total ?? total}</em>
            </div>
            <progress
              aria-label="Trials received"
              max={report?.total ?? total}
              value={summary?.observed ?? 0}
            />
            <div className="tally">
              {[
                ["Cases", summary?.coverage],
                ["Mismatches", summary?.deviations.length],
                ["Repeats", summary?.repeats],
                ["Changed repeats", summary?.unstable.length],
              ].map(([k, n]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{n ?? "—"}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="scopebar" role="status">
            <span>
              {running
                ? "Running"
                : receipt?.error
                  ? "Unverified"
                  : report && !receipt
                    ? "Checking"
                    : summary?.complete
                      ? "Complete"
                      : report
                        ? "Incomplete"
                        : loadError || "Ready"}{" "}
              · {summary?.observed ?? 0} received
            </span>
            <span>
              {lastRecord ? label(lastRecord) + " · " + lastRecord.id : ""}
            </span>
          </div>
        </section>
      </div>
      {report && summary && (
        <>
          <section className="readout">
            <div className="response">
              <div>
                <b>
                  {summary.contractsPassed} of {summary.observed} delivered four
                  distinct IDs.
                </b>
                The simulation predicts both successful deliveries and lost or
                repeated messages.
              </div>
              <div className="row fix">
                <button
                  disabled={busy || !receipt}
                  onClick={() =>
                    save("report", reportText(report, refs, receipt?.value))
                  }
                >
                  Summary .md
                </button>
                <button
                  className="black"
                  disabled={busy}
                  onClick={() => save("stress", portable(report, refs))}
                >
                  <Download />
                  Full JSON
                </button>
              </div>
            </div>
          </section>
          {!running && <Receipt receipt={receipt} />}
          {report.error && <pre>{JSON.stringify(report.error)}</pre>}
          {issues.length > 0 && (
            <section className="paper">
              <h2>Unexpected results</h2>
              {issues.map((i) => (
                <details key={i}>
                  <summary>
                    Trial {i} · {label(report.records[i - 1])}
                  </summary>
                  <pre>
                    {JSON.stringify(
                      {
                        actual: report.records[i - 1],
                        expected: refs.get(label(report.records[i - 1])),
                      },
                      null,
                      2,
                    )}
                  </pre>
                </details>
              ))}
            </section>
          )}
          <details className="paper">
            <summary>What ran on the board</summary>
            <p>
              {report.started} · {report.client} · Order number {report.seed}. A
              changed repeat differs from the first observation of that case.
            </p>
            <div className="moves">
              {Object.entries(summary.counts).map(([k, n]) => (
                <span key={k}>
                  {k === "write" ? "Writers" : k} · {n} trials
                </span>
              ))}
            </div>
            <details>
              <summary>
                Inspect the latest response and its RTL reference
              </summary>
              <pre>
                {lastRecord &&
                  JSON.stringify(
                    { actual: lastRecord, rtl: refs.get(label(lastRecord)) },
                    null,
                    2,
                  )}
              </pre>
            </details>
          </details>
        </>
      )}
      <CheckFile refs={refs} busy={busy} />
    </>
  );
}
