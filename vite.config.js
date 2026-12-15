import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { defineConfig } from "vite";
let running = false;
export default defineConfig({
  plugins: [
    {
      name: "local-bio",
      configureServer(server) {
        server.middlewares.use("/api/bio", async (req, res) => {
          const available =
            existsSync(".local/bio-sim/build/bio_sim") &&
            existsSync(".local/read.bin");
          res.setHeader("Content-Type", "application/json");
          if (req.method === "GET")
            return res.end(JSON.stringify({ available }));
          if (
            !available ||
            running ||
            req.method !== "POST" ||
            req.headers["content-type"] !== "application/json" ||
            req.headers.origin !== "http://" + req.headers.host ||
            !/^127\.0\.0\.1:\d+$|^localhost:\d+$/.test(req.headers.host)
          ) {
            res.statusCode = 403;
            return res.end("{}");
          }
          let data = "";
          for await (const chunk of req) {
            data += chunk;
            if (data.length > 512) {
              res.statusCode = 413;
              return res.end("{}");
            }
          }
          try {
            const { word, slots, kind, probe, program } = JSON.parse(data);
            if (kind === "kernel") {
              if (!program || !existsSync(".local/kernel.bin")) throw Error();
            } else if (kind === "probe") {
              if (
                typeof probe !== "string" ||
                !/^[0-4][0123f]{4}$/.test(probe) ||
                probe.endsWith("ffff")
              )
                throw Error();
            } else if (
              typeof word !== "string" ||
              [...word].length !== 4 ||
              /[\p{Cc}\p{Cs}]/u.test(word) ||
              typeof slots !== "string" ||
              !/^[0-3]{4}$/.test(slots) ||
              [...new Set(slots)].sort().join("") !==
                "0123".slice(0, new Set(slots).size)
            )
              throw Error();
            running = true;
            const args =
              kind === "kernel"
                ? ["python3", "tools/kernel_rtl.py"]
                : kind === "probe"
                  ? ["python3", "tools/probe_rtl.py", probe]
                  : ["python3", "tools/rtl.py", "--stdin"];
            if (process.platform === "win32")
              args.unshift("wsl", "-d", "Ubuntu", "--");
            const child = execFile(
              args[0],
              args.slice(1),
              { timeout: 25000, windowsHide: true },
              (err, out, stderr) => {
                running = false;
                if (err) {
                  res.statusCode = 500;
                  res.end(JSON.stringify({ error: stderr || err.message }));
                } else res.end(out);
              },
            );
            child.stdin.on("error", () => {});
            child.stdin.end(
              JSON.stringify(
                kind === "kernel" ? program : { word, slots, kind },
              ),
            );
          } catch {
            running = false;
            res.statusCode = 400;
            res.end("{}");
          }
        });
      },
    },
  ],
});
