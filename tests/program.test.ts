import { it, expect, vi } from "vitest";
import { auditDevnet, checkDevnet, genesis } from "../src/devnet";
import { readFileSync } from "node:fs";
import {
  compile,
  examples,
  execute,
  inspectTrial,
  predictProgram,
  repair,
  request,
} from "../src/program";
import { memo, mutate, packet, signature } from "../src/memo";
const evidence = JSON.parse(readFileSync("public/programs.json", "utf8"));
it("assembles the alert predicate and separates tied schedules stably", () => {
  expect(compile(examples[0].source)).toEqual([
    0x05123293, 0x0012c293, 0x00129233,
  ]);
  const p = {
    mode: 1,
    offsets: "1010",
    inputs: [80, 81, 79, 100],
    words: compile(examples[0].source),
  };
  expect(execute(p)).toEqual([0, 2, 0, 8]);
  expect(predictProgram(p).events).toBe(2);
  expect(repair(p).offsets).toBe("2031");
  expect(predictProgram(repair(p)).events).toBe(10);
});
it("rejects forbidden registers, controls, encodings, immediates and sizes", () => {
  for (const source of [
    "lw x4, x4, 1",
    "0000006f",
    "00000073",
    "addi x4, x0, 20",
    "addi x5, x0, -2049",
    "srai x5, x0, 32",
    "add x17, x1, x0",
    "add x4, x1, x27",
    "add x4, x1, x33",
    "00000203",
    "40221213",
    "",
    "add x4, x1, x0\n".repeat(13),
  ])
    expect(() => compile(source)).toThrow();
});
it("round trips the saved USB/RTL programs and refuses altered frames", async () => {
  expect(evidence.trials).toHaveLength(10);
  for (const [i, t] of evidence.trials.entries()) {
    const e = examples[Math.floor(i / 2)];
    expect(t.program).toEqual({
      mode: e.mode,
      inputs: e.inputs,
      offsets: i % 2 ? "0123" : "0000",
      words: compile(e.source),
    });
    expect((await inspectTrial(t)).agrees).toBe(true);
    expect(request(t.program, t.usb.request.slice(1, 9))).toBe(t.usb.request);
    await expect(
      inspectTrial({
        ...t,
        usb: { ...t.usb, reply: t.usb.reply.slice(0, -1) },
      }),
    ).rejects.toThrow();
    await expect(
      inspectTrial({ ...t, program: { ...t.program, offsets: "3321" } }),
    ).rejects.toThrow();
  }
  const t = evidence.trials[1];
  expect(t.rtl.status).toBe(0);
  expect(t.rtl.events).toBe(10);
  expect(
    (await inspectTrial({ ...t, rtl: { ...t.rtl, events: 1 } })).agrees,
  ).toBe(false);
});
it("replays all arithmetic encodings against physical and RTL evidence", async () => {
  const rows = JSON.parse(readFileSync("docs/alu.json", "utf8"));
  expect(rows).toHaveLength(19);
  for (const row of rows) {
    expect(compile(row.source)).toEqual(row.program.words);
    expect(row.usb).toBeTruthy();
    expect((await inspectTrial(row)).agrees).toBe(true);
  }
});
it("checks the original memo, a single-bit change and malformed packets", async () => {
  const [valid, bad] = evidence.signatures;
  expect(valid.value).toBe(memo);
  expect(bad.value).toBe(mutate(memo));
  expect(await signature(memo, valid.usb)).toEqual({
    browser: true,
    board: true,
  });
  expect(await signature(bad.value, bad.usb)).toEqual({
    browser: false,
    board: false,
  });
  await expect(signature(memo, bad.usb)).rejects.toThrow();
  for (const v of [
    "",
    memo.slice(0, -4),
    memo + "AAAA",
    btoa("\x02" + atob(memo).slice(1)),
  ])
    expect(() => packet(v)).toThrow();
});
it("rechecks all four physical sweeps and counts lost alerts", async () => {
  const frames = JSON.parse(readFileSync("docs/program-sweep.json", "utf8"));
  expect(frames).toHaveLength(1024);
  const hist = [0, 0, 0];
  for (const [i, usb] of frames.entries()) {
    const program = {
      ...evidence.trials[Math.floor(i / 256) * 2].program,
      offsets: (i % 256).toString(4).padStart(4, "0"),
    };
    const result = await inspectTrial({ program, usb });
    expect(result.agrees).toBe(true);
    if (i < 256)
      hist[
        Number(!!(result.board!.events & 2)) +
          Number(!!(result.board!.events & 8))
      ]++;
  }
  expect(hist).toEqual([28, 156, 72]);
});
it("rechecks every live screen recording frame, including the custom edit", async () => {
  const log = JSON.parse(readFileSync("docs/app-film-frames.json", "utf8"));
  expect(log.length).toBe(263);
  const { firmware } = await import("../src/core.ts");
  expect(log[0].reply).toBe("1" + log[0].request + firmware + "00");
  for (let i = 1; i <= 260; i++) {
    const custom = i > 258;
    const base = evidence.trials[custom ? 8 : 0].program;
    const offsets =
      i === 1 || i === 259
        ? "0000"
        : i === 2 || i === 260
          ? "0123"
          : (i - 3).toString(4).padStart(4, "0");
    const words = custom
      ? compile("addi x5, x4, 9\nslli x4, x5, 2\nor x4, x4, x1")
      : base.words;
    expect(
      (
        await inspectTrial({
          program: { ...base, offsets, words },
          usb: log[i],
        })
      ).agrees,
    ).toBe(true);
  }
  const report = JSON.parse(readFileSync("docs/devnet.json", "utf8"));
  await auditDevnet(report);
  expect(report.checks.map((c: { usb: unknown }) => c.usb)).toEqual(
    log.slice(261),
  );
});
it("rejects invalid Devnet receipts and changed USB verdicts", async () => {
  const proof = JSON.parse(readFileSync("docs/devnet.json", "utf8"));
  for (const [key, value] of [
    ["id", "wrong"],
    ["genesis", "wrong"],
    ["commitment", "processed"],
    ["slot", -1],
  ]) {
    await expect(
      auditDevnet({ ...proof, tx: { ...proof.tx, [key]: value } }),
    ).rejects.toThrow();
  }
  proof.checks[1].usb.reply = proof.checks[1].usb.reply.slice(0, -2) + "01";
  await expect(auditDevnet(proof)).rejects.toThrow();
});
it("never falls back to a recording on network, cluster, transaction or finality failures", async () => {
  const proof = JSON.parse(readFileSync("docs/devnet.json", "utf8"));
  const good = {
    slot: proof.tx.slot,
    blockTime: proof.tx.blockTime,
    version: "legacy",
    transaction: [proof.tx.value, "base64"],
    meta: { err: null },
  };
  const send = vi.fn();
  try {
    for (const bad of [
      null,
      { ...good, meta: { err: "failed" } },
      { ...good, version: 0 },
      { ...good, transaction: [memo, "base64"] },
    ]) {
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({ jsonrpc: "2.0", id: 1, result: genesis }),
        )
        .mockResolvedValueOnce(
          Response.json({ jsonrpc: "2.0", id: 1, result: bad }),
        );
      vi.stubGlobal("fetch", fetcher);
      await expect(checkDevnet(proof.tx.id, send)).rejects.toThrow();
      expect(
        JSON.parse(fetcher.mock.calls[1][1].body).params[1].commitment,
      ).toBe("finalized");
    }
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ jsonrpc: "2.0", id: 1, result: "mainnet" }),
        ),
    );
    await expect(checkDevnet(proof.tx.id, send)).rejects.toThrow("cluster");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 429 })),
    );
    await expect(checkDevnet("", send)).rejects.toThrow("rate limited");
    expect(send).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
