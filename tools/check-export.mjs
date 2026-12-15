// Recompute every result from a Chip apps JSON export. Ignore UI labels as evidence.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compile, inspectTrial, repair } from "../src/program.ts";
import { memo, mutate, signature } from "../src/memo.ts";
import { auditDevnet } from "../src/devnet.ts";
const doc = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { rows, signatures, source } = doc;
if (doc.format === "dabao-devnet-1") {
  const online = process.argv.includes("--online");
  await auditDevnet(doc, online);
  console.log(
    "Saved USB and WebCrypto checks passed",
    online ? "· Devnet bytes and slot confirmed" : "· Offline only",
  );
} else if (signatures.length) {
  assert.equal(rows.length, 0);
  assert.equal(source, "Ed25519");
  if (signatures[0].value === memo) {
    assert.equal(signatures.length, 2);
    assert.equal(signatures[1].value, mutate(memo));
  } else assert.equal(signatures.length, 1);
  for (const row of signatures) {
    const check = await signature(row.value, row.usb);
    assert.equal(check.browser, row.browser);
    assert.equal(check.board, row.board);
    if (row.usb) assert.equal(check.board, check.browser);
    console.log(
      row.usb ? "USB + WebCrypto" : "WebCrypto only",
      check.browser ? "match" : "reject",
    );
  }
} else {
  const first = rows[0].program,
    words = compile(source);
  assert.deepEqual(words, first.words);
  if (doc.sweep) assert.ok(rows.length >= 1 && rows.length <= 256);
  else assert.equal(rows.length, 2);
  let usb = 0,
    rtl = 0,
    diff = 0;
  for (const [i, row] of rows.entries()) {
    const program = doc.sweep
      ? { ...first, offsets: i.toString(4).padStart(4, "0") }
      : i
        ? repair(first)
        : first;
    assert.deepEqual(row.program, program);
    const check = await inspectTrial(row);
    assert.deepEqual(row.model, check.model);
    assert.deepEqual(row.board, check.board);
    assert.ok(check.agrees, "Model mismatch at " + program.offsets);
    if (row.usb) usb++;
    if (row.rtl) {
      rtl++;
      if (row.rtl.status !== row.rtl.events) diff++;
    }
  }
  console.log(
    rows.length,
    "model checks,",
    usb,
    "USB replies,",
    rtl,
    "RTL observations,",
    diff,
    "latch/status differences",
  );
  if (doc.sweep && rows.length !== 256) console.log("Partial sweep");
}
