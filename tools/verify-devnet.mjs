import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { firmware } from "../src/core.ts";
import { auditDevnet, checkDevnet, explorer } from "../src/devnet.ts";

const args = process.argv.slice(2);
const live = args[0] === "--live";
let report;
if (live) {
  const port = process.env.SAMETICK_PORT;
  if (!port) throw Error("Set SAMETICK_PORT to the lab USB application port.");
  report = await checkDevnet(
    args[1] || "",
    async (request) =>
      execFileSync(
        process.env.SAMETICK_PYTHON || "python",
        ["tools/usb_probe.py", port, firmware, request],
        { encoding: "utf8", timeout: 8500, windowsHide: true },
      ).trim(),
    console.log,
  );
} else {
  report = JSON.parse(
    readFileSync(
      args.find((s) => s !== "--online") || "docs/devnet.json",
      "utf8",
    ),
  );
}
await auditDevnet(report, args.includes("--online"));
if (live)
  writeFileSync(
    ".local/latest-devnet.json",
    JSON.stringify(report, null, 2) + "\n",
  );
console.log(
  live ? "Live board" : "Saved USB replies",
  args.includes("--online")
    ? "· Devnet packet and slot rechecked"
    : live
      ? "· Fresh Devnet lookup"
      : "· Offline check only",
);
console.log(
  "Original accepted, changed signature rejected. Slot",
  report.tx.slot,
);
console.log(explorer(report.tx.id));
