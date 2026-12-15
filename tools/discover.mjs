import { readFileSync, writeFileSync } from "node:fs";
import { analyze, references } from "../src/discovery.ts";
import { report } from "../src/discoveryReport.ts";

const [path = "public/probe-board.json", key, output] = process.argv.slice(2);
const matrix = await references(readFileSync("public/probe-rtl.json", "utf8"));
const s = await analyze(JSON.parse(readFileSync(path, "utf8")), matrix);
const row = key ? s.rows.get(key) : s.first;
if (!row)
  throw Error("Expected depth 0–4 then four delays 0–3 or f for parked cores");
const markdown = report(s, row);
if (output) writeFileSync(output, markdown);
else console.log(markdown);
if (s.differences.length || s.fixes.size !== s.failures.length)
  process.exitCode = 1;
