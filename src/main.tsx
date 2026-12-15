import { Apps } from "./Apps";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Download,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Usb,
} from "lucide-react";
import {
  canonical,
  check,
  compare,
  contracts,
  cores,
  count,
  explain,
  groups,
  jobs,
  letters,
  predict,
  results,
  schedules,
  validate,
  type RecordV1 as R,
} from "./core";
import { Scope, colors } from "./Scope";
import { repairs } from "./lab";
import { Explorer } from "./Explorer";
import "@fontsource-variable/bricolage-grotesque";
import { Labs } from "./Labs";
import { Link } from "./serial";
import { Discovery } from "./DiscoveryView";
import "@fontsource-variable/geist";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import "./demo.css";
import "./tools.css";
import "./discovery.css";

const link = new Link(),
  pages = [
    "Workbench",
    "Explorer",
    "Evidence",
    "Guide",
    "Writers",
    "Stress lab",
    "Live test",
    "Discover",
    "Chip apps",
  ];
const sources = {
  model: "Reference model",
  saved: "RTL · saved sweep",
  live: "RTL · live",
  capture: "Dabao · saved sweep",
  board: "Physical Dabao",
};
type Mode = keyof typeof sources;
const presets = {
  "0102": "BOAT → BOBA",
  "0122": "Hidden duplicate · PASS",
  "0000": "All together",
  "0011": "Two pairs",
  "0123": "One at a time",
};
const initial = predict("BOAT", "0102");
const key = (r: R) => r.id + r.timestamp + r.origin;
const output = (r: R) => letters(results(r));
const caption = (r: R) =>
  r.origin + " · " + (r.source === "rtl" ? "RTL" : sources[r.source]);
const groupText = (s: string) =>
  groups(s)
    .map((g) => g.join("+"))
    .join(" → ");
const num = (s: string) => String(schedules.indexOf(s) + 1).padStart(2, "0");
function download(data: R[], csv = false) {
  const body = csv
    ? [
        "id,source,origin,slots,input_codepoints,core_job_ids,remaining_ids,level,timestamp",
        ...data.map((r) =>
          [
            r.id,
            r.source,
            r.origin,
            r.slots,
            [...r.word].map((c) => c.codePointAt(0)).join(" "),
            results(r)
              .map((n) => n >>> 21)
              .join(" "),
            r.tail.map((n) => n >>> 21).join(" "),
            r.after,
            r.timestamp,
          ]
            .map(
              (v) =>
                '"' +
                String(v)
                  .replace(/^[=+@-]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(","),
        ),
      ].join("\n")
    : JSON.stringify(data.length === 1 ? data[0] : data, null, 2);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], { type: csv ? "text/csv" : "application/json" }),
  );
  a.download = "dabao-processor-lab-" + data.length + (csv ? ".csv" : ".json");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function stored(): R[] {
  try {
    return JSON.parse(localStorage.getItem("st1") || "[]").map(validate);
  } catch {
    return [];
  }
}
function App() {
  const [repairChoice, chooseRepair] = useState("");
  const [page, go] = useState(
      location.hash === "#discover" ? 7 : location.hash === "#apps" ? 8 : 6,
    ),
    [mode, source] = useState<Mode>("model"),
    [live, available] = useState(false),
    [connected, connect] = useState(false),
    [bootloader, setBootloader] = useState(false),
    [connecting, setConnecting] = useState(false);
  const [word, input] = useState("BOAT"),
    [slots, edit] = useState("0102"),
    [contract, select] = useState(contracts[0]);
  const [r, show] = useState(initial),
    [previous, before] = useState<R>(),
    [history, save] = useState<R[]>(stored),
    [bundle, load] = useState<R[]>([]);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [auto, animate] = useState(0),
    [present, zoom] = useState(false);
  const [other, pick] = useState(""),
    [progress, setProgress] = useState(""),
    [active, mark] = useState("");
  const [failures, log] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("st-errors") || "[]"),
  );
  const cancel = useRef(false);
  useEffect(() => {
    for (const file of ["rtl", "silicon", "pass-rtl", "pass-silicon"]) {
      fetch("/" + file + ".json")
        .then((x) => x.json())
        .then((a: R[]) => {
          const records = a.map((x) => ({
            ...validate(x),
            origin: "Bundled" as const,
          }));
          load((prev) => [...prev, ...records]);
        })
        .catch(() => warn("Saved " + file + " evidence unavailable"));
    }
    fetch("/api/bio")
      .then((x) => x.json())
      .then((x) => available(x.available))
      .catch(() => {});
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("st1", JSON.stringify(history));
      localStorage.setItem("st-errors", JSON.stringify(failures));
    } catch {
      warn("Local storage full. Export records before closing.");
    }
  }, [history, failures]);
  const all = [...history, ...bundle, initial];
  const matching = (s: string, w: string) =>
    all.filter((a) => a.slots === s && a.word === w);
  const lookup = (s: string, w: string, m: Mode) =>
    (m === "capture" || m === "saved"
      ? [...bundle, ...history].filter((a) => a.slots === s && a.word === w)
      : matching(s, w)
    ).find((a) =>
      m === "capture"
        ? a.source === "board"
        : m === "board"
          ? a.origin === "USB"
          : m === "saved"
            ? a.source === "rtl"
            : m === "live"
              ? a.origin === "Live"
              : a.source === m,
    );

  const design = (x: R) =>
    compare(
      x.source === "board" ? x : lookup(x.slots, x.word, "capture"),
      x.source === "rtl" ? x : lookup(x.slots, x.word, "saved"),
    );
  const prediction = predict(r.word, r.slots);
  const stats = check(r, contract);
  const compatible = [
    ...new Map(
      [r, ...matching(r.slots, r.word)]
        .filter(
          (a) => a.source === r.source && compare(a, r) !== "Inconclusive",
        )
        .map((a) => [a.id, a]),
    ).values(),
  ];
  const matches = (x: R, m: Mode) =>
    m === "capture"
      ? x.source === "board"
      : m === "board"
        ? x.origin === "USB"
        : m === "saved"
          ? x.source === "rtl"
          : m === "live"
            ? x.origin === "Live"
            : x.source === m;
  const valid = (() => {
    try {
      jobs(word);
      return true;
    } catch {
      return false;
    }
  })();
  const blocked =
    !valid ||
    busy ||
    (mode === "board" && !connected) ||
    (mode === "live" && !live);
  function open(x: R, p = 0, replay = false) {
    show(x);
    edit(x.slots);
    input(x.word);
    go(p);
    animate(replay ? Date.now() : 0);
    before(undefined);
    pick("");
    source(
      x.source === "rtl"
        ? x.origin === "Live" && live
          ? "live"
          : "saved"
        : x.source === "board" && !(connected && x.origin === "USB")
          ? "capture"
          : x.source,
    );
  }
  async function acquire(s: string, word: string, mode: Mode) {
    if (mode === "model") return predict(word, s);
    if (mode === "saved" || mode === "capture") {
      const a = lookup(s, word, mode);
      if (!a)
        throw Error(
          mode === "capture"
            ? "No saved Dabao run for this input and grouping. Connect a board or import a matching record."
            : "No saved RTL for this input and grouping. Import a record or use live RTL.",
        );
      return a;
    }
    if (mode === "board") return await link.run(word, s);
    const res = await fetch("/api/bio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word, slots: s }),
      signal: AbortSignal.timeout(30000),
    });
    const x = await res.json();
    if (!res.ok || x.word !== word || x.slots !== s || x.source !== "rtl")
      throw Error("Simulator failed · " + JSON.stringify(x));
    try {
      return validate({ ...x, origin: "Live" });
    } catch (e) {
      throw Error(String(e) + " · " + JSON.stringify(x));
    }
  }
  async function run(list: string[], fix = false, payload = word) {
    cancel.current = false;
    wait(true);
    warn("");
    setProgress("");
    before(undefined);
    let s = "",
      done = 0;
    try {
      for (s of list) {
        if (cancel.current) break;
        mark(s);
        const x = await acquire(s, payload, mode);
        if (
          mode === "board" &&
          live &&
          list.length === 1 &&
          !lookup(s, payload, "saved")
        ) {
          try {
            const ref = await acquire(s, payload, "live");
            save((a) => [ref, ...a].slice(0, 500));
          } catch (e) {
            warn("Board result saved. No matching RTL · " + String(e));
          }
        }
        if (mode !== "saved" && mode !== "capture")
          save((a) => [x, ...a].slice(0, 500));
        done++;
        if (list.length === 1) {
          show(x);
          chooseRepair("");
          edit(s);
          pick("");
          animate(Date.now());
          if (fix) before(r);
        } else {
          setProgress(done + " / " + list.length);
          await new Promise((ok) => setTimeout(ok, 20));
        }
      }
      if (cancel.current) setProgress("Stopped · " + done + " completed");
    } catch (e) {
      setProgress("Stopped at #" + num(s) + " · " + done + " completed");
      const reason = String(e);
      warn(reason);
      log((a) =>
        [
          JSON.stringify({
            timestamp: new Date(),
            mode,
            word: payload,
            slots: s,
            error: reason,
            raw: mode === "board" ? link.raw : undefined,
          }),
          ...a,
        ].slice(0, 50),
      );
      if (mode === "board") {
        await link.close();
        connect(false);
      }
    } finally {
      wait(false);
      mark("");
    }
  }
  async function usb() {
    setConnecting(true);
    wait(true);
    warn("");
    try {
      if (connected || bootloader) {
        await link.close();
        connect(false);
        setBootloader(false);
      } else {
        const state = await link.open(() => {
          connect(false);
          setBootloader(false);
          warn("USB disconnected");
        });
        setBootloader(state === "bootloader");
        connect(state === "ready");
        if (state === "ready") {
          source("board");
          return true;
        }
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "NotFoundError"))
        warn(
          e instanceof DOMException && e.name === "NetworkError"
            ? "Can’t open Dabao. Disconnect it in any other Chrome window first, then try again."
            : String(e),
        );
    } finally {
      setConnecting(false);
      wait(false);
    }
    return false;
  }
  const grid = schedules.map((s) => {
    const x = lookup(s, word, mode);
    return {
      s,
      x,
      state:
        active === s ? "Running" : x ? check(x, contract).verdict : "Pending",
    };
  });

  const chosen = lookup(slots, word, mode);
  const changed = r.slots !== slots || word !== r.word || !matches(r, mode);
  const options = repairs(r.slots);
  const choice = options.find((a) => a.slots === repairChoice) ?? options[0];
  const conflicts = groups(r.slots).filter((g) => g.length > 1);
  const concealed = output(r) === r.word && stats.duplicates > 0;
  const demo = (payload: string, s: string) => {
    input(payload);
    edit(s);
    select(contracts[0]);
    void run([s], false, payload);
  };
  const panel = (x: R) => (
    <div className="metrics">
      {[
        ["Cards read", check(x, contract).unique + " / 4"],
        ["Duplicates", check(x, contract).duplicates],
        ["Unclaimed", check(x, contract).missing.length],
        ["FIFO left", letters(x.tail) || "Empty"],
        [contract, check(x, contract).verdict],
        [
          "RTL vs model",
          compare(
            x.source === "rtl" ? x : lookup(x.slots, x.word, "saved"),
            predict(x.word, x.slots),
          ),
        ],
        ["Silicon vs RTL", design(x)],
      ].map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong
            className={
              ["Pass", "Fail", "Inconclusive"].includes(String(v))
                ? String(v)
                : undefined
            }
          >
            {v}
          </strong>
        </div>
      ))}
    </div>
  );
  const compareList = (x: R) => (
    <div className="comparison">
      {[
        predict(x.word, x.slots),
        x.source === "rtl" ? x : lookup(x.slots, x.word, "saved"),
        x.source === "board" ? x : lookup(x.slots, x.word, "capture"),
      ].map((a, i) => (
        <div key={i}>
          <b>{["Reference model", "RTL simulation", "Physical Dabao"][i]}</b>{" "}
          {a ? (
            <>
              <code>
                {output(a)} · F0 {a.after} · {letters(a.tail) || "∅"}
              </code>{" "}
              {a.origin}{" "}
              <button disabled={busy} onClick={() => open(a, 2)}>
                Inspect
              </button>
            </>
          ) : (
            "No evidence"
          )}
        </div>
      ))}
    </div>
  );
  const wordField = (
    <label>
      Input letters
      <input
        disabled={busy}
        value={word}
        aria-invalid={!valid}
        onChange={(e) => input(e.target.value)}
        spellCheck={false}
      />
      {!valid && <span className="Fail">Enter four printable characters</span>}
    </label>
  );
  const runButton = (
    <button
      className="primary"
      disabled={blocked}
      onClick={() => {
        run([slots]);
      }}
    >
      <Play fill="currentColor" />
      {busy && !connecting
        ? "Working…"
        : mode === "capture"
          ? "Replay saved Dabao"
          : mode === "saved"
            ? "Replay saved RTL"
            : "Run experiment"}
    </button>
  );
  return (
    <div
      className={
        (page === 6 ? "home" : "toolsPage") + (present ? " present" : "")
      }
    >
      <header>
        <div className="bar">
          <button
            className="brand"
            aria-label="Dabao Processor Lab home"
            disabled={busy}
            onClick={() => {
              go(6);
              warn("");
              window.scrollTo(0, 0);
            }}
          >
            <img src="/symbol.svg" alt="" />
            Dabao Processor Lab
          </button>
          <nav>
            {(page === 6 ? [6, 8, 7, 5, 0] : [6, 8, 7, 0, 4, 1, 5, 2, 3]).map(
              (i) => (
                <button
                  disabled={busy}
                  key={i}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => {
                    setProgress("");
                    if (i === 4 || i === 5) {
                      if (
                        page === 6 ||
                        mode === "model" ||
                        (i === 5 && mode !== "board")
                      )
                        source(connected ? "board" : "capture");
                    }
                    if (i === 0 && page === 6)
                      source(connected ? "board" : "model");
                    go(i);
                    window.scrollTo(0, 0);
                    warn("");
                  }}
                >
                  {page === 6 && i === 5
                    ? "Hardware report"
                    : page === 6 && i === 0
                      ? "All tools"
                      : i === 6 && page !== 6
                        ? "Demo"
                        : pages[i]}
                </button>
              ),
            )}
          </nav>
          <div className="row right">
            {page !== 6 && page !== 7 && page !== 8 && (
              <select
                disabled={busy}
                aria-label="Execution source"
                value={mode}
                onChange={(e) => {
                  source(e.target.value as Mode);
                  warn("");
                  setProgress("");
                }}
              >
                {Object.entries(sources).map(([k, v]) => (
                  <option
                    key={k}
                    value={k}
                    disabled={
                      (k === "live" && !live) ||
                      (page === 4 && k === "model") ||
                      (page === 5 && !["capture", "board"].includes(k))
                    }
                  >
                    {v}
                  </option>
                ))}
              </select>
            )}
            <small className={connected ? "attached" : ""}>
              {connected
                ? "Dabao connected"
                : bootloader
                  ? "Dabao · bootloader"
                  : connecting
                    ? "Selecting port…"
                    : "Dabao disconnected"}
            </small>
            <button disabled={busy} onClick={() => void usb()}>
              <Usb />
              {connected || bootloader ? "Disconnect" : "Connect Dabao"}
            </button>
            <button
              aria-label="Presentation mode"
              aria-pressed={present}
              onClick={() => zoom(!present)}
            >
              {present ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
        </div>
      </header>
      <main>
        {error && (
          <div className="warning" role="alert">
            {error} <button onClick={() => warn("")}>Dismiss</button>
          </div>
        )}
        {bootloader && (
          <div role="status" className="warning">
            Dabao is waiting in its bootloader. If Dabao Processor Lab is
            already installed, start it and reconnect to the new USB port.{" "}
            <button
              disabled={busy}
              onClick={async () => {
                if (
                  !confirm(
                    "Start the installed application? Only continue if you installed Dabao Processor Lab on this board. Starting an unknown developer image can permanently erase factory secrets.",
                  )
                )
                  return;
                wait(true);
                try {
                  await link.bootInstalled();
                  warn(
                    "Boot requested. Wait for USB to reappear, then select Connect Dabao and choose the application port.",
                  );
                } catch (e) {
                  warn(String(e));
                } finally {
                  setBootloader(false);
                  wait(false);
                }
              }}
            >
              Start installed app
            </button>{" "}
            <button disabled={busy} onClick={() => go(3)}>
              Setup guide
            </button>
          </div>
        )}
        {page !== 6 &&
          page !== 7 &&
          page !== 8 &&
          mode === "board" &&
          !connected &&
          !bootloader && (
            <div className="warning">
              Connect Dabao in this window to run on the board.{" "}
              {(page === 0 || page === 1) && (
                <button
                  disabled={busy}
                  onClick={() => {
                    source("model");
                    setProgress("");
                    warn("");
                  }}
                >
                  Use browser model
                </button>
              )}{" "}
              <button
                disabled={busy}
                onClick={() => {
                  source("capture");
                  if (page < 2 && word !== "PASS" && word !== "BOAT")
                    input("BOAT");
                  setProgress("");
                  warn("");
                }}
              >
                {page < 2 && word !== "PASS" && word !== "BOAT"
                  ? "Show saved BOAT"
                  : "Use saved results"}
              </button>
            </div>
          )}
        {page === 0 && (
          <>
            <div className="title">
              <div>
                <small className="eyebrow">
                  BAOCHIP-1X　/　BIO　/　SHARED FIFO
                </small>
                <h1>
                  {r.word === "PASS" &&
                  output(r) === "PASS" &&
                  contract === contracts[0]
                    ? concealed
                      ? "Why did PASS fail?"
                      : "PASS · All four cards read"
                    : r.word !== output(r) || stats.duplicates
                      ? "How did " + r.word + " become " + output(r) + "?"
                      : r.word + " · All four cards read"}
                </h1>
                <p>
                  {concealed
                    ? "The letters match, but two cores took the same card. Compare the numbers under each letter."
                    : "Four cores share one queue. If two read together, both can take the same card."}
                </p>
              </div>
              <div className="row">
                <button
                  className="example"
                  disabled={busy || (mode === "board" && !connected)}
                  onClick={() =>
                    r.word === "PASS"
                      ? demo("BOAT", "0102")
                      : demo("PASS", "0122")
                  }
                >
                  {r.word === "PASS" ? "Try BOAT → BOBA" : "Try hidden PASS"}
                </button>
                <button disabled={busy} onClick={() => open(r, 2)}>
                  View evidence <ArrowRight />
                </button>
                <button
                  aria-label="Export experiment"
                  onClick={() => download([r])}
                >
                  <Download />
                </button>
              </div>
            </div>
            <div className="work">
              <fieldset disabled={busy}>
                <div className="row">
                  <h2>Experiment</h2>
                  <button
                    className="bare right"
                    onClick={() => {
                      input("BOAT");
                      edit("0102");
                      if (mode === "model") open(initial);
                      chooseRepair("");
                      select(contracts[0]);
                      warn("");
                      before(undefined);
                    }}
                  >
                    <RotateCcw /> Reset
                  </button>
                </div>
                {wordField}
                <label>
                  Read schedule · same column = together
                  <select
                    value={slots in presets ? slots : ""}
                    onChange={(e) => {
                      edit(e.target.value);
                      if (e.target.value === "0122") input("PASS");
                      if (e.target.value === "0102") input("BOAT");
                    }}
                  >
                    {Object.entries(presets).map(([s, v]) => (
                      <option value={s} key={s}>
                        {v}
                      </option>
                    ))}
                    <option value="" disabled>
                      Custom
                    </option>
                  </select>
                </label>
                <div className="matrix">
                  <small>Core</small>
                  {cores.map((i) => (
                    <button
                      className="move"
                      key={i}
                      disabled={!i || i >= count(slots)}
                      aria-label={"Move group " + (i + 1) + " earlier"}
                      onClick={() =>
                        edit(
                          [...slots]
                            .map((v) =>
                              +v === i ? i - 1 : +v === i - 1 ? i : v,
                            )
                            .join(""),
                        )
                      }
                    >
                      {i > 0 && i < count(slots) && <ChevronLeft />}0{i + 1}
                    </button>
                  ))}
                  {cores.map((c) => (
                    <div className="laneRow" key={c}>
                      <span>
                        <i style={{ background: colors[c] }} />
                        BIO {c}
                      </span>
                      {cores.map((i) => (
                        <button
                          key={i}
                          aria-label={"Core " + c + " group " + (i + 1)}
                          aria-pressed={+slots[c] === i}
                          onClick={() => {
                            const a = [...slots].map(Number);
                            a[c] = i;
                            edit(canonical(a));
                          }}
                        >
                          <span
                            style={{
                              background:
                                +slots[c] === i ? colors[c] : undefined,
                            }}
                          />
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
                <label>
                  Application contract
                  <select
                    value={contract}
                    onChange={(e) => select(e.target.value)}
                  >
                    {contracts.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {runButton}
              </fieldset>
              <div className="screen">
                {busy && !connecting && (
                  <div className="notice" role="status">
                    Acquiring · previous observation
                  </div>
                )}
                {!busy && changed && (
                  <div className="notice">
                    Settings changed · showing previous result
                  </div>
                )}
                <Scope key={key(r) + auto} r={r} auto={!!auto} />
              </div>
            </div>
            <section className="readout" aria-live="polite">
              {panel(r)}
              <div className="response">
                <div>
                  {previous && (
                    <b>
                      Before {output(previous)} ·{" "}
                      {check(previous, contract).unique} unique ·{" "}
                      {check(previous, contract).duplicates} duplicate ·{" "}
                      {previous.after} left　→　After {output(r)} ·{" "}
                      {stats.unique} unique · {stats.duplicates} duplicate ·{" "}
                      {r.after} left
                    </b>
                  )}
                  <div>
                    {concealed && (
                      <strong className="Fail">
                        Letters match. One ID repeats.{" "}
                      </strong>
                    )}
                    {explain(r)}
                    {previous &&
                      r.word !== output(r) &&
                      stats.unique === 4 &&
                      " Letters are shown in core order."}
                  </div>
                </div>
                {stats.verdict === "Fail" && contract === contracts[0] && (
                  <div className="row fix">
                    <select
                      aria-label="Repair order"
                      value={
                        repairChoice === "numeric" ? "numeric" : choice.slots
                      }
                      disabled={blocked || changed}
                      onChange={(e) => chooseRepair(e.target.value)}
                    >
                      {options.map((o, i) => (
                        <option key={o.slots} value={o.slots}>
                          {i === 0 ? "Keep order" : "Alternative"} ·{" "}
                          {groupText(o.slots)}
                        </option>
                      ))}
                      {!options.some((o) => o.slots === "0123") && (
                        <option value="numeric">
                          Core order · 0 → 1 → 2 → 3
                        </option>
                      )}
                    </select>
                    <button
                      className="black"
                      disabled={blocked || changed}
                      onClick={() =>
                        run(
                          [repairChoice === "numeric" ? "0123" : choice.slots],
                          true,
                        )
                      }
                    >
                      Read one at a time <ArrowRight />
                    </button>
                  </div>
                )}
                {stats.verdict === "Pass" && (
                  <span className="Pass row">
                    <Check /> Contract satisfied
                  </span>
                )}
              </div>
            </section>
            {contract === contracts[0] &&
              !changed &&
              (previous || conflicts.length > 0) && (
                <section className="repair paper">
                  {previous ? (
                    <>
                      <h2>
                        Repair checked · {r.origin} · Board vs RTL {design(r)}
                      </h2>
                      <p>
                        Read groups changed from{" "}
                        <code>{groupText(previous.slots)}</code> to{" "}
                        <code>{groupText(r.slots)}</code>. Output is listed by
                        core number.{" "}
                        {stats.unique === 4
                          ? "Each card was read once."
                          : "A card was still read more than once."}
                      </p>
                      <button onClick={() => download([previous, r])}>
                        Export both runs
                      </button>
                    </>
                  ) : (
                    <>
                      <h2>Repair the schedule</h2>
                      <p>
                        {conflicts
                          .map((g) => "Cores " + g.join(" + "))
                          .join(" and ")}{" "}
                        read together. {options.length} fixes keep earlier
                        readers first.
                      </p>
                    </>
                  )}
                  <div className="moves">
                    {cores.map((c) => {
                      const a = +(previous ?? r).slots[c] + 1,
                        b =
                          +(
                            previous
                              ? r.slots
                              : repairChoice === "numeric"
                                ? "0123"
                                : choice.slots
                          )[c] + 1;
                      return (
                        <span key={c} className={a === b ? "" : "moved"}>
                          BIO {c} · Group {a}
                          {a === b ? " unchanged" : " → " + b}
                        </span>
                      );
                    })}
                  </div>
                </section>
              )}
          </>
        )}
        {page === 1 && (
          <Explorer
            grid={grid}
            chosen={chosen}
            word={word}
            slots={slots}
            changeWord={(w) => {
              input(w);
              setProgress("");
              warn("");
            }}
            edit={edit}
            contract={contract}
            select={select}
            mode={mode}
            sourceName={sources[mode]}
            busy={busy}
            blocked={blocked}
            valid={valid}
            progress={progress}
            cancel={() => {
              cancel.current = true;
            }}
            run={(list) => {
              void run(list);
            }}
            exportRows={(rows) => download(rows)}
            design={design}
            inspect={(item) => (
              <>
                {compareList(item)}
                {chosen && (
                  <>
                    {panel(chosen)}
                    <details>
                      <summary>Raw observation</summary>
                      <pre>{JSON.stringify(chosen, null, 2)}</pre>
                    </details>
                  </>
                )}
              </>
            )}
            open={() => {
              if (chosen) open(chosen);
              else if (mode === "model") open(predict(word, slots));
              else go(0);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {page === 2 && (
          <>
            <small className="eyebrow">EVIDENCE / {caption(r)}</small>
            <h1>
              {r.word} → {output(r)}　#{num(r.slots)}
            </h1>
            <div className="row controls">
              <label>
                Observation
                <select
                  value={key(r)}
                  onChange={(e) =>
                    open(
                      all.find((a) => key(a) === e.target.value)!,
                      2,
                    )
                  }
                >
                  {[r, ...all.filter((a) => key(a) !== key(r))].map((a, i) => (
                    <option value={key(a)} key={i}>
                      {caption(a)} · {a.word} · #{num(a.slots)} ·{" "}
                      {a.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={() => open(r, 0, true)}>
                Replay observation
              </button>
              <button onClick={() => download([r])}>Download JSON</button>
              <button onClick={() => download([r], true)}>Export CSV</button>
              <button
                onClick={async (e) => {
                  const b = e.currentTarget;
                  try {
                    await navigator.clipboard.writeText(
                      JSON.stringify(r, null, 2),
                    );
                    b.textContent = "Copied";
                    setTimeout(() => (b.textContent = "Copy JSON"), 1300);
                  } catch {
                    warn("Clipboard unavailable");
                  }
                }}
              >
                Copy JSON
              </button>
              <label className="file">
                Import experiment
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    try {
                      if (f.size > 5000000) throw Error("File exceeds 5 MB");
                      const data = JSON.parse(await f.text()),
                        a: R[] = (Array.isArray(data) ? data : [data]).map(
                          (x) => ({ ...validate(x), origin: "Imported" }),
                        );
                      if (!a.length || a.length > 500)
                        throw Error("Expected 1–500 records");
                      save((h) => [...a, ...h].slice(0, 500));
                      open(a[0], 2);
                      warn("");
                    } catch (err) {
                      warn(String(err));
                      log((l) => [String(err) + " · " + f.name, ...l]);
                    }
                  }}
                />
              </label>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm("Clear local history and failed attempts?")) {
                    save([]);
                    log([]);
                    open(initial, 2);
                  }
                }}
              >
                Clear history
              </button>
            </div>
            <section className="paper">
              {panel(r)}
              <p>
                {explain(r)} Requested groups　{groupText(r.slots)}
              </p>
              {compareList(r)}
              <div className="row controls">
                <label>
                  Compare with
                  <select value={other} onChange={(e) => pick(e.target.value)}>
                    <option value="">Choose record</option>
                    {all
                      .filter((a) => key(a) !== key(r))
                      .map((a, i) => (
                        <option key={i} value={key(a)}>
                          {caption(a)} · {a.word} · #{num(a.slots)} ·{" "}
                          {a.id.slice(0, 8)}
                        </option>
                      ))}
                  </select>
                </label>
                {other && (
                  <b>
                    {compare(
                      r,
                      all.find((a) => key(a) === other),
                    )}
                  </b>
                )}
                <span>Model vs selected　{compare(r, prediction)}</span>
              </div>
              {r.edges && (
                <>
                  <h3>Captured RTL edges · {r.origin}</h3>
                  <p>
                    Before each rising aclk edge, the trace shows the FIFO head,
                    queue depth and enabled BIO read requests. A host drain
                    collects leftovers.
                  </p>
                  <table>
                    <thead>
                      <tr>
                        <th>Edge</th>
                        <th>Readers</th>
                        <th>Head</th>
                        <th>Level</th>
                        <th>Read enable</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.edges.map((e, i) => (
                        <tr key={i}>
                          <td>{e.edge}</td>
                          <td>
                            {e.cores.length
                              ? "BIO " + e.cores.join(" + ")
                              : "Host drain"}
                          </td>
                          <td>
                            {letters([e.head])} · #0{e.head >>> 21}
                          </td>
                          <td>{e.level}</td>
                          <td>{e.readEnable}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              {compatible.length > 1 && (
                <>
                  <h3>
                    Repeatability · {compatible.length} distinct record IDs
                  </h3>
                  <p>
                    {compatible.filter((a) => compare(r, a) === "Pass").length}{" "}
                    match this observation across compatible{" "}
                    {r.source === "rtl" ? "RTL" : sources[r.source]} records,
                    including the selected record.{" "}
                    {compatible.filter((a) => a.origin === "Imported").length}{" "}
                    imported.
                  </p>
                </>
              )}
              <details>
                <summary>Raw observation</summary>
                <pre>{JSON.stringify(r, null, 2)}</pre>
              </details>
              {failures.length > 0 && (
                <details>
                  <summary>Failed attempts ({failures.length})</summary>
                  {failures.map((f, i) => (
                    <pre key={i}>{f}</pre>
                  ))}
                </details>
              )}
            </section>
          </>
        )}
        {page === 3 && <Guide />}
        {page === 8 && (
          <Apps
            connected={connected}
            link={link}
            busy={busy}
            wait={wait}
            live={live}
          />
        )}
        <Discovery
          visible={page === 7}
          connected={connected}
          link={link}
          busy={busy}
          wait={wait}
          live={live}
        />
        <Labs
          demo={{
            connectBoard: usb,
            useBoard: () => {
              source("board");
              warn("");
            },
            bootloader,
            live,
            remember: (x) => {
              save((rows) => [x, ...rows].slice(0, 500));
              if (x.source === "board") {
                show(x);
                input(x.word);
                edit(x.slots);
                before(undefined);
                chooseRepair("");
                pick("");
                select(contracts[0]);
              }
            },
            simulate: (w, s) => acquire(s, w, "live"),
          }}
          report={() => {
            source(connected ? "board" : "capture");
            go(5);
            window.scrollTo(0, 0);
          }}
          page={page}
          link={link}
          mode={mode}
          connected={connected}
          busy={busy}
          wait={wait}
          warn={warn}
          lost={() => {
            connect(false);
            void link.close();
          }}
        />
      </main>
    </div>
  );
}
function Guide() {
  return (
    <article>
      <h1>Quick guide</h1>
      <p>
        Four processors read from one shared queue. Each card shows a letter and
        its position in the queue. Follow the numbers to see which card each
        processor read.
      </p>
      <details>
        <summary>Run your own test</summary>
        <p>
          Connect a board running Dabao Processor Lab in one Chrome window.
          Enter any four letters or leave PASS in place. Choose Run live test
          and select Dabao USB Serial – Dabao CDC. The last two processors read
          at the same time. Click Separate the readers to try again.
        </p>
        <p>
          After reset, if you see the bootloader and you know Dabao Processor
          Lab is installed, start the installed app and reconnect to its new
          port. See docs/hardware-setup.md before installing anything. First
          developer boot can permanently erase secrets.
        </p>
      </details>
      <details>
        <summary>Why can PASS be wrong?</summary>
        <p>
          The last two readers can both get S #03, leaving S #04 in the queue.
          The letters look right. The numbers reveal a duplicate.
        </p>
      </details>
      <details>
        <summary>What are the 75 timings?</summary>
        <p>
          Four readers can go together or take turns in 75 different ways. In
          Explorer pick a timing to see who gets each letter. In Workbench each
          column is a turn. Readers in the same column go together.
        </p>
      </details>
      <details>
        <summary>What counts as a pass?</summary>
        <p>
          Exactly once means each card reaches one reader. Broadcast means every
          reader gets the first card. Observe only skips the rule. The
          simulation can match the chip even when a card is missed.
        </p>
      </details>
      <details>
        <summary>Which results are live?</summary>
        <p>
          Physical Dabao runs on your board. Saved results replay an earlier
          run. The reference model predicts the answer in the browser. RTL runs
          the circuit design in software. Only the simulator provides clock
          edges. The animation shows the order of events.
        </p>
      </details>
      <details>
        <summary>What about writers?</summary>
        <p>
          Each processor sends a number. Their check-ins show how many finished.
          The queue shows how many messages arrived.
        </p>
      </details>
      <details>
        <summary>How do I check a report?</summary>
        <p>
          Stress lab compares the board with saved circuit simulations. Download
          Full JSON and open it with Check file. The browser reproduces the
          board’s fingerprint and checks the recorded results.
        </p>
      </details>
      <a href="https://baochip.github.io/baochip-1x/ch02-00-bio-overview.html">
        BIO architecture
      </a>
      　<a href="https://github.com/baochip/bio-sim">Official simulator</a>
    </article>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
