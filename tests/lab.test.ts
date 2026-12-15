import { beginRequest, parseOpening, verifyHardware } from "../src/proof";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import {
  schedules,
  check,
  contracts,
  results,
  letters,
  cores,
  compare,
} from "../src/core";
import {
  writerMatch,
  decodeWriter,
  validateWriter,
  plan,
  references,
  repairs,
  summarize,
  reportText,
  portable,
} from "../src/lab";
const read = (f: string) =>
  JSON.parse(readFileSync("public/" + f + ".json", "utf8"));
const refs = references(["rtl", "pass-rtl", "writers-rtl"].flatMap(read));
const report = read("stress");
it("exhaustively preserves every earlier group and minimizes changes", () => {
  for (const s of schedules) {
    const want = schedules.filter(
      (t) =>
        new Set(t).size === 4 &&
        cores.every((a) => cores.every((b) => !(s[a] < s[b] && t[a] > t[b]))),
    );
    const candidates = repairs(s);
    expect(candidates.map((a) => a.slots).sort()).toEqual(want.sort());
    expect(candidates[0].moved.length).toBe(
      Math.min(...want.map((t) => cores.filter((i) => t[i] !== s[i]).length)),
    );
  }
  expect(repairs("0102")[0].slots).toBe("0213");
  expect(repairs("0122")[0].slots).toBe("0123");
});
it("verifies every PASS capture including the hidden duplicate", () => {
  const rows = read("pass-silicon");
  for (const x of rows)
    expect(compare(x, refs.get("PASS/" + x.slots))).toBe("Pass");
  for (const s of ["0122", "0123"]) {
    const r = rows[schedules.indexOf(s)];
    expect(letters(results(r))).toBe("PASS");
    expect(results(r).map((n) => n >>> 21)).toEqual([
      1,
      2,
      3,
      s === "0122" ? 3 : 4,
    ]);
    expect(check(r, contracts[0]).verdict).toBe(s === "0122" ? "Fail" : "Pass");
  }
});
it("compares actual queue order, all acknowledgments and every writer trace", () => {
  const rows = read("writers-silicon");
  expect(rows.map((x) => x.slots)).toEqual(schedules);
  for (const x of rows) {
    const ref = refs.get("write/" + x.slots);
    expect(writerMatch(x, ref)).toBe("Pass");
    expect(decodeWriter(x.raw, x.id, x.slots).queue).toEqual(x.queue);
    expect(x.queue).toEqual(
      [...new Set([...x.slots])].sort().map((k) => x.slots.indexOf(k)),
    );
    for (const e of ref.edges) {
      expect(e.cores).toEqual(
        cores.filter((c) => Number(x.slots[c]) === e.level),
      );
      expect(e.cores.every((c) => !(e.stall & (1 << c)))).toBe(true);
    }
  }
});
it("rejects malformed or cross-schedule comparisons", () => {
  const [a, b] = read("writers-silicon");
  expect(() => validateWriter({ ...a, acks: [1, 1, 2, 3] })).toThrow();
  expect(() => decodeWriter(a.raw.slice(0, -1), a.id, a.slots)).toThrow();
  expect(writerMatch(a, refs.get("write/" + b.slots))).toBe("Inconclusive");
  expect(() => validateWriter({ ...a, edges: [] })).toThrow();
});
it("generates balanced seeded decks and verifies the complete USB stress capture", () => {
  const a = plan(0, 1125);
  expect(a).toEqual(plan(0, 1125));
  expect(a).not.toEqual(plan(1, 1125));
  expect(new Set(a.slice(0, 225).map((x) => JSON.stringify(x))).size).toBe(225);
  expect(() => plan(NaN, 225)).toThrow();
  expect(summarize(report, refs)).toMatchObject({
    complete: true,
    observed: 1125,
    matched: 1125,
    repeats: 900,
    unstable: [],
    deviations: [],
    coverage: 225,
  });
  expect(portable(report, refs).references.length).toBe(225);
  expect(reportText(report, refs)).toContain("1125/1125");
});
it("preserves changed repeats and refuses to pass incomplete or corrupt reports", () => {
  const r = structuredClone(report);
  const i = r.records.findIndex(
    (x, i) => i >= 225 && x.kind === "write" && x.slots === "0000",
  );
  const x = r.records[i];
  x.queue[0] = 1;
  x.raw = x.raw.slice(0, -40) + "00000001" + x.raw.slice(-32);
  expect(summarize(r, refs)).toMatchObject({
    unstable: [i + 1],
    deviations: [i + 1],
  });
  r.records.pop();
  expect(summarize(r, refs).complete).toBe(false);
  x.raw = "x";
  expect(() => summarize(r, refs)).toThrow();
});

it("checks the board-generated seed, digest, references and decoded transcript", async () => {
  const x = read("hardware");
  const receipt = await verifyHardware(x);
  expect(receipt?.seed).toBe(x.seed);
  expect(receipt?.manual).toBe(false);
  expect(receipt?.digest).toBe(
    "653efb518acb0abf8ab44143e4d12ccf49e3b461b0a75d9190872508db3a91dd",
  );
  expect(portable(x, refs)).toEqual(x);
  expect(reportText(x, refs, receipt)).toContain(receipt!.digest);
  expect(await verifyHardware(report)).toBeUndefined();
});
it("rejects changed, incomplete, reordered or replayed frames", async () => {
  const original = read("hardware");
  for (const edit of [
    (x) => x.seed++,
    (x) => x.total--,
    (x) => x.records.reverse(),
    (x) => x.records.pop(),
    (x) => (x.records[0].raw += "0"),
    (x) => (x.proof.opening += "0"),
    (x) =>
      (x.proof.closing = x.proof.closing.replace(/^2E......../, "2E00000000")),
    (x) => (x.proof.closing = x.proof.closing.slice(0, -1) + "0"),
    (x) => delete x.proof.closing,
    (x) => delete x.proof,
    (x) => (x.format = "sametick-lab-1"),
  ] as Array<(x: typeof original) => unknown>) {
    const copy = structuredClone(original);
    edit(copy);
    await expect(verifyHardware(copy)).rejects.toThrow();
  }
  delete original.proof.closing;
  expect(summarize(original, refs).complete).toBe(false);
});
it("allows explicit zero and rejects malformed, constant or negative setup", () => {
  const req = beginRequest("12345678", 225, 0);
  expect(req).toBe("S1234567800e100000000");
  expect(
    parseOpening(req, "2" + req + "00" + "a".repeat(31) + "b"),
  ).toMatchObject({ manual: true, seed: 0 });
  expect(() => parseOpening(req, "2" + req + "00" + "a".repeat(32))).toThrow();
  expect(() => beginRequest("12345678", 225, -1)).toThrow();
  expect(() => beginRequest("12345678", 9001)).toThrow();
});
