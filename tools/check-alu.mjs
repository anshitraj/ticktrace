import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { compile, inspectTrial, request, mnemonics } from "../src/program.ts";
import { firmware } from "../src/core.ts";
import assert from "node:assert/strict";
const cli =
  process.platform === "win32"
    ? ["wsl", "-d", "Ubuntu", "--", "python3"]
    : ["python3"];
const port = process.env.SAMETICK_PORT,
  python = process.env.SAMETICK_PYTHON || "python";
const records = [];
for (const op of mnemonics) {
  const last = op.includes("i")
    ? op.startsWith("s") && !op.startsWith("slt")
      ? "3"
      : "-17"
    : "x6";
  const source = "slli x5, x4, 16\naddi x6, x1, 1\n" + op + " x4, x5, " + last;
  const program = {
    mode: 0,
    inputs: [0, 32767, 32768, 65535],
    offsets: "0123",
    words: compile(source),
  };
  const q = request(program);
  const rtl = JSON.parse(
    execFileSync(cli[0], [...cli.slice(1), "tools/kernel_rtl.py"], {
      input: JSON.stringify(program),
      timeout: 25000,
    }),
  );
  const usb = port
    ? {
        request: q,
        reply: execFileSync(python, ["tools/usb_probe.py", port, firmware, q], {
          encoding: "utf8",
          timeout: 8000,
        }).trim(),
      }
    : undefined;
  const row = { source, program, rtl, usb };
  const checked = await inspectTrial(row);
  console.log(
    op,
    checked.agrees ? "OK" : "DIFF",
    checked.model.fifo,
    checked.board?.fifo,
  );
  assert.ok(checked.agrees);
  records.push(row);
}
writeFileSync(".local/alu.json", JSON.stringify(records, null, 2) + "\n");
