import { readFileSync } from "node:fs";
import {
  validate,
  compare,
  predict,
  schedules,
  check,
  contracts,
  groups,
} from "../src/core.ts";
import assert from "node:assert/strict";
const records = JSON.parse(
  readFileSync(process.argv[2] ?? "public/rtl.json", "utf8"),
);
const reference = process.argv[3]
  ? JSON.parse(readFileSync(process.argv[3], "utf8"))
  : null;
if (reference)
  assert.deepEqual(reference.map((r) => r.slots).sort(), [...schedules].sort());
assert.deepEqual(records.map((r) => r.slots).sort(), [...schedules].sort());
let pass = 0,
  traces = 0;
for (const r of records) {
  assert.equal(r.word, records[0].word);
  if (reference) {
    const rtl = reference.find((t) => t.slots === r.slots);
    assert.equal(r.source, "board");
    assert.equal(rtl.source, "rtl");
    assert.equal(compare(r, rtl), "Pass", "Silicon vs RTL " + r.slots);
  }
  assert.equal(compare(validate(r), predict(r.word, r.slots)), "Pass", r.slots);
  if (check(r, contracts[0]).verdict === "Pass") pass++;
  if (r.edges) {
    traces++;
    assert.deepEqual(
      r.edges.filter((e) => e.cores.length).map((e) => e.cores),
      groups(r.slots),
    );
    assert.deepEqual(
      r.edges.map((e) => e.head),
      r.jobs,
    );
    assert.deepEqual(
      r.edges.map((e) => e.level),
      [4, 3, 2, 1],
    );
    assert.ok(r.edges.every((e) => e.readEnable === 1));
  }
}
console.log(
  records[0].word,
  records.length,
  "matches,",
  pass,
  "exactly-once passes,",
  traces,
  "traces checked",
  reference ? "· all physical observations matched RTL" : "",
);
