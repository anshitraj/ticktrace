import {
  controls,
  shrink,
  revision,
  referenceHash,
  type Case,
  type Sweep,
} from "./discovery.ts";
export const guide =
  "https://github.com/baochip/baochip-1x/blob/750f0e844bfd0a1bb238aa40c99ee1949e3f7ed5/docs/src/ch02-00-bio-overview.md#L123-L127";
export const circuit =
  "https://github.com/baochip/bio-sim/blob/" +
  revision +
  "/rtl/bio_bdma.sv#L695-L756";
export const ids = (writers: number[]) =>
  writers.map((n) => "C" + n).join(" · ") || "none";
export function evidence(s: Sweep, root: Case) {
  const minimal = shrink(root, s.rows);
  const cases = [
    root,
    s.fixes.get(root.key),
    minimal,
    ...(minimal ? controls(minimal, s.rows) : []),
    minimal && s.fixes.get(minimal.key),
  ];
  return [...new Set(cases.filter((c): c is Case => !!c))];
}
export function report(s: Sweep, root: Case) {
  const min = shrink(root, s.rows);
  return [
    "# Dabao Processor Lab · FIFO writer experiment",
    "",
    "Capture time supplied by host · " + s.doc.timestamp,
    "",
    s.rows.size +
      " unique configurations, " +
      s.differences.length +
      " board/RTL disagreements, " +
      s.failures.length +
      " delivery failures, " +
      s.fixes.size +
      " cases with verified alternate timings.",
    "",
    "The [programming guide](" +
      guide +
      ") describes waiting under contention. We test the consequence that each completed writer leaves its ID once when capacity suffices. The separate [RTL comparison](" +
      circuit +
      ") checks FIFO levels, queued data and completion tokens.",
    "",
    "Selected " +
      root.key +
      (min
        ? ". Smallest matching loss in the bounded reduction search " +
          min.key +
          "."
        : "."),
    "Key = number of preloaded markers, then C0–C3 instruction offsets. f parks a core after rendezvous. Offsets count NOP instructions. The repair moves writes within a fixed four-instruction window. Earlier groups stay earlier, ties use core ID.",
    "",
    "| Case | Completed | Board additions | RTL additions | Delivery | Board vs RTL | Verified alternative |",
    "|---|---|---|---|---|---|---|",
    ...evidence(s, root).map((c) =>
      [
        "",
        c.key,
        ids(c.acks),
        ids(c.queued),
        ids(c.rtl),
        c.delivered ? "Pass" : "Fail",
        c.matches ? "Match" : "Mismatch",
        s.fixes.get(c.key)?.key ?? "—",
        "",
      ].join("|"),
    ),
    "",
    "## Reproduction and measurements",
    "",
    ...s.rules.map(
      (r) =>
        "- " +
        r.name +
        " · " +
        r.matches +
        "/" +
        s.rows.size +
        (r.example ? " · counterexample " + r.example : ""),
    ),
    "",
    ...evidence(s, root).flatMap((c) => [
      "### " + c.key,
      "",
      "    python3 tools/probe_rtl.py " + c.key,
      "",
      "USB frame",
      "",
      "    " + c.raw,
      "",
      "Simulated edges · edge, request mask, prior depth, write enable, data, stall mask",
      "",
      ...c.edges.map((e) => "    " + e.join(", ")),
      "",
    ]),
    "Hardware SHA-256 of opening and ordered frames (LF included)",
    "",
    "    " + s.digest,
    "",
    "Published RTL sweep SHA-256 (LF text)",
    "",
    "    " + referenceHash,
    "",
    "Save the full JSON alongside this report. Run python3 tools/probe_board.py --file CAPTURE.json from the project checkout. The public checksum cannot authenticate the origin of a recording. Only simulation provides clock edges. This experiment covers a single FIFO, bounded offsets and no concurrent host accesses. Additional silicon revisions and other loads need separate testing.",
    "",
  ].join("\n");
}
