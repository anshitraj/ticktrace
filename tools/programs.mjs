import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import assert from "node:assert/strict";
import { examples, compile, request, inspectTrial } from "../src/program.ts";
import { memo, mutate, packet, signature, verifyRequest } from "../src/memo.ts";
const args = process.argv.slice(2);
const port = args[args.indexOf("--port") + 1];
const capture = args.includes("--port");
const fresh = args.includes("--rtl");
const file = "public/programs.json";
const records =
  capture || fresh
    ? { timestamp: new Date().toISOString(), trials: [], signatures: [] }
    : JSON.parse(readFileSync(file));
const shell =
  process.platform === "win32"
    ? ["wsl", "-d", "Ubuntu", "--", "python3"]
    : ["python3"];
const sim = (program) =>
  JSON.parse(
    execFileSync(shell[0], [...shell.slice(1), "tools/kernel_rtl.py"], {
      input: JSON.stringify(program),
      timeout: 25000,
    }),
  );
const python = process.env.SAMETICK_PYTHON || "python";
const board = capture
  ? spawn(python, ["tools/app_usb.py", port], {
      stdio: ["pipe", "pipe", "inherit"],
    })
  : null;
const stream = board && createInterface({ input: board.stdout });
async function exchange(request) {
  const line = once(stream, "line", { signal: AbortSignal.timeout(8000) });
  board.stdin.write(request + "\n");
  return { request, reply: (await line)[0] };
}
try {
  if (fresh || capture) {
    for (const e of examples) {
      for (const offsets of ["0000", "0123"]) {
        const program = {
          mode: e.mode,
          inputs: e.inputs,
          offsets,
          words: compile(e.source),
        };
        const t = { program, rtl: sim(program) };
        if (capture) t.usb = await exchange(request(program));
        records.trials.push(t);
      }
    }
    if (capture) {
      for (const value of [memo, mutate(memo)])
        records.signatures.push({
          value,
          usb: await exchange(verifyRequest(packet(value))),
        });
    }
  }
  assert.equal(records.trials.length, 10);
  for (const trial of records.trials) {
    const t = await inspectTrial(trial);
    console.log(
      trial.program.offsets,
      "model",
      t.model.fifo,
      t.model.events,
      "RTL latch/status",
      t.rtl.events,
      t.rtl.status,
      "USB",
      t.board ?? "absent",
    );
    assert.ok(t.agrees);
  }
  if (capture || !fresh) {
    assert.ok(records.trials.every((t) => t.usb));
    assert.equal(records.signatures.length, 2);
    for (const item of records.signatures) {
      const s = await signature(item.value, item.usb);
      assert.equal(s.board, s.browser);
      assert.equal(s.board, item.value === memo);
      console.log("Memo signature", s);
    }
  }
  if (capture) {
    for (const word of [
      "0000006f",
      "00002003",
      "00000073",
      "00000e13",
      "01400213",
    ]) {
      const invalid = request(records.trials[0].program).slice(0, 30) + word;
      assert.equal((await exchange(invalid)).reply.slice(74, 76), "21");
    }
    console.log("Firmware rejected five forbidden encodings");
    if (args.includes("--sweep")) {
      const archive = [];
      for (const index of [0, 1, 2, 3]) {
        const base = records.trials[2 * index].program;
        for (let i = 0; i < 256; i++) {
          const program = { ...base, offsets: i.toString(4).padStart(4, "0") };
          const usb = await exchange(request(program));
          const t = await inspectTrial({ program, usb });
          assert.ok(t.agrees, JSON.stringify(t));
          archive.push(usb);
        }
      }
      writeFileSync(".local/program-sweep.json", JSON.stringify(archive));
      console.log("Matched 1,024 live schedule checks");
    }
  }
  if (capture || fresh)
    writeFileSync(
      capture ? file : ".local/program-rtl.json",
      JSON.stringify(records, null, 2) + "\n",
    );
} finally {
  board?.stdin.end();
}
