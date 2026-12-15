export const cores = [0, 1, 2, 3];
export const firmware =
  "67c24885135e9b07b44b892eab499a634449f09bc878368f3462fa47b6815600";
export const contracts = ["Exactly once", "Broadcast", "Observe only"];
export type Source = "model" | "rtl" | "board";
export type RecordV1 = {
  v: 1;
  id: string;
  word: string;
  slots: string;
  source: Source;
  timestamp: string;
  firmware: string;
  jobs: number[];
  reports: number[];
  tail: number[];
  before: number;
  after: number;
  levels: number[];
  edges?: {
    edge: number;
    vcdTime: number;
    cores: number[];
    readEnable: number;
    level: number;
    head: number;
  }[];
  status: "complete";
  raw?: string;
  commit?: string;
  version?: string;
  imageHash?: string;
  origin?: "Bundled" | "Imported" | "Live" | "USB" | "Local";
  connection?: string;
};
export function canonical(a: number[]) {
  if (a.length !== 4 || a.some((i) => !Number.isInteger(i) || i < 0 || i > 3))
    throw Error("Invalid slots");
  const keys = [...new Set(a)].sort();
  return a.map((i) => keys.indexOf(i)).join("");
}
export const schedules = [
  ...new Set(
    Array.from({ length: 256 }, (_, i) =>
      canonical([...i.toString(4).padStart(4, "0")].map(Number)),
    ),
  ),
].sort((a, b) => count(a) - count(b) || a.localeCompare(b));
export function count(s: string) {
  return new Set(s).size;
}
export function groups(s: string) {
  return cores.slice(0, count(s)).map((i) => cores.filter((c) => +s[c] === i));
}
export function jobs(word: string) {
  if (
    typeof word !== "string" ||
    [...word].length !== 4 ||
    /[\p{Cc}\p{Cs}]/u.test(word)
  )
    throw Error("Enter four printable characters.");
  return [...word].map((c, i) => ((i + 1) << 21) + c.codePointAt(0)!);
}
export function predict(word: string, slots: string): RecordV1 {
  if (!schedules.includes(slots)) throw Error("Invalid grouping");
  const q = jobs(word),
    tail = q.slice(count(slots));
  return {
    v: 1,
    id: crypto.randomUUID(),
    word,
    slots,
    jobs: q,
    source: "model",
    firmware: "model-v1",
    timestamp: new Date().toISOString(),
    before: 4,
    after: tail.length,
    tail,
    reports: cores.map((c) => c * 2 ** 30 + q[+slots[c]]),
    levels: [],
    status: "complete",
    origin: "Local",
  };
}
export const letters = (values: number[]) =>
  values.map((n) => String.fromCodePoint(n & 0x1fffff)).join("");
export const results = (r: RecordV1) =>
  [...r.reports].sort((a, b) => a - b).map((n) => n & 0x3fffffff);
export function check(r: RecordV1, contract: string) {
  const ids = results(r),
    unique = countIds(ids);
  return {
    unique,
    duplicates: 4 - unique,
    missing: r.jobs.filter((n) => !ids.includes(n)),
    verdict:
      contract === contracts[2]
        ? "Observe"
        : (
              contract === contracts[0]
                ? unique === 4
                : ids.every((n) => n === r.jobs[0])
            )
          ? "Pass"
          : "Fail",
  };
}
function countIds(ids: number[]) {
  return new Set(ids).size;
}
export function validate(r: RecordV1) {
  const q = jobs(r.word);
  if (
    r.edges !== undefined &&
    (!Array.isArray(r.edges) ||
      r.source !== "rtl" ||
      r.edges.some(
        (e) =>
          !Array.isArray(e.cores) ||
          (e.head & 0x1fffff) > 0x10ffff ||
          !e.cores.every((c) => cores.includes(c)) ||
          ![e.edge, e.vcdTime, e.level, e.head, e.readEnable].every(
            Number.isSafeInteger,
          ),
      ))
  )
    throw Error("Malformed waveform");
  const words = (a: number[]) =>
    Array.isArray(a) &&
    a.every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** 32);
  if (
    r.v !== 1 ||
    typeof r.id !== "string" ||
    !r.id ||
    typeof r.timestamp !== "string" ||
    !Number.isFinite(Date.parse(r.timestamp)) ||
    r.status !== "complete" ||
    !schedules.includes(r.slots) ||
    !["model", "rtl", "board"].includes(r.source) ||
    !words(r.jobs) ||
    String(q) !== String(r.jobs) ||
    !words(r.reports) ||
    r.reports.length !== 4 ||
    !cores.every((c) => r.reports.some((n) => n >>> 30 === c)) ||
    results(r).some((n) => !q.includes(n)) ||
    r.before !== 4 ||
    !words(r.tail) ||
    r.tail.length !== r.after ||
    r.after > 4 ||
    r.tail.some((n) => !q.includes(n)) ||
    !words(r.levels)
  )
    throw Error("Incomplete or malformed evidence");
  if (r.source === "model") {
    if (
      r.firmware !== "model-v1" ||
      compareData(r, predict(r.word, r.slots)) !== "Pass"
    )
      throw Error("Prediction does not match model");
  } else {
    if (
      r.firmware !== firmware ||
      r.levels.length !== count(r.slots) + 2 ||
      r.levels[0] !== 1024 ||
      r.levels[1] !== 1028 ||
      (r.levels.at(-1)! & 255) !== 64 + r.after ||
      !r.raw ||
      typeof r.raw !== "string"
    )
      throw Error("Firmware or FIFO evidence incompatible");
    if (
      r.levels.some((v) => v > 65535) ||
      r.levels
        .slice(2)
        .some(
          (v, i) =>
            ((v >> 4) & 15) !==
              [...r.slots].filter((s) => Number(s) <= i).length || (v & 15) > 4,
        )
    )
      throw Error("Missing or extra reports at a group boundary");
    if (r.source === "board") {
      const h = (v: number) => v.toString(16).padStart(8, "0");
      const expected =
        "1R" +
        r.id +
        r.slots +
        r.jobs.map(h).join("") +
        r.firmware +
        "00" +
        r.levels.map((v) => h(v).slice(4)).join("") +
        [...r.reports, ...r.tail].map(h).join("");
      if (!/^[a-f0-9]{8}$/.test(r.id) || r.raw !== expected)
        throw Error("Physical frame disagrees with record");
    }
    if (
      r.source === "rtl" &&
      (r.commit !== "7e9c9615e1c900c7ddae1c4645a87078b217abc3" ||
        typeof r.version !== "string" ||
        !r.version ||
        !r.imageHash ||
        !/^[0-9a-f]{64}$/.test(r.imageHash))
    )
      throw Error("RTL metadata missing");
  }
  return r;
}
function compareData(a: RecordV1, b: RecordV1) {
  return String(results(a)) === String(results(b)) &&
    a.after === b.after &&
    String(a.tail) === String(b.tail)
    ? "Pass"
    : "Fail";
}
export function compare(a?: RecordV1, b?: RecordV1) {
  if (!a || !b || a.word !== b.word || a.slots !== b.slots)
    return "Inconclusive";
  try {
    validate(a);
    validate(b);
  } catch {
    return "Inconclusive";
  }
  if (a.source === "rtl" && b.source === "rtl" && a.imageHash !== b.imageHash)
    return "Inconclusive";
  if (
    a.source !== "model" &&
    b.source !== "model" &&
    String(a.levels) !== String(b.levels)
  )
    return "Fail";
  return compareData(a, b);
}
export function find(word: string, target: string) {
  return schedules.filter((s) => letters(results(predict(word, s))) === target);
}
export function explain(r: RecordV1) {
  const ids = results(r),
    repeated = r.jobs.find((n) => ids.filter((v) => v === n).length > 1);
  const left = r.tail.length
    ? "FIFO still holds " + letters(r.tail) + "."
    : "The FIFO is empty.";
  if (!repeated) return "Each core received a different card. " + left;
  return (
    "Cores " +
    cores.filter((i) => ids[i] === repeated).join(" and ") +
    " received card 0" +
    (repeated >>> 21) +
    " (" +
    letters([repeated]) +
    "). " +
    left
  );
}
