import { beginRequest, parseOpening } from "./proof.ts";

export const probeHash =
  "f320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b";
export const revision = "7e9c9615e1c900c7ddae1c4645a87078b217abc3";
export const referenceHash =
  "5b8397ae7f5331545f86346b1155dc1e18d952ad52b1f031a1456a04306f3faa";
export type Edge = [number, number, number, number, number, number];
export type Simulation = [number[], number[], Edge[]];
export type Matrix = {
  rev: string;
  template: string;
  version: string;
  rows: Record<string, Simulation>;
};
export type Capture = {
  format: "dabao-probe-1";
  timestamp: string;
  opening: string;
  closing: string;
  frames: string[];
};
export const offsets = ["0", "1", "2", "3", "f"];
export const pairs = offsets.flatMap((a) => offsets.map((b) => a + b));
export const variants = pairs
  .flatMap((a) => pairs.map((b) => a + b))
  .slice(0, -1);
export const keys = [0, 1, 2, 3, 4].flatMap((d) => variants.map((k) => d + k));
export const cores = [0, 1, 2, 3];
const active = (k: string) => cores.filter((i) => k[i + 1] !== "f");
const hex = (v: number) => (v >>> 0).toString(16).padStart(8, "0");
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}

export async function sha256(text: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function references(text: string): Promise<Matrix> {
  const canonical = text.replaceAll("\r\n", "\n");
  check(
    (await sha256(canonical)) === referenceHash,
    "RTL file differs from the published sweep",
  );
  const m = JSON.parse(canonical);
  check(
    m.rev === revision &&
      m.template === probeHash &&
      Object.keys(m.rows).length === keys.length,
    "Unrecognized RTL build",
  );
  return m;
}
export function order(seed: number) {
  const list = [...keys];
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
// Interpret the manual as an independent conservation condition. Priority is
// only a tie-breaker for generating a stable repair, never a delivery oracle.
export function observe(
  key: string,
  nonce: string,
  raw: string,
  sim: Simulation,
) {
  check(
    /^[0-4][0123f]{4}$/.test(key) && key.slice(1) !== "ffff",
    "Invalid probe key",
  );
  const prefix = "1D" + nonce + key + probeHash + "00";
  check(
    raw.startsWith(prefix) &&
      /^([a-f0-9]{8}){2,13}$/.test(raw.slice(prefix.length)),
    "Invalid probe response for " + key,
  );
  const payload = raw.slice(prefix.length);
  const levels = [0, 4].map((i) => parseInt(payload.slice(i, i + 4), 16));
  const drain = payload
    .slice(8)
    .match(/.{8}/g)!
    .map((v) => parseInt(v, 16));
  const depth = Number(key[0]),
    size = (levels[1] >> 4) & 15;
  const writers = active(key);
  const queued = drain.slice(depth, size),
    acks = drain.slice(size);
  const original = Array.from({ length: depth }, (_, i) => 128 + i);
  check(
    levels[0] === 1024 + 16 * depth &&
      levels[1] >> 8 === 5 &&
      size <= 8 &&
      size >= depth &&
      (levels[1] & 15) === acks.length &&
      same([...acks].sort(), writers) &&
      same(drain.slice(0, depth), original),
    "Queue prefix, depth or completion check failed at " + key,
  );
  const [rtlLevels, rtlDrain, edges] = sim;
  const rtl = rtlDrain.slice(depth, (rtlLevels[1] >> 4) & 15);
  const matches = same(levels, rtlLevels) && same(drain, rtlDrain);
  const delivered = same([...queued].sort(), writers);
  const missing = writers.filter((i) => !queued.includes(i));
  const loss =
    matches &&
    !delivered &&
    missing.length > 0 &&
    queued.length + missing.length === writers.length;
  return {
    key,
    depth,
    writers,
    queued,
    acks,
    rtl,
    edges,
    levels,
    matches,
    delivered,
    loss,
    missing,
    raw,
  };
}
export type Case = ReturnType<typeof observe>;
export type Sweep = Awaited<ReturnType<typeof analyze>>;
export async function analyze(doc: Capture, matrix: Matrix) {
  check(
    doc.format === "dabao-probe-1" &&
      typeof doc.timestamp === "string" &&
      /^\d{4}-\d\d-\d\dT[0-9:.]+(?:Z|\+00:00)$/.test(doc.timestamp) &&
      Number.isFinite(Date.parse(doc.timestamp)) &&
      Array.isArray(doc.frames) &&
      doc.frames.length === keys.length &&
      typeof doc.opening === "string" &&
      typeof doc.closing === "string",
    "Expected a complete 3,120-case report",
  );
  const id = doc.opening.slice(2, 10);
  const { seed } = parseOpening(beginRequest(id, keys.length), doc.opening);
  const deck = order(seed);
  const rows = new Map<string, Case>();
  const differences: Case[] = [],
    failures: Case[] = [];
  for (const [i, key] of deck.entries()) {
    const c = observe(
      key,
      hex(parseInt(id, 16) + i + 1),
      doc.frames[i],
      matrix.rows[key],
    );
    rows.set(key, c);
    if (!c.matches) differences.push(c);
    if (!c.delivered) failures.push(c);
  }
  const digest = await sha256([doc.opening, ...doc.frames, ""].join("\n"));
  check(
    doc.closing === "2E" + id + "000c30" + digest,
    "Board checksum or closing frame failed",
  );
  const fixes = new Map<string, Case>();
  for (const c of failures) {
    const fix = repair(c, rows);
    if (fix) fixes.set(c.key, fix);
  }
  const first =
    differences[0] ??
    [...failures].sort(
      (a, b) =>
        b.missing.length - a.missing.length ||
        b.depth - a.depth ||
        a.key.localeCompare(b.key),
    )[0] ??
    rows.get(keys[0])!;
  const rules = compareRules(rows);
  return {
    doc,
    rows,
    failures,
    differences,
    digest,
    fixes,
    first,
    seed,
    rules,
  };
}

// Compute predictions from inputs alone. Do not consult RTL or completion
// data to decide which ID a hypothesis predicts.
function compareRules(rows: Map<string, Case>) {
  const rules = [
    "All writers eventually arrive (any order)",
    "Lowest ID per instruction offset",
    "Highest ID per instruction offset",
    "Only the first write survives the entire burst",
  ].map((name) => ({ name, matches: 0, example: "" }));
  for (const key of keys) {
    const c = rows.get(key)!;
    const groups = offsets
      .slice(0, 4)
      .map((o) => active(key).filter((i) => key[i + 1] === o))
      .filter((g) => g.length);
    const low = groups.map((g) => g[0]);
    const high = groups.map((g) => g.at(-1)!);
    const results = [
      c.delivered,
      same(c.queued, low),
      same(c.queued, high),
      same(c.queued, low.slice(0, 1)),
    ];
    for (const [i, r] of rules.entries()) {
      if (results[i]) r.matches++;
      else if (!r.example) r.example = key;
    }
  }
  return rules;
}

// Enumerate the complete subspace formed by removals, smaller offsets and
// fewer preloaded words. Minimize writer count, depth, total offset, then ID.
export function shrink(c: Case, rows: Map<string, Case>) {
  if (!c.loss) return;
  const cost = (x: Case) =>
    x.writers.reduce((s, i) => s + Number(x.key[i + 1]), 0);
  const options = [...rows.values()].filter(
    (x) =>
      x.loss &&
      x.depth <= c.depth &&
      x.writers.every(
        (i) => c.writers.includes(i) && x.key[i + 1] <= c.key[i + 1],
      ) &&
      x.missing.some((i) => c.missing.includes(i)),
  );
  return options.sort(
    (a, b) =>
      a.writers.length - b.writers.length ||
      a.depth - b.depth ||
      cost(a) - cost(b) ||
      a.key.localeCompare(b.key),
  )[0];
}
export function controls(c: Case, rows: Map<string, Case>) {
  return c.writers
    .map((i) => rows.get(c.key.slice(0, i + 1) + "f" + c.key.slice(i + 2)))
    .filter((x): x is Case => !!x);
}
// Only strictly increasing slots in stable request order are admissible.
// There are at most six choices. Rank by moved writers, then total distance.
export function repair(c: Case, rows: Map<string, Case>) {
  if (!c.loss) return;
  const sorted = [...c.writers].sort(
    (a, b) => Number(c.key[a + 1]) - Number(c.key[b + 1]),
  );
  let best: Case | undefined,
    score = Infinity;
  function visit(at: number, next: number, key: string, cost: number) {
    if (at === sorted.length) {
      const r = rows.get(key);
      if (cost < score && r?.matches && r.delivered && same(r.queued, sorted)) {
        score = cost;
        best = r;
      }
      return;
    }
    const index = sorted[at] + 1;
    for (let slot = next; slot <= 4 - (sorted.length - at); slot++) {
      const delta = Math.abs(Number(c.key[index]) - slot);
      visit(
        at + 1,
        slot + 1,
        key.slice(0, index) + slot + key.slice(index + 1),
        cost + (delta ? 16 + delta : 0),
      );
    }
  }
  visit(0, 0, c.key, 0);
  return best;
}
export async function capture(
  exchange: (request: string) => Promise<string>,
  progress: (i: number) => void,
  cancel: () => boolean,
) {
  const id = crypto.getRandomValues(new Uint32Array(1))[0];
  const request = beginRequest(hex(id), keys.length);
  const opening = await exchange(request);
  const { seed } = parseOpening(request, opening);
  const frames: string[] = [];
  let closing = "";
  try {
    for (const [i, key] of order(seed).entries()) {
      if (cancel()) throw Error("Sweep stopped. Partial runs cannot pass.");
      const req = "D" + hex(id + i + 1) + key;
      const frame = await exchange(req);
      check(
        frame.startsWith("1" + req + probeHash + "00"),
        "Board rejected " + key + ". Check probe firmware.",
      );
      frames.push(frame);
      if (!(frames.length % 16)) progress(frames.length);
    }
  } finally {
    closing = await exchange("E" + hex(id));
  }
  return {
    format: "dabao-probe-1" as const,
    timestamp: new Date().toISOString(),
    opening,
    closing,
    frames,
  };
}
