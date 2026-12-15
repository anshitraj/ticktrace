// Headless Chromium cannot use the OS chooser. Forward each original line to the physical CDC port.
import { chromium, expect } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
const port = process.env.SAMETICK_PORT;
if (!port) throw Error("Choose an application port via SAMETICK_PORT.");
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const size = { width: 1440, height: 1152 };
const ctx = await b.newContext({
  viewport: size,
  recordVideo: { dir: ".local", size },
  reducedMotion: "reduce",
});
const p = await ctx.newPage();
const board = spawn(
  process.env.SAMETICK_PYTHON || "python",
  ["tools/app_usb.py", port],
  { stdio: ["pipe", "pipe", "inherit"] },
);
const serial = createInterface({ input: board.stdout }),
  log = [];
const cues = [];
let start = 0,
  finish = 0;
const time = () =>
  new Date(Date.now() - start).toISOString().slice(11, 23).replace(".", ",");
const say = async (text, ms = 3500) => {
  cues.push({ at: time(), text });
  await p.waitForTimeout(ms);
};
const click = (name) => p.getByRole("button", { name, exact: true }).click();
try {
  await p.exposeFunction("bench", async (request) => {
    if (!/^([HPM][0-9a-f]+)$/.test(request))
      throw Error("Only application requests are allowed");
    const line = once(serial, "line", { signal: AbortSignal.timeout(7000) });
    board.stdin.write(request + "\n");
    const reply = (await line)[0];
    log.push({ request, reply });
    return reply + "\n";
  });
  await p.addInitScript(() => {
    const stream = new TransformStream(),
      writer = stream.writable.getWriter();
    const device = {
      getInfo: () => ({ usbVendorId: 0x1209, usbProductId: 1 }),
      open: async () => {},
      close: async () => {},
      setSignals: async () => {},
      addEventListener: () => {},
      readable: stream.readable,
      writable: new WritableStream({
        async write(bytes) {
          const q = new TextDecoder().decode(bytes).trim();
          const response = await window.bench(q);
          void writer.write(new TextEncoder().encode(response));
        },
      }),
    };
    Object.defineProperty(navigator, "serial", {
      value: { requestPort: async () => device },
    });
  });
  await p.goto("http://127.0.0.1:5173/", { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.locator("canvas").first().waitFor({ state: "visible" });
  start = Date.now();
  await say(
    "Two crates are too warm. Why does a real Dabao A0 miss both alerts?",
  );
  const area = await p.locator(".boardViewer canvas").boundingBox();
  const x = area.x + area.width / 2,
    y = area.y + area.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 32, y + 15, { steps: 12 });
  await p.mouse.up();
  await say(
    "Four BIO cores share one event register. We read it live over USB through pyserial.",
    3900,
  );
  await p.mouse.dblclick(x, y);
  await click("Chip apps");
  await click("Connect Dabao");
  await expect(p.locator(".appTitle").first()).toContainText("USB connected");
  await say(
    "These are sample temperatures. Two of the four crates are over 8 °C.",
    3400,
  );
  await click("Run on Dabao");
  await expect(p.locator(".appResults")).toContainText(
    "2 of 2 alerts received",
    { timeout: 30000 },
  );
  await p.screenshot({ path: ".local/apps.png" });
  await say(
    "All four cores finish. Both alerts vanish. Stagger the writes and both arrive.",
    4200,
  );
  await say(
    "The board matches the RTL latch. The simulator status read differs. We preserve both.",
    4300,
  );
  await click("Sweep 256 · USB");
  await expect(p.locator(".sweepMap")).toContainText("184 of 256", {
    timeout: 30000,
  });
  await say(
    "On this board 184 of 256 schedules lost at least one alert. Each square is a USB trial.",
    4500,
  );
  await click("Custom BIO");
  await p
    .locator("textarea")
    .fill("addi x5, x4, 9\nslli x4, x5, 2\nor   x4, x4, x1");
  await say(
    "Change the assembly. Add nine to each reading and tag it with the core ID.",
    3600,
  );
  await click("Run on Dabao");
  await expect(p.locator(".appResults")).toContainText("48 · 73 · 146 · 363", {
    timeout: 30000,
  });
  await say(
    "One packet arrives, then four. The model and fresh BIO-sim run agree with USB.",
    4400,
  );
  await click("Solana Devnet");
  await say(
    "Now fetch a real finalized Solana Devnet transaction and send its bytes to Dabao.",
    3700,
  );
  await click("Verify on Dabao");
  await expect(p.locator(".appResults")).toContainText("Signature rejected", {
    timeout: 30000,
  });
  await expect(p.locator(".appResults")).toContainText("Signature matches");
  await expect(p.locator(".appResults")).toContainText("Both checks passed");
  await p.screenshot({ path: ".local/devnet.png" });
  await say(
    "Dabao and WebCrypto agree. One changed signature bit fails. The RPC reports finality.",
    5500,
  );
  const download = p.waitForEvent("download");
  await click("Export");
  await (await download).saveAs(".local/film-devnet.json");
  await click("Disconnect");
  finish = Date.now();
  if (log.length !== 263)
    throw Error("Unexpected USB frame count " + log.length);
  writeFileSync(".local/film-frames.json", JSON.stringify(log) + "\n");
} finally {
  board.stdin.end();
  await ctx.close();
  await b.close();
}
const end = time();
writeFileSync(
  "docs/apps.srt",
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
const trim = Math.max(0, duration - (finish - start) / 1000);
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
    "pad=1440:1260:0:0:color=0x031d11,subtitles=docs/apps.srt:force_style='Fontname=Arial,Fontsize=8,Outline=0,Shadow=0,MarginV=9,PrimaryColour=&H00FFFFFF'",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "18",
    "-preset",
    "veryfast",
    "-movflags",
    "+faststart",
    "docs/apps.mp4",
  ],
  { stdio: "inherit" },
);
console.log(log.length, "USB frames", duration, "seconds");
