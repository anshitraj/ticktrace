import { beginRequest, parseOpening, verifyHardware } from "../src/proof.ts";
import { isDeepStrictEqual } from "node:util";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { jobs, firmware } from "../src/core.ts";
import { decode } from "../src/serial.ts";
import {
  decodeWriter,
  hex,
  plan,
  newReport,
  references,
  portable,
  reportText,
} from "../src/lab.ts";

const { values: opts } = parseArgs({
  options: Object.fromEntries(
    ["port", "seed", "runs", "report", "out"].map((k) => [
      k,
      { type: "string" },
    ]),
  ),
});
if ((opts.port && opts.report) || (!opts.port && (opts.seed || opts.runs)))
  throw Error("Choose either --report FILE or --port PORT [--seed N --runs N]");
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const refs = references(
  ["rtl", "pass-rtl", "writers-rtl"].flatMap((f) =>
    read("public/" + f + ".json"),
  ),
);
const report = opts.port
  ? newReport(Number(opts.seed ?? 0), Number(opts.runs ?? 1125), "pyserial")
  : read(opts.report ?? "public/hardware.json");
mkdirSync(".local", { recursive: true });
const stem = opts.out || ".local/verification-" + Date.now();
for (const ext of [".json", ".md"])
  if (existsSync(stem + ext)) throw Error("Output exists: " + stem + ext);
if (opts.port) {
  const opening = beginRequest(
    randomBytes(4).toString("hex"),
    report.total,
    opts.seed === undefined ? undefined : report.seed,
  );
  report.format = "sametick-lab-2";
  let trials = [],
    requests = [];
  const python =
    process.env.SAMETICK_PYTHON ||
    (existsSync(".local/winserial/Scripts/python.exe")
      ? ".local/winserial/Scripts/python.exe"
      : process.platform === "win32"
        ? "python"
        : "python3");
  const child = spawn(
    python,
    ["tools/bench.py", opts.port, firmware, opening],
    {
      windowsHide: true,
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  const done = once(child, "close").catch((e) => [String(e)]);
  child.stdin.on("error", () => {});

  let raw = "";
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      const [frame, stamp] = JSON.parse(line);
      raw = frame;
      if (!report.proof) {
        report.proof = { opening: raw };
        report.seed = parseOpening(opening, raw).seed;
        trials = plan(report.seed, report.total);
        const ids = new Set();
        requests = trials.map(({ test, slots }) => {
          let id;
          do {
            id = randomBytes(4).toString("hex");
          } while (ids.has(id));
          ids.add(id);
          return test === "write"
            ? "W" + id + slots
            : "R" + id + slots + jobs(test).map(hex).join("");
        });
        child.stdin.end(requests.join("\n") + "\n");
        continue;
      }
      const i = report.records.length;
      if (i === trials.length && !report.proof.closing) {
        report.proof.closing = raw;
        continue;
      }
      const { test, slots } = trials[i],
        id = requests[i].slice(1, 9);
      const r =
        test === "write"
          ? decodeWriter(raw, id, slots)
          : decode(raw, id, test, slots);
      r.timestamp = stamp;
      report.records.push(r);
      if ((i + 1) % 225 === 0) console.log(i + 1, "responses");
    }
  } catch (e) {
    report.error = { trial: report.records.length + 1, reason: String(e), raw };
    child.kill();
  }
  const [code] = await done;
  if (code !== 0 || report.records.length !== trials.length)
    report.error ??= {
      trial: report.records.length + 1,
      reason: "Acquisition stopped · " + code,
    };
}
let check;
try {
  check = await verifyHardware(report);
  console.log(check ?? "Legacy report without a hardware checksum");
} catch (e) {
  if (!opts.port) throw e;
  report.error ??= { trial: report.records.length + 1, reason: String(e) };
}
const verified = portable(report, refs);
if (
  !opts.port &&
  report.references &&
  !isDeepStrictEqual(report.references, verified.references)
)
  throw Error("The saved RTL manifest differs from the reference set");
if (
  !opts.port &&
  report.summary &&
  !isDeepStrictEqual(report.summary, verified.summary)
)
  throw Error("Recomputed summary differs from the saved summary");
writeFileSync(stem + ".json", JSON.stringify(verified) + "\n", { flag: "wx" });
writeFileSync(stem + ".md", reportText(report, refs, check), { flag: "wx" });
console.log(
  opts.port ? "Physical CDC" : "Offline evidence",
  verified.summary,
  report.error || "",
  stem,
);
if (
  !verified.summary.complete ||
  verified.summary.deviations.length ||
  verified.summary.unstable.length
)
  process.exitCode = 1;
