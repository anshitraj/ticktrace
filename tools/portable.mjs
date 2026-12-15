// Produce a disconnected, read-only viewer using the same analyzer as the live app.
import { build } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { references, analyze } from "../src/discovery.ts";
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const apps = process.argv.includes("--apps");
const rtl = read("public/probe-rtl.json");
const usb = read("public/probe-board.json");
await analyze(JSON.parse(usb), await references(rtl));
const { output } = await build({
  configFile: false,
  publicDir: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    write: false,
    assetsInlineLimit: 200000,
    cssCodeSplit: false,
    rollupOptions: {
      input: apps ? "src/portable-apps.tsx" : "src/portable.tsx",
      output: { format: "iife", inlineDynamicImports: true },
    },
  },
});
const js = output.find((x) => x.type === "chunk").code;
const css = output.find((x) => x.fileName.endsWith(".css")).source;
if (
  output.length !== 2 ||
  /<\/script/i.test(js) ||
  /url\((?!["']?data:)/.test(css)
)
  throw Error("Expected self-contained script and stylesheet");
const licenses = [
  "",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "@fontsource-variable/geist",
  "@fontsource-variable/bricolage-grotesque",
  "@fontsource/ibm-plex-mono",
]
  .map(
    (p) =>
      (p || "Dabao Processor Lab") +
      "\n" +
      read(p ? "node_modules/" + p + "/LICENSE" : "LICENSE"),
  )
  .join("\n\n");
const html = [
  '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Dabao Processor Lab · ' +
    (apps ? "Chip apps" : "Discover") +
    "</title>",
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'\">",
  "<style>" + css + '</style></head><body><div id="app"></div>',
  "<noscript>Enable JavaScript to check the recorded USB frames.</noscript>",
  apps
    ? '<script type="application/json" id="programs">' +
      read("public/programs.json").replaceAll("<", "\\u003c") +
      '</script><script type="application/json" id="devnet">' +
      read("docs/devnet.json").replaceAll("<", "\\u003c") +
      "</script>"
    : '<script type="application/json" id="probe-rtl">' +
      rtl.replaceAll("<", "\\u003c") +
      "</script>",
  apps
    ? ""
    : '<script type="application/json" id="probe-board">' +
      usb.replaceAll("<", "\\u003c") +
      "</script>",
  "<script>" + js + "</script>",
  '<details style="max-width:90%;margin:1em auto"><summary>Third-party notices and license</summary><pre style="white-space:pre-wrap">' +
    licenses.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
    "</pre></details></body></html>",
].join("\n");
writeFileSync(
  apps ? "submission/ChipApps.html" : "submission/Discover.html",
  html + "\n",
);
