// Film the recorded sweep in the actual app, followed by an on-demand RTL check.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const url = process.env.LAB_URL || "http://127.0.0.1:5173";
const b = await chromium.launch();
const size = { width: 1440, height: 1040 };
const ctx = await b.newContext({
  viewport: size,
  recordVideo: { dir: ".local", size },
  reducedMotion: "reduce",
});
const p = await ctx.newPage();
const cues = [];
let start = 0;
const time = () =>
  new Date(Date.now() - start).toISOString().slice(11, 23).replace(".", ",");
const say = async (text, ms = 4300) => {
  cues.push({ at: time(), text });
  await p.waitForTimeout(ms);
};
const click = (name) => p.getByRole("button", { name, exact: true }).click();
try {
  await p.goto(url + "/#discover", { waitUntil: "networkidle" });
  await p.locator(".probeConclusion").waitFor();
  await p.evaluate(() => document.fonts.ready);
  start = Date.now();
  await p.screenshot({ path: "docs/discover.png" });
  await say(
    "Four cores wrote to a queue with four free slots. Only one ID arrived.",
  );
  await say(
    "These are recorded USB results from one Dabao A0. Every test matched the simulated circuit.",
    5600,
  );
  await click("Minimize");
  await p.screenshot({ path: "docs/minimal.png" });
  await say(
    "Park two cores. Empty the queue. Two writers still report success, but only C0 arrives.",
    5300,
  );
  await say(
    "At simulated edge 6803 both cores wrote. Neither stalled. The guide says contenders wait.",
    5300,
  );
  await click("Verify repair");
  await say(
    "Move C1’s write one instruction later. Now both IDs arrive.",
    4500,
  );
  await p
    .locator(".probeRules")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await say(
    "One rule predicted every queue. For each shared offset, the lowest core ID wins.",
    5200,
  );
  await p
    .locator(".probeTable")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await say(
    "Each writer also passed on its own. The table includes both controls and both repairs.",
    5000,
  );
  await click("Rerun BIO-sim");
  await say(
    "Now rerun these six cases against the published RTL in Verilator.",
    4800,
  );
  await p
    .getByText(/Fresh BIO-sim results match all 6/)
    .waitFor({ timeout: 90000 });
  await p.getByText(/Simulated clock edges and raw USB frame/).click();
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await say(
    "The repaired writes are four simulated clocks apart. USB measures delivery, not clock edges.",
    5500,
  );
  await say(
    "Export the measurements and the report to reproduce the experiment.",
    3900,
  );
} finally {
  await ctx.close();
  await b.close();
}
const end = time();
writeFileSync(
  "docs/discover.srt",
  cues
    .map((cue, i) =>
      [i + 1, cue.at + " --> " + (cues[i + 1]?.at || end), cue.text, ""].join(
        "\n",
      ),
    )
    .join("\n"),
);
const path = await p.video().path();
const duration = Number(
  execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
    { encoding: "utf8" },
  ),
);
const trim = Math.max(0, duration - (Date.now() - start) / 1000);
execFileSync(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-y",
    "-ss",
    trim.toFixed(3),
    "-i",
    path,
    "-vf",
    "pad=1440:1140:0:0:color=0x031d11,subtitles=docs/discover.srt:force_style='Fontname=Arial,Fontsize=8,Outline=0,Shadow=0,MarginV=9,PrimaryColour=&H00FFFFFF'",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "18",
    "-preset",
    "veryfast",
    "-movflags",
    "+faststart",
    "docs/discover.mp4",
  ],
  { stdio: "inherit" },
);
