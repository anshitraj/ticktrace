import { it, expect } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import {
  keys,
  order,
  capture,
  references,
  analyze,
  controls,
  shrink,
  sha256,
  repair,
  type Capture,
} from "../src/discovery";
import { report, evidence } from "../src/discoveryReport";
import { firmware } from "../src/core";
const text = readFileSync("public/probe-rtl.json", "utf8");
const matrix = await references(text);
const doc: Capture = JSON.parse(
  readFileSync("public/probe-board.json", "utf8"),
);
const s = await analyze(doc, matrix);

it("reproduces the measured rule counts and the same outcomes in a second shuffle", async () => {
  const repeat = await analyze(
    JSON.parse(readFileSync("docs/probe-repeat.json", "utf8")),
    matrix,
  );
  expect(repeat.seed).not.toBe(s.seed);
  expect(repeat.digest).not.toBe(s.digest);
  expect(repeat.differences).toHaveLength(0);
  expect(s.rules.map((r) => r.matches)).toEqual([1040, 3120, 1040, 300]);
  expect(repeat.rules).toEqual(s.rules);
  for (const k of keys)
    expect(repeat.rows.get(k)!.raw.slice(10)).toBe(
      s.rows.get(k)!.raw.slice(10),
    );
});

it("covers every starting depth and writer subset without idle or duplicate cases", () => {
  expect(keys.length).toBe(3120);
  expect(new Set(keys).size).toBe(3120);
  expect(order(0).sort()).toEqual(keys);
  expect(order(0)).not.toEqual(order(1));
  expect(s.differences).toHaveLength(0);
  expect(s.failures).toHaveLength(2080);
  expect(s.fixes.size).toBe(2080);
  expect(s.first.key).toBe("40000");
});
it("checks the request mask, selected data, depth, enable and stall nets at every simulated edge", () => {
  for (const c of s.rows.values()) {
    const groups = [...new Set(c.writers.map((i) => c.key[i + 1]))].sort();
    expect(c.edges).toHaveLength(groups.length);
    for (const [j, g] of groups.entries()) {
      const group = c.writers.filter((i) => c.key[i + 1] === g);
      const [edge, ...nets] = c.edges[j];
      expect(nets).toEqual([
        group.reduce((mask, i) => mask | (1 << i), 0),
        c.depth + j,
        1,
        group[0],
        0,
      ]);
      expect(c.queued[j]).toBe(group[0]);
      if (j)
        expect(edge - c.edges[j - 1][0]).toBe(
          4 * (Number(g) - Number(groups[j - 1])),
        );
    }
  }
});
it("minimizes actual losses and tests both deletion controls", () => {
  const m = shrink(s.first, s.rows)!;
  expect(m.key).toBe("000ff");
  expect(controls(m, s.rows).map((x) => [x.key, x.delivered])).toEqual([
    ["0f0ff", true],
    ["00fff", true],
  ]);
  expect(s.fixes.get(m.key)?.key).toBe("001ff");
  expect(shrink(s.fixes.get(m.key)!, s.rows)).toBeUndefined();
  expect(evidence(s, s.first)).toHaveLength(6);
  expect(report(s, s.first)).toContain("python3 tools/probe_rtl.py 000ff");
  expect(shrink(s.rows.get("43f33")!, s.rows)?.key).toBe("00f0f");
});
it("only recommends observed, matching repairs in stable order with the same initial data and writers", () => {
  for (const c of s.failures) {
    const r = s.fixes.get(c.key)!;
    expect(r.writers).toEqual(c.writers);
    expect(r.depth).toBe(c.depth);
    expect(r.matches && r.delivered).toBe(true);
    expect(r.queued).toEqual(
      [...c.writers].sort(
        (a, b) => Number(c.key[a + 1]) - Number(c.key[b + 1]),
      ),
    );
  }
  const partial = new Map(s.rows);
  partial.delete("40123");
  expect(repair(s.first, partial)).toBeUndefined();
});
it("rejects altered transcripts, missing frames, wrong seeds and unpinned RTL", async () => {
  for (const mutate of [
    (r: Capture) => r.frames.reverse(),
    (r: Capture) => r.frames.pop(),
    (r: Capture) => (r.frames[0] = r.frames[1]),
    (r: Capture) =>
      (r.opening = r.opening.slice(0, 16) + "12345678" + r.opening.slice(24)),
    (r: Capture) => (r.closing += "0"),
    (r: Capture) => (r.frames[0] += "00"),
  ]) {
    const r = structuredClone(doc);
    mutate(r);
    await expect(analyze(r, matrix)).rejects.toThrow();
  }
  await expect(references(text.replace("6803", "6804"))).rejects.toThrow();
});
it("flags a well-framed disagreement even with a recomputed checksum", async () => {
  const r = structuredClone(doc);
  const m = s.rows.get("000ff")!;
  const i = doc.frames.indexOf(m.raw);
  r.frames[i] = m.raw.slice(0, -24) + "00000001" + m.raw.slice(-16);
  r.closing =
    r.closing.slice(0, -64) +
    (await sha256([r.opening, ...r.frames, ""].join("\n")));
  const changed = await analyze(r, matrix);
  expect(changed.differences.map((c) => c.key)).toEqual(["000ff"]);
  expect(changed.fixes.has("000ff")).toBe(false);
  expect(changed.first.key).toBe("000ff");
});
it("ends a cancelled session without passing it", async () => {
  const calls: string[] = [];
  await expect(
    capture(
      async (req) => {
        calls.push(req);
        return "2" + req + "00" + doc.opening.slice(16);
      },
      () => {},
      () => true,
    ),
  ).rejects.toThrow(/stopped/);
  expect(calls[1]).toBe("E" + calls[0].slice(1, 9));
});
it.skipIf(!process.env.SAMETICK_PORT)(
  "runs the browser sweep engine on physical USB through the pyserial transport",
  async () => {
    let proc: ReturnType<typeof spawn> | undefined;
    let lines: AsyncIterator<string>;
    try {
      const data = await capture(
        async (cmd) => {
          if (cmd.startsWith("B")) {
            const child = spawn(
              process.env.SAMETICK_PYTHON || "python",
              ["tools/bench.py", process.env.SAMETICK_PORT!, firmware, cmd],
              { windowsHide: true, stdio: ["pipe", "pipe", "inherit"] },
            );
            proc = child;
            lines = createInterface({ input: child.stdout })[
              Symbol.asyncIterator
            ]();
          } else if (cmd.startsWith("E")) proc!.stdin!.end();
          else proc!.stdin!.write(cmd + "\n");
          const next = await lines.next();
          if (next.done) throw Error("Missing USB response");
          return JSON.parse(next.value)[0];
        },
        () => {},
        () => false,
      );
      const fresh = await analyze(data, matrix);
      writeFileSync(".local/probe-repeat.json", JSON.stringify(data, null, 1));
      expect(fresh.differences).toHaveLength(0);
      expect(fresh.failures.length).toBe(2080);
      expect(fresh.fixes.size).toBe(2080);
    } finally {
      proc?.kill();
    }
  },
  120000,
);
