import type { Fingerprint } from "./proof.ts";
import {
  schedules,
  groups,
  cores,
  check,
  compare,
  validate,
  firmware,
  results,
  type RecordV1 as R,
} from "./core.ts";

export const writerHash =
  "13d2875858e3ae662a92c1b7abf57da9a5cb6bfd857847130393ca320da517c8";
export const revision = "7e9c9615e1c900c7ddae1c4645a87078b217abc3";
export const hex = (n: number) => n.toString(16).padStart(8, "0");
export type Writer = {
  v: 1;
  kind: "write";
  id: string;
  timestamp: string;
  source: "board" | "rtl";
  slots: string;
  firmware: string;
  levels: number[];
  queue: number[];
  acks: number[];
  raw: string;
  commit?: string;
  version?: string;
  imageHash?: string;
  edges?: {
    edge: number;
    cores: number[];
    writeEnable: number;
    data: number;
    stall: number;
    level: number;
  }[];
};
export type Sample = R | Writer;
export const isWriter = (x: Sample): x is Writer =>
  "kind" in x && x.kind === "write";
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function validateWriter(x: Writer) {
  const parts = groups(x.slots);
  if (
    x.v !== 1 ||
    x.kind !== "write" ||
    !schedules.includes(x.slots) ||
    x.firmware !== writerHash ||
    !x.id ||
    !Number.isFinite(Date.parse(x.timestamp)) ||
    !x.raw ||
    !Array.isArray(x.queue) ||
    x.queue.some((c) => !cores.includes(c)) ||
    x.queue.length > 4 ||
    !Array.isArray(x.acks) ||
    !same([...x.acks].sort(), cores) ||
    !Array.isArray(x.levels) ||
    x.levels.length !== parts.length + 1 ||
    x.levels[0] !== 0x400 ||
    x.levels.some(
      (n, i) =>
        !Number.isInteger(n) ||
        n < 0 ||
        n > 65535 ||
        (n & 15) !== parts.slice(0, i).flat().length ||
        ((n >> 4) & 15) > 4,
    ) ||
    ((x.levels.at(-1)! >> 4) & 15) !== x.queue.length
  )
    throw Error("Incomplete writer evidence");
  if (x.source === "board") {
    const expected =
      "1W" +
      x.id +
      x.slots +
      writerHash +
      "00" +
      x.levels.map((n) => hex(n).slice(-4)).join("") +
      [...x.queue, ...x.acks].map(hex).join("");
    if (!/^[a-f0-9]{8}$/.test(x.id) || x.raw !== expected || x.edges)
      throw Error("Writer frame disagrees with record");
  } else if (
    x.source !== "rtl" ||
    x.commit !== revision ||
    !x.version ||
    !/^[a-f0-9]{64}$/.test(x.imageHash || "") ||
    !x.edges?.length ||
    x.edges.some(
      (e, i) =>
        !Number.isSafeInteger(e.edge) ||
        e.edge < 1 ||
        e.edge <= (x.edges![i - 1]?.edge ?? 0) ||
        e.writeEnable !== 1 ||
        e.data !== x.queue[i] ||
        e.level !== i ||
        !Number.isInteger(e.stall) ||
        e.stall < 0 ||
        e.stall > 15 ||
        !Array.isArray(e.cores) ||
        !e.cores.includes(e.data) ||
        e.cores.some((c) => !cores.includes(c)),
    ) ||
    x.edges.length !== x.queue.length
  )
    throw Error("Missing or incompatible writer trace");
  return x;
}
export function decodeWriter(raw: string, id: string, slots: string): Writer {
  const prefix = "1W" + id + slots + writerHash + "00";
  if (!raw.startsWith(prefix) || !/^[0-9a-f]+$/.test(raw.slice(prefix.length)))
    throw Error(
      "Writer response invalid. Check the installed Dabao Processor Lab version.",
    );
  const size = groups(slots).length + 1;
  const body = raw.slice(prefix.length);
  const levels = Array.from({ length: size }, (_, i) =>
    parseInt(body.slice(i * 4, i * 4 + 4), 16),
  );
  const data =
    body
      .slice(4 * size)
      .match(/.{8}/g)
      ?.map((s) => parseInt(s, 16)) ?? [];
  return validateWriter({
    v: 1,
    kind: "write",
    source: "board",
    id,
    slots,
    firmware: writerHash,
    timestamp: new Date().toISOString(),
    levels,
    queue: data.slice(0, -4),
    acks: data.slice(-4),
    raw,
  });
}
export function writerMatch(board?: Writer, rtl?: Writer) {
  if (
    !board ||
    !rtl ||
    board.source !== "board" ||
    rtl.source !== "rtl" ||
    rtl.slots !== board.slots
  )
    return "Inconclusive";
  try {
    validateWriter(board);
    validateWriter(rtl);
  } catch {
    return "Inconclusive";
  }
  return same(board.queue, rtl.queue) &&
    same(board.levels, rtl.levels) &&
    same(board.acks, rtl.acks)
    ? "Pass"
    : "Fail";
}

// Linear extensions preserve every already ordered pair. Break ties by
// how few controls move, then total displacement and stable core order.
export function repairs(slots: string) {
  if (!schedules.includes(slots)) throw Error("Unknown schedule");
  return schedules
    .filter(
      (s) =>
        new Set(s).size === 4 &&
        cores.every((a) =>
          cores.every((b) => slots[a] >= slots[b] || s[a] < s[b]),
        ),
    )
    .map((s) => ({
      slots: s,
      moved: cores.filter((i) => s[i] !== slots[i]),
      distance: cores.reduce(
        (total, i) => total + Math.abs(+s[i] - +slots[i]),
        0,
      ),
    }))
    .sort(
      (a, b) =>
        a.moved.length - b.moved.length ||
        a.distance - b.distance ||
        a.slots.localeCompare(b.slots),
    );
}

export type Trial = { test: "BOAT" | "PASS" | "write"; slots: string };
export const label = (x: Sample) =>
  (isWriter(x) ? "write" : x.word) + "/" + x.slots;
export function plan(seed: number, total: number): Trial[] {
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > 9000
  )
    throw Error("Use a 32-bit seed and 1–9000 trials");
  const out: Trial[] = [];
  while (out.length < total) {
    const deck = (["BOAT", "PASS", "write"] as const).flatMap((test) =>
      schedules.map((slots) => ({ test, slots })),
    );
    for (let i = deck.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((seed / 4294967296) * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    out.push(...deck);
  }
  return out.slice(0, total);
}
export function references(records: Sample[]) {
  const refs = new Map<string, Sample>();
  for (const x of records) {
    if (x.source !== "rtl" || x.commit !== revision || refs.has(label(x)))
      throw Error("Invalid reference set");
    refs.set(label(x), isWriter(x) ? validateWriter(x) : validate(x));
  }
  for (const t of plan(0, 225))
    if (!refs.has(t.test + "/" + t.slots)) throw Error("RTL case missing");
  return refs;
}
export type Failure = { trial: number; reason: string; raw?: string };
export type Report = {
  format: "sametick-lab-1" | "sametick-lab-2";
  proof?: { opening: string; closing?: string };
  seed: number;
  total: number;
  started: string;
  client: string;
  records: Sample[];
  error?: Failure;
};
export function newReport(seed: number, total: number, client: string): Report {
  return {
    format: "sametick-lab-1",
    seed,
    total,
    started: new Date().toISOString(),
    client,
    records: [],
  };
}
export function summarize(report: Report, refs: Map<string, Sample>) {
  const trials = plan(report.seed, report.total);
  if (
    (report.format !== "sametick-lab-1" &&
      report.format !== "sametick-lab-2") ||
    (report.format === "sametick-lab-1" && report.proof !== undefined) ||
    !Array.isArray(report.records) ||
    report.records.length > trials.length
  )
    throw Error("Invalid stress report");
  const byCase = new Map<string, string>(),
    ids = new Set<string>(),
    deviations: number[] = [],
    unstable: number[] = [];
  let contractsPassed = 0;
  const counts = { BOAT: 0, PASS: 0, write: 0 };
  for (const [i, x] of report.records.entries()) {
    const t = trials[i],
      k = label(x),
      ref = refs.get(k);
    if (
      k !== t.test + "/" + t.slots ||
      !ref ||
      x.source !== "board" ||
      ids.has(x.id)
    )
      throw Error("Wrong, duplicate or missing trial " + (i + 1));
    ids.add(x.id);
    counts[t.test]++;
    let match: string, pattern: string;
    if (isWriter(x) && isWriter(ref)) {
      validateWriter(x);
      match = writerMatch(x, ref);
      pattern = JSON.stringify([x.queue, x.levels, x.acks]);
      if (new Set(x.queue).size === 4) contractsPassed++;
    } else if (!isWriter(x) && !isWriter(ref)) {
      validate(x);
      match = compare(x, ref);
      pattern = JSON.stringify([results(x), x.levels, x.tail]);
      if (check(x, "Exactly once").verdict === "Pass") contractsPassed++;
    } else throw Error("Wrong trial type");
    if (match !== "Pass") deviations.push(i + 1);
    if (!byCase.has(k)) byCase.set(k, pattern);
    else if (byCase.get(k) !== pattern) unstable.push(i + 1);
  }
  const complete =
    report.records.length === report.total &&
    !report.error &&
    (report.format === "sametick-lab-1" || !!report.proof?.closing);
  return {
    complete,
    observed: ids.size,
    matched: ids.size - deviations.length,
    coverage: byCase.size,
    repeats: ids.size - byCase.size,
    unstable,
    deviations,
    contractsPassed,
    counts,
    revision,
    templates: { read: firmware, write: writerHash },
  };
}
export function portable(report: Report, refs: Map<string, Sample>) {
  const summary = summarize(report, refs);
  return {
    ...report,
    summary,
    references: [...refs.values()].map((x) => ({
      case: label(x),
      id: x.id,
      imageHash: x.imageHash,
      version: x.version,
    })),
  };
}
export function reportText(
  report: Report,
  refs: Map<string, Sample>,
  check?: Fingerprint,
) {
  const s = summarize(report, refs);
  return [
    "# Dabao Processor Lab · Verification report",
    "",
    report.started + " · " + report.client,
    "",
    (s.complete
      ? s.deviations.length
        ? "MISMATCH"
        : "COMPLETE"
      : "INCOMPLETE") +
      " · " +
      s.matched +
      "/" +
      s.observed +
      " board responses matched RTL. " +
      report.total +
      " requested.",
    s.coverage +
      "/225 cases · " +
      s.repeats +
      " repeat trials · " +
      s.unstable.length +
      " changed from first observation.",
    s.contractsPassed +
      " trials delivered all four distinct card or writer IDs. A delivery failure can agree with RTL.",
    "BOAT " +
      s.counts.BOAT +
      " · PASS " +
      s.counts.PASS +
      " · Writers " +
      s.counts.write,
    "Seed " +
      report.seed +
      " · shuffled blocks of 225 · host timestamps only. Cycle evidence comes from RTL.",
    "",
    "## USB transcript",
    ...(check
      ? [
          "Dabao SCE and independent SHA-256 matched for the opening and " +
            s.observed +
            " ordered USB replies, including line feeds.",
          "SHA-256 " + check.digest,
          "Hardware random sample " +
            check.random +
            " · order chosen by " +
            (check.manual ? "user" : "Dabao") +
            ".",
          "This public checksum detects differences. It cannot prove board identity or protect host metadata. The verifier recomputes the summary separately.",
        ]
      : [
          report.format === "sametick-lab-1"
            ? "Legacy recording without hardware checksum."
            : "Hardware checksum unverified.",
        ]),
    "",
    "BIO-sim " + revision,
    "Reader SHA-256 " + firmware,
    "Writer SHA-256 " + writerHash,
    "Reproduce with `npm run verify:silicon -- --port COMn --seed " +
      report.seed +
      " --runs " +
      report.total +
      "`.",
    report.error
      ? "Stopped at trial " + report.error.trial + " · " + report.error.reason
      : "",
    "",
    "## Mismatches and changed repeats",
    ...[...new Set([...s.deviations, ...s.unstable])].map(
      (i) =>
        i +
        " · " +
        label(report.records[i - 1]) +
        " · " +
        report.records[i - 1].id,
    ),
    "",
    "## Tested schedules",
    "",
    "| Test | Group per core | Trials | RTL matches |",
    "|---|---|---:|---:|",
    ...[...new Set(report.records.map(label))].sort().map((k) => {
      let n = 0,
        m = 0;
      report.records.forEach((x, i) => {
        if (label(x) === k) {
          n++;
          if (!s.deviations.includes(i + 1)) m++;
        }
      });
      return "| " + k.replace("/", " | ") + " | " + n + " | " + m + " |";
    }),
  ].join("\n");
}
