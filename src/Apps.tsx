import { useRef, useState } from "react";
import {
  Thermometer,
  Code2,
  Radio,
  Eraser,
  Package,
  Fingerprint,
  Download,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  compile,
  examples,
  execute,
  inspectTrial,
  modes,
  mnemonics,
  repair,
  request,
  validate,
  predictProgram,
  type Program,
  type Observation,
  type Trial,
  type Pair,
} from "./program";
import { memo, mutate, packet, signature, verifyRequest } from "./memo";
import { hex, type Link } from "./serial";
import "./apps.css";

type Props = {
  link: Link;
  connected: boolean;
  busy: boolean;
  wait: (value: boolean) => void;
  live: boolean;
  offline?: boolean;
};
type Row = Awaited<ReturnType<typeof inspectTrial>>;
type Signed = Awaited<ReturnType<typeof signature>> & {
  value: string;
  usb?: Pair;
};
type Report = {
  origin: string;
  time: string;
  source: string;
  rows: Row[];
  signatures: Signed[];
  sweep?: boolean;
};
function Sweep({
  rows,
  cold,
  choose,
}: {
  rows: Row[];
  cold: boolean;
  choose: (s: string) => void;
}) {
  const data = rows.map((t) => {
    const actual = t.board ?? t.model,
      ideal = predictProgram(repair(t.program));
    const loss = t.program.mode
      ? ((actual.events ^ ideal.events) >>> 0).toString(2).replaceAll("0", "")
          .length
      : 4 - actual.fifo.length;
    return { offsets: t.program.offsets, loss, agrees: t.agrees };
  });
  const lost = data.filter((d) => d.loss > 0).length;
  return (
    <div className="sweepMap">
      <h2>
        {lost} of {rows.length} schedules lost{" "}
        {cold ? "alerts" : rows[0].program.mode ? "event bits" : "packets"}
      </h2>
      <p>
        {data.filter((d) => !d.agrees).length} model mismatches.{" "}
        {cold &&
          data.filter((d) => d.loss > 1).length +
            " schedules lost multiple alerts. "}
        Choose a square to load its four write slots.
      </p>
      <div>
        {data.map((d) => (
          <button
            key={d.offsets}
            title={d.offsets + " · " + d.loss + " missing"}
            aria-label={"Slots " + d.offsets + " missing " + d.loss}
            className={!d.agrees ? "diff" : d.loss ? "missing" : ""}
            onClick={() => choose(d.offsets)}
          />
        ))}
      </div>
      <p>
        Green delivers the full result. Orange loses data. Purple differs from
        the model. Rows encode cores 0 and 1, columns encode cores 2 and 3. Each
        axis runs from 00 to 33 in base four.
      </p>
    </div>
  );
}
const icons = [Thermometer, Package, Radio, Eraser, Code2, Fingerprint];
const descriptions = [
  "Four crates report temperatures together. Can the shared event register preserve every alert above 8.0 °C? Try your own readings or import a row of four values.",
  "Pack a reading and a two-bit channel ID into each FIFO word. Compare what reaches the logger when four channels finish together.",
  "Each BIO core raises a different flag. Watch which bits survive simultaneous writes to x28.",
  "Start with all 24 software events set. Each core clears its own bit through x29.",
  "Write a short RV32I program. Each core runs it once, then writes x4 at its assigned slot. The second run separates the writes in stable order.",
  "Check the signature on a public, single-signer legacy transaction. Try a signed test memo and a copy with one changed bit. No wallet, network request to Solana or transfer.",
];
const fmt = (n: number) => "0x" + hex(n).slice(2);
function output(p: Program, o: Observation) {
  return p.mode ? fmt(o.events) : o.fifo.join(" · ") || "Empty";
}
function Result({ t, index, cold }: { t: Row; index: number; cold: boolean }) {
  const { program: p, board, model, rtl } = t;
  const data = board ?? rtl ?? model;
  const alerts = execute(p).reduce((a, b) => a | b, 0);
  const mismatch = rtl && rtl.events !== rtl.status;
  const rtlSource = p.mode ? "RTL latch" : "RTL FIFO";
  return (
    <section className="reading">
      <div className="readingHead">
        <span>
          {index ? "Separated" : "Requested"} · {p.offsets}
        </span>
        <span className={!t.agrees ? "attention" : ""}>
          {!t.agrees
            ? "Mismatch"
            : board || rtl
              ? "Model matches " +
                (board && rtl
                  ? "USB + " + rtlSource
                  : board
                    ? "USB"
                    : rtlSource)
              : "Prediction"}
        </span>
      </div>
      {cold ? (
        <>
          <h3>
            {(data.events & alerts).toString(2).replaceAll("0", "").length} of{" "}
            {alerts.toString(2).replaceAll("0", "").length} alerts received
          </h3>
          <div className="crates">
            {p.inputs.map((v, i) => {
              const flag = 1 << i,
                high = alerts & flag,
                seen = data.events & flag;
              return (
                <div
                  key={i}
                  className={high && !seen ? "lost" : seen ? "seen" : ""}
                >
                  Crate {i + 1}
                  <b>{(v / 10).toFixed(1)}°</b>
                  {high
                    ? seen
                      ? "Alert"
                      : "Missed"
                    : seen
                      ? "Unexpected"
                      : "In range"}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <h3>
          {p.mode
            ? "Event mask " + fmt(data.events)
            : data.fifo.length + " of 4 packets received"}
        </h3>
      )}
      <dl>
        <dt>Reference</dt>
        <dd>{output(p, model)}</dd>
        {board && (
          <>
            <dt>Dabao USB</dt>
            <dd>{output(p, board)}</dd>
          </>
        )}
        {rtl && (
          <>
            <dt>BIO-sim {p.mode ? "latch" : "FIFO"}</dt>
            <dd>{output(p, rtl)}</dd>
            {!!p.mode && (
              <>
                <dt>RTL status read</dt>
                <dd className={mismatch ? "attention" : ""}>
                  {fmt(rtl.status)}
                </dd>
              </>
            )}
          </>
        )}
      </dl>
      {mismatch && (
        <p className="attention">
          Simulator status differs from its internal latch. The comparison uses
          the latch. Both readings are in the export.
        </p>
      )}
    </section>
  );
}
export function Apps({ link, connected, busy, wait, live, offline }: Props) {
  const [index, select] = useState(0),
    [source, edit] = useState(examples[0].source),
    [mode, setMode] = useState(1),
    [inputs, setInputs] = useState(["6.5", "9.1", "7.3", "10.8"]),
    [offsets, setOffsets] = useState("0000"),
    [value, setValue] = useState(memo);
  const [report, show] = useState<Report>(),
    [error, warn] = useState(""),
    [status, progress] = useState("");
  const stop = useRef(false);
  const sol = index === 5,
    cold = index === 0 && source === examples[0].source && mode === 1;
  function reset() {
    show(undefined);
    warn("");
    progress("");
  }
  function choose(i: number) {
    reset();
    select(i);
    setValue(memo);
    setOffsets("0000");
    const e = examples[i] || examples[0];
    edit(e.source);
    setMode(e.mode);
    setInputs(e.inputs.map((n) => String(i === 0 ? n / 10 : n)));
  }
  let p: Program | undefined,
    issue = "";
  try {
    if (sol) packet(value);
    else
      p = validate({
        mode,
        offsets,
        inputs: inputs.map((s) =>
          s.trim() ? Number(s) * (index === 0 ? 10 : 1) : NaN,
        ),
        words: compile(source),
      });
  } catch (e) {
    issue = (e as Error).message;
  }
  async function run(saved = false, sweep = false) {
    reset();
    wait(true);
    stop.current = false;
    const result: Report = {
      time: new Date().toISOString(),
      origin: saved
        ? sol
          ? "Recorded USB + WebCrypto"
          : "Recorded USB + BIO-sim"
        : sol
          ? connected
            ? "Live USB + WebCrypto"
            : "WebCrypto only"
          : [connected ? "Live USB" : "", live ? "Local BIO-sim" : ""]
              .filter(Boolean)
              .join(" + ") || "Model only",
      source: sol ? "Ed25519" : source,
      rows: [],
      signatures: [],
    };
    try {
      const bundle:
        | { timestamp: string; trials: Trial[]; signatures: Signed[] }
        | undefined = saved
        ? offline
          ? JSON.parse(document.getElementById("programs")!.textContent!)
          : await (await fetch("/programs.json")).json()
        : undefined;
      if (bundle) result.time = bundle.timestamp;
      async function send(q: string) {
        return { request: q, reply: await link.exchange(q) };
      }
      if (p && sweep) {
        result.sweep = true;
        result.origin = connected ? "Live USB + model" : "Model only";
        for (let i = 0; i < 256 && !stop.current; i++) {
          const program = { ...p, offsets: i.toString(4).padStart(4, "0") };
          progress("Sweeping " + (i + 1) + " / 256");
          const usb = connected ? await send(request(program)) : undefined;
          result.rows.push(await inspectTrial({ program, usb }));
        }
      } else if (sol) {
        for (const v of value === memo ? [memo, mutate(memo)] : [value]) {
          progress("Checking signature…");
          const usb = bundle
            ? bundle.signatures.find((x) => x.value === v)?.usb
            : connected
              ? await send(verifyRequest(packet(v)))
              : undefined;
          if (saved && !usb) throw Error("No matching recording.");
          result.signatures.push({
            value: v,
            usb,
            ...(await signature(v, usb)),
          });
        }
      } else if (p) {
        for (const program of [p, repair(p)]) {
          progress(
            result.rows.length
              ? "Checking separated writes…"
              : "Checking requested timing…",
          );
          const t: Trial = { program };
          if (bundle) {
            const entry = bundle.trials.find(
              (x) =>
                request(x.program, "00000000") === request(program, "00000000"),
            );
            if (!entry?.usb || !entry.rtl)
              throw Error("No matching recording. Restore the example first.");
            t.usb = entry.usb;
            t.rtl = entry.rtl;
          } else {
            if (connected) t.usb = await send(request(program));
            if (live) {
              const response = await fetch("/api/bio", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ kind: "kernel", program }),
              });
              if (!response.ok)
                throw Error(
                  "Local BIO-sim failed. Check kernel.bin, the simulator revision and fst2vcd.",
                );
              t.rtl = await response.json();
            }
          }
          result.rows.push(await inspectTrial(t));
        }
      }
      show(result);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      progress("");
      wait(false);
    }
  }
  const saved = sol
    ? value === memo
    : p &&
      offsets === "0000" &&
      source === examples[index].source &&
      mode === examples[index].mode &&
      p.inputs.join() === examples[index].inputs.join();
  const label = connected
    ? "Run on Dabao"
    : sol
      ? "Verify in browser"
      : live
        ? "Run BIO-sim"
        : "Run model";
  return (
    <div className="apps">
      <div className="appTitle">
        <h1>Chip apps</h1>
        <span>
          {connected ? "USB connected" : "USB offline"} ·{" "}
          {sol ? "WebCrypto" : live ? "BIO-sim available" : "Browser model"}
        </span>
      </div>
      <div className="appTabs">
        {icons.map((Icon, i) => (
          <button
            key={i}
            disabled={busy}
            aria-pressed={index === i}
            onClick={() => choose(i)}
          >
            <Icon />
            {examples[i]?.name ?? "Solana memo"}
          </button>
        ))}
      </div>
      <div className="appGrid">
        <section className="appEditor">
          <div className="appTitle">
            <h2>{examples[index]?.name ?? "Solana memo"}</h2>
            <button disabled={busy} onClick={() => choose(index)}>
              <RotateCcw />
              Restore
            </button>
          </div>
          <p>{descriptions[index]}</p>
          <fieldset disabled={busy}>
            {sol ? (
              <>
                <label>
                  Public signed packet · Base64
                  <textarea
                    rows={6}
                    spellCheck={false}
                    value={value}
                    onChange={(e) => {
                      reset();
                      setValue(e.target.value);
                    }}
                  />
                </label>
                <p>
                  Never enter a seed or private key. The sample uses a zero
                  blockhash and an ephemeral signer. Signature checks alone
                  cannot establish settlement, network validity or signer
                  identity.
                </p>
              </>
            ) : (
              <>
                <div className="appTitle">
                  <b>
                    {index === 0
                      ? "Sample temperatures · °C"
                      : "Unsigned 16-bit samples"}
                  </b>
                  {index === 0 && (
                    <label className="csvUpload">
                      Import CSV
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (!f) return;
                          reset();
                          if (f.size > 256) {
                            warn("Choose one row of four temperatures.");
                            return;
                          }
                          const fields = (await f.text())
                            .trim()
                            .split(",")
                            .map((x) => x.trim());
                          if (
                            fields.length !== 4 ||
                            fields.some((x) => !/^\d+(\.\d)?$/.test(x))
                          )
                            warn("Use one row, for example 6.5,9.1,7.3,10.8");
                          else setInputs(fields);
                        }}
                      />
                    </label>
                  )}
                </div>
                <div className="appInputs">
                  {inputs.map((s, i) => (
                    <label key={i}>
                      Core {i}
                      <input
                        type="number"
                        step={index === 0 ? 0.1 : 1}
                        value={s}
                        onChange={(e) => {
                          reset();
                          setInputs(
                            inputs.map((v, j) =>
                              j === i ? e.target.value : v,
                            ),
                          );
                        }}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  BIO assembly
                  <textarea
                    rows={Math.max(4, source.split("\n").length)}
                    value={source}
                    spellCheck={false}
                    onChange={(e) => {
                      reset();
                      edit(e.target.value);
                    }}
                  />
                </label>
                <div className="appFields">
                  <label>
                    Output
                    <select
                      value={mode}
                      onChange={(e) => {
                        reset();
                        setMode(Number(e.target.value));
                      }}
                    >
                      {modes.map((m, i) => (
                        <option value={i} key={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Slots · cores 0–3
                    <input
                      maxLength={4}
                      value={offsets}
                      onChange={(e) => {
                        reset();
                        setOffsets(e.target.value);
                      }}
                    />
                  </label>
                </div>
                <details open={index === 4}>
                  <summary>Instruction guide &amp; machine words</summary>
                  <p>
                    Use 1–12 instructions or eight hex digits per line. Read x0
                    (zero), x1 (core ID) and x4–x9. Write x4–x9. x4 holds the
                    input and result. x5–x9 start at zero. Each slot is an
                    instruction delay from 0 to 3.
                  </p>
                  <code>{mnemonics.join(" · ")}</code>
                  {p && (
                    <p>
                      Encoded · <code>{p.words.map(hex).join(" ")}</code>
                    </p>
                  )}
                </details>
              </>
            )}
          </fieldset>
          {(error || issue) && (
            <p role="alert" className="attention">
              {error || issue}
            </p>
          )}
          <div className="appActions">
            <button
              className="runApp"
              disabled={busy || !!issue}
              onClick={() => run()}
            >
              <Play />
              {label}
            </button>
            {saved && (
              <button disabled={busy} onClick={() => run(true)}>
                Replay recording
              </button>
            )}
            {!sol && (
              <button
                disabled={busy || !!issue}
                onClick={() => run(false, true)}
              >
                Sweep 256 · {connected ? "USB" : "model"}
              </button>
            )}
          </div>
        </section>
        <aside className="appResults" aria-live="polite">
          {status ? (
            <>
              <h2>{status}</h2>
              {status.startsWith("Sweeping") && (
                <button
                  onClick={() => {
                    stop.current = true;
                  }}
                >
                  Stop after this case
                </button>
              )}
            </>
          ) : report ? (
            <>
              <div className="appTitle">
                <b>{report.origin}</b>
                <button
                  onClick={() => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(
                      new Blob([JSON.stringify(report, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    a.download = "dabao-app.json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
                  }}
                >
                  <Download />
                  Export
                </button>
              </div>
              {report.sweep ? (
                <Sweep
                  rows={report.rows}
                  cold={cold}
                  choose={(s) => {
                    reset();
                    setOffsets(s);
                  }}
                />
              ) : (
                report.rows.map((t, i) => (
                  <Result key={i} t={t} index={i} cold={cold} />
                ))
              )}
              {report.signatures.map((s, i) => (
                <section key={i} className="reading">
                  <small>
                    {i
                      ? "Last bit flipped"
                      : s.value === memo
                        ? "Original memo"
                        : "Your packet"}
                  </small>
                  <h3>
                    {s.board !== undefined && s.browser !== s.board
                      ? "Verifier disagreement"
                      : s.browser
                        ? "Signature matches"
                        : "Signature rejected"}
                  </h3>
                  <dl>
                    <dt>WebCrypto</dt>
                    <dd>{s.browser ? "Match" : "Reject"}</dd>
                    {s.usb && (
                      <>
                        <dt>Dabao CPU</dt>
                        <dd>{s.board ? "Match" : "Reject"}</dd>
                      </>
                    )}
                  </dl>
                </section>
              ))}
            </>
          ) : (
            <div className="appIntro">
              <small>{sol ? "SIGNED MEMO" : "BEFORE YOU RUN"}</small>
              <h2>
                {sol
                  ? value === memo
                    ? "Dabao | shipment 42 | seals intact"
                    : "Check a public transaction"
                  : cold
                    ? "Which alerts make it through?"
                    : "One program, four cores"}
              </h2>
              {p && !sol && (
                <>
                  <div className="lanes">
                    {execute(p).map((n, i) => (
                      <div key={i}>
                        <span>C{i}</span>
                        {[0, 1, 2, 3].map((slot) => (
                          <i
                            key={slot}
                            className={+p.offsets[i] === slot ? "firing" : ""}
                          />
                        ))}
                        <code>
                          {cold ? (n ? "Above 8°" : "In range") : "0x" + hex(n)}
                        </code>
                      </div>
                    ))}
                  </div>
                  <p>
                    Green marks the write slot. Cores in the same column
                    compete. The second run separates them without changing the
                    program or samples.
                  </p>
                </>
              )}
              <p>
                {sol
                  ? "The original message bytes go directly into Ed25519 verification. The browser runs independently of the board."
                  : "The editor checks arithmetic and register access before sending machine words. Firmware checks them again before loading volatile BIO instruction memory."}
              </p>
              <p>
                {offline
                  ? "Open the local development app to run on USB."
                  : connected
                    ? "Live runs use the connected board."
                    : "Connect Dabao for live USB results."}{" "}
                {saved &&
                  "Replay uses recorded evidence from the physical board."}
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
