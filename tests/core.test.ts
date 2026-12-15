import { it, expect, describe, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  canonical,
  check,
  compare,
  contracts,
  count,
  find,
  firmware,
  groups,
  letters,
  predict,
  results,
  schedules,
  validate,
  type RecordV1,
} from "../src/core";
import { bounded, decode, hex, Link } from "../src/serial";
const trace = JSON.parse(readFileSync("public/rtl.json", "utf8")) as RecordV1[];
const example = trace.find((x) => x.slots === "0102")!;
describe("groupings", () => {
  it("enumerates the ordered partitions exactly once", () => {
    expect(new Set(schedules).size).toBe(75);
    expect(
      [1, 2, 3, 4].map((n) => schedules.filter((s) => count(s) === n).length),
    ).toEqual([1, 14, 36, 24]);
    for (const s of schedules) {
      const g = groups(s);
      expect(g.flat().sort()).toEqual([0, 1, 2, 3]);
      expect(g.every((a) => a.length)).toBe(true);
      expect(canonical([...s].map(Number))).toBe(s);
      expect(
        canonical(
          [0, 1, 2, 3].map((c) =>
            g.findIndex((a) => [...a].reverse().includes(c)),
          ),
        ),
      ).toBe(s);
    }
    expect(canonical([0, 2, 0, 3])).toBe("0102");
  });
  it("finds all exactly-once schedules", () => {
    expect(
      schedules.filter(
        (s) => check(predict("AAAA", s), contracts[0]).verdict === "Pass",
      ),
    ).toHaveLength(24);
  });
  it.each([
    ["0000", "BBBB", "OAT"],
    ["0011", "BBOO", "AT"],
    ["0102", "BOBA", "T"],
    ["0123", "BOAT", ""],
    ["3210", "TAOB", ""],
    ["0221", "BAAO", "T"],
  ])("%s delivers by core", (s, out, tail) => {
    const x = predict("BOAT", s);
    expect(letters(results(x))).toBe(out);
    expect(letters(x.tail)).toBe(tail);
    expect(x.after).toBe(tail.length);
  });
  it("separates contracts and finds schedules with repeated characters", () => {
    expect(find("BOAT", "BOBA")).toEqual(["0102"]);
    expect(find("BOAT", "XXXX")).toHaveLength(0);
    expect(find("AAAA", "AAAA")).toHaveLength(75);
    expect(check(predict("AAAA", "0102"), contracts[1]).verdict).toBe("Fail");
    expect(check(predict("AAAA", "0000"), contracts[1]).verdict).toBe("Pass");
    expect(check(example, contracts[2]).verdict).toBe("Observe");
    expect(check(predict(example.word, "0123"), contracts[0]).duplicates).toBe(
      0,
    );
  });
  it.each(["", "AAA", "abcde", "abc\n"])("rejects invalid word %j", (w) =>
    expect(() => predict(w, "0000")).toThrow(),
  );
  it("rejects empty slots", () =>
    expect(() => predict("BOAT", "2222")).toThrow());
});
describe("published RTL integration", () => {
  it("matches all deliveries, remainders and requested edge groups", () => {
    expect(trace.map((r) => r.slots).sort()).toEqual([...schedules].sort());
    for (const x of trace) {
      expect(compare(validate(x), predict(x.word, x.slots))).toBe("Pass");
      const reads = x.edges!.filter((e) => e.cores.length);
      expect(reads.map((e) => e.cores)).toEqual(groups(x.slots));
      expect(reads.map((e) => e.level)).toEqual(
        groups(x.slots).map((_, i) => 4 - i),
      );
      expect(
        reads.every((e, i) => e.head === x.jobs[i] && e.readEnable === 1),
      ).toBe(true);
      expect(
        x.edges!.filter((e) => !e.cores.length).map((e) => e.head),
      ).toEqual(x.tail);
    }
  });
  it("incompatible or missing data never passes", () => {
    for (const b of [
      undefined,
      { ...example, firmware: "old" },
      { ...example, slots: "0000" },
      { ...example, reports: [] },
      { ...example, after: 2 },
    ]) {
      expect(compare(example, b)).toBe("Inconclusive");
    }
    expect(compare(undefined, example)).toBe("Inconclusive");
  });
  it("compares job identity and FIFO separately from presentation order", () => {
    expect(
      compare(example, { ...example, reports: [...example.reports].reverse() }),
    ).toBe("Pass");
    expect(
      compare(example, {
        ...example,
        reports: [example.jobs[1], ...example.reports.slice(1)],
      }),
    ).toBe("Fail");
    expect(
      compare(example, {
        ...example,
        after: 0,
        tail: [],
        levels: [...example.levels.slice(0, -1), 0x1640],
      }),
    ).toBe("Fail");
  });
});
describe("CDC protocol fixtures only", () => {
  const id = "1234abcd";
  const req = id + example.slots + example.jobs.map(hex).join("");
  const frame =
    "1R" +
    req +
    firmware +
    "00" +
    example.levels.map((n) => hex(n).slice(4)).join("") +
    [...example.reports, ...example.tail].map(hex).join("");
  const read = (raw: string) => decode(raw, id, example.word, example.slots);
  it("handles out-of-order replies", () =>
    expect(results(read(frame))).toEqual(results(example)));
  it("rejects partial, stale, malformed, missing and duplicate reports", () => {
    for (const f of [
      "bad",
      frame.slice(0, -1),
      frame.slice(0, -16),
      frame.replace(id, "01234567"),
      frame.replace(hex(example.reports[1]), hex(example.reports[0])),
      frame.replace(firmware, "old"),
    ])
      expect(() => read(f)).toThrow();
  });
  it("times out and can reconnect", async () => {
    vi.stubGlobal("window", globalThis);
    try {
      await expect(bounded(new Promise(() => {}), 5)).rejects.toThrow(
        "timeout",
      );
      const link = new Link();
      const p = {
        open: vi.fn(),
        setSignals: vi.fn(async()=>{}),
        getInfo: () => ({ usbVendorId: 0x1209, usbProductId: 1 }),
        close: vi.fn(async () => {}),
        addEventListener: vi.fn(),
      };
      vi.stubGlobal("navigator", { serial: { requestPort: async () => p } });
      vi.spyOn(link, "exchange").mockImplementation(
        async (h) => "1" + h + firmware + "00",
      );
      await link.open(() => {});
      await link.close();
      await link.open(() => {});
      expect(p.open).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
it.skipIf(!process.env.SAMETICK_PORT)(
  "physical USB delivery requires attached Dabao with Dabao Processor Lab firmware",
  async () => {
    const { execFileSync } = await import("node:child_process");
    const { writeFileSync } = await import("node:fs");
    const id = hex(crypto.getRandomValues(new Uint32Array(1))[0]);
    const request = "R" + id + example.slots + example.jobs.map(hex).join("");
    const raw = execFileSync(
      process.env.SAMETICK_PYTHON || "python",
      ["tools/usb_probe.py", process.env.SAMETICK_PORT!, firmware, request],
      { timeout: 15000, encoding: "utf8" },
    ).trim();
    writeFileSync(".local/usb-" + id + ".txt", raw);
    const obs = decode(raw, id, example.word, example.slots);
    writeFileSync(".local/usb-" + id + ".json", JSON.stringify(obs, null, 2));
    expect(compare(obs, example)).toBe("Pass");
  },
  20000,
);
it.each([
  ["public/silicon.json", "public/rtl.json"],
  ["docs/silicon-AABC.json", "docs/AABC.json"],
])("verifies physical frames from %s against %s", (filename, reference) => {
  const records = JSON.parse(readFileSync(filename, "utf8")) as RecordV1[];
  const rtl = JSON.parse(readFileSync(reference, "utf8")) as RecordV1[];
  expect(records.map((r) => r.slots).sort()).toEqual([...schedules].sort());
  for (const r of records) {
    expect(r.source).toBe("board");
    expect(compare(decode(r.raw!, r.id, r.word, r.slots), r)).toBe("Pass");
    expect(
      compare(
        r,
        rtl.find((t) => t.slots === r.slots),
      ),
    ).toBe("Pass");
  }
  expect(
    records.filter((r) => check(r, contracts[0]).verdict === "Pass"),
  ).toHaveLength(24);
});
