# <img src="public/symbol.svg" width="32" alt=""> Dabao Processor Lab

This browser app lets you test how four processors on a Dabao board share data. Change when they read and write, then see which messages arrive twice or go missing.

## Who read the second S in PASS?

Type **PASS**. Each letter appears on a numbered card. The last two processors read at the same time. Both get the first S, so the result still spells **PASS** even though nobody read the last card.

![Two arrows from the first S show that readers 3 and 4 both received card 03. Card 04 is still waiting.](docs/demo.png)

Click **Separate the readers**. The processors now take turns. The word stays the same, but the card numbers tell you what changed.

| When the processors read | Word returned | Cards read in processor order | Card left behind |
|---|---|---|---|
| Last two together | PASS | 01, 02, **03, 03** | **04** |
| One at a time | PASS | 01, 02, **03, 04** | None |

This matters whenever several processors share a list of tasks. Two processors could do the same task and leave another waiting. Checking only the letters would miss it.

## Try it yourself

[Start the app locally](#run-locally) and open it in Chrome.

- **With a Dabao** running the [lab firmware](docs/hardware-setup.md), type any four letters and click **Run live test**. Select **Dabao USB Serial - Dabao CDC** if asked. Click **Separate the readers** to test the same letters again.
- **Without a board**, click **See an example** to replay a recorded run. In **All tools**, choose **Reference model** to try your own letters in the browser.

[Compare the two board readings](docs/chrome-repair-pass.json) · [Demo script](submission/demo-script.md) · [Judge’s guide](submission/judging-criteria.md)

## What happens when all four processors send a message?

Four processors wrote to a queue with space for all four messages. Each reported completion, yet only one message arrived. The circuit simulation reproduced this result. When the processors took turns, all four messages arrived. [See how we tested the behavior described in the programming guide](docs/writer-finding.md).

![A four-way write with four completion tokens and one queued ID](docs/writers.png)

## Which parts of Dabao does this use?

| Part | Role in Dabao Processor Lab |
|---|---|
| Four BIO RISC-V processors | Each processor reads or sends one numbered message. Hardware events control which processors act together. |
| VexRiscv host and USB | Loads the experiments, reads queue levels and sends the actual results to Chrome or Python. |
| Hardware random number generator | Supplies a public random sample for each new hardware report. The first word normally chooses the test order. |
| Hardware crypto accelerator | Calculates a SHA-256 fingerprint as the board sends the report. |
| BIO-sim on the computer | Simulates the published BIO design. The app checks deliveries against that design. |

This is a bare-metal application. Xous and MMU isolation would be useful for separate protected applications. IRIS is for inspecting the physical die. Our test compares observable behavior with circuit simulations. The reports have no signing key, so they use no secure key storage.

## Can you check the recording?

The board uses its hardware random number generator to pick a test order. As the results leave over USB, the on-chip crypto accelerator calculates a SHA-256 fingerprint. The browser calculates it again from what arrived. Save **Full JSON**, then use **Check file** to repeat the check locally, including the decoded results and simulated references. This public checksum can reveal changed data. It cannot establish device identity or prevent deliberate replacement of both data and checksum. [What is covered](docs/verification.md).

## Check the measurements in one command

From this directory with Node 24, run the following. It needs no board, network or installed npm packages.

```sh
npm run verify:silicon
```

This rechecks the [included hardware run](public/hardware.json) and writes a fresh JSON report and Markdown table under .local. To verify the [Chrome run](docs/chrome-hardware.json) instead use `npm run verify:silicon -- --report docs/chrome-hardware.json`. For a second implementation, run `python3 tools/check_captures.py` or `py -3 tools/check_captures.py` on Windows. That checks all four sets of raw frames against the simulator logs and edge summaries, and checks assembled program hashes when the binaries are present.

| One Dabao A0 · 15 December 2026 | Seed | Matched RTL | Changed repeats | Four distinct IDs |
|---|---:|---:|---:|---:|
| [Python serial · hardware fingerprint](docs/hardware.md) | 2586847236 | 1,125 / 1,125 | 0 / 900 | 360 |
| [Chrome Web Serial · hardware fingerprint](docs/chrome-hardware.md) | 3956390544 | 1,125 / 1,125 | 0 / 900 | 360 |

Earlier firmware recorded another [Python run](docs/board-lab.md) and [Chrome run](docs/chrome-stress.md) of 1,125 trials each without hardware fingerprints. The independent Python checker checks all 4,500 frames. The table counts only the two new sessions.

Each session shuffles 225 cases five times. The cases are 75 ordered groupings each for BOAT, PASS and competing writers. All 2,250 observations matched the corresponding saved RTL run. Application checks answer a different question. Only 24 of the 75 groupings per test deliver four distinct IDs. The board reports queue contents, completion and levels. The simulator supplies clock edges. This is finite coverage of one program per direction on one board.

For a **fresh hardware run**, first read [hardware setup](docs/hardware-setup.md). Use a dedicated board already running the updated firmware, close its browser connection, install pyserial 3.5 and substitute the correct port. Set SAMETICK_PYTHON to the interpreter path if needed.

```sh
npm run verify:silicon -- --port COM14 --runs 1125
```

Add `--seed 3956390544` to reproduce the Chrome case order. The command opens a report, requests the trials and retrieves the board fingerprint after the handshake. It never installs firmware. A mismatch, invalid frame, incomplete acquisition or changed repeat yields a nonzero exit code. Use `--out .local/my-test` to set a fresh filename stem.

## Why BOAT can turn into BOBA

A queue holds **B O A T**. Cores 0 and 2 request its head on the same simulated rising edge. Both receive the first card. The FIFO advances once. Cores 1 and 3 receive O and A. In core order the deliveries spell **BOBA**. T remains.

The [manual](https://baochip.github.io/baochip-1x/print.html) describes this broadcast behavior. The chip can behave exactly as designed while an application that needs each card read once still fails.

| Requested readers in order | Dabao & BIO-sim by core | FIFO after | Exactly once |
|---|---|---|---|
| 0+1+2+3 | BBBB | OAT | Fail |
| 0+1 → 2+3 | BBOO | AT | Fail |
| 0+2 → 1 → 3 | BOBA | T | Fail |
| 0 → 1 → 2 → 3 | BOAT | Empty | Pass |

Earlier reader-only tests on the same board matched RTL on all 150 paired observations. These are separate from the stress sessions. Inspect [BOAT on silicon](public/silicon.json), [BOAT in RTL](public/rtl.json), [AABC on silicon](docs/silicon-AABC.json) and [AABC in RTL](docs/AABC.json). The real board supplied the deliveries and FIFO levels. The simulator supplied the edge traces.

We also tested all 75 timings with the custom input `hvff`. All 75 board results matched the circuit simulation. In 24 cases every card was read exactly once. Compare the [USB results](docs/chrome-hvff.json) with the [simulation traces](docs/hvff-rtl.json) using `node tools/verify-sweep.mjs docs/chrome-hvff.json docs/hvff-rtl.json`. The hardware fingerprint covers stress reports only.

## Run locally

Use Node 24 and npm. Tested on Windows with Node 24.11.0. From the repository root in PowerShell or a shell, run

```sh
npm install
npm run dev
```

Open the printed localhost URL, normally http://127.0.0.1:5173. The Windows shortcut is `./start.ps1`. For a locked install use `npm ci`. The interface uses local fonts and needs no account or external service. A production build serves the model, evidence and browser serial client. The live simulation endpoint is available only through the local development server.

1. Open **All tools**. Select **Dabao · saved sweep**. Keep input BOAT and the BOAT → BOBA preset. Click **Replay saved Dabao**. The captured USB record is available without hardware.
2. Open **View evidence**, then **Inspect** under RTL simulation. In record #18, edge 6817 shows BIO 0 and 2 reading card 01 together. The host eventually drains T. These edge numbers apply to this simulation.
3. Return to **Workbench**. Choose **Read one at a time**. This separates the shared group while preserving earlier readers. In core order you see BAOT with four distinct IDs and an empty queue. Choose **Core order** before repairing if you want BOAT. [Chrome pair](docs/chrome-repair-boat.json).
4. Select **Reference model** and try AAAA. Compare card numbers. In **Explorer**, choose **Run all 75** and open **Browse individual timings** to see which readers shared a card. Open **Change the rule or find an output** to search for a result or change how deliveries are judged.
5. Click **Try hidden PASS** in Workbench. Compare the numbers on both S cards before and after repair. The reference model uses predictions. Select **Dabao · saved sweep** for recorded physical results.
6. Open **Writers**, try **All together** then **Separate the writes**. Check the queue against the independent completion tokens. Select **Stress lab** for repeatability counts and export. To acquire new data select **Physical Dabao** and connect the board.

[Stress lab](docs/stress.png) · [Explorer screenshot](docs/explorer.png) · [Evidence screenshot](docs/evidence.png) · [Field notes](docs/research.md)

## Architecture

```text
Four numbered Unicode characters or four writer IDs + group per core
  ├─ TypeScript reference model ──────────────────────────┐
  ├─ Local Vite endpoint → Python → BIO-sim APB → FST ───┤
  ├─ Bundled or imported JSON ────────────────────────────┤
  └─ Web Serial or pyserial → TinyUSB → host CPU → BIO ──┘
                  ↓ validated v1 records
      Core-tag decoder → comparison + delivery contracts
                  ↓
      SVG replay · explorer · local history · JSON / CSV
```

Each processor appears once. Removing unused slots leaves exactly 75 ordered partitions with 1, 14, 36 and 24 arrangements across one to four groups. **75/75** BOAT RTL records matched the reference prediction for each card and remaining FIFO. All 75 extracted waveforms showed the requested groups. **24** passed exactly once and **51** failed it. This covers a discrete schedule space. It excludes arbitrary clock offsets and unrelated chip functions.

## Build live RTL

On Windows use a WSL2 distribution named Ubuntu. Run the following inside Ubuntu in the project directory, for example `cd /mnt/e/dabao-hackathon`. Use a path without spaces. Native Linux uses the same commands. Tested on Ubuntu 26.04 with Verilator 5.032, GNU RISC-V binutils 2.45.50 and Python 3.14.

```sh
sudo apt-get update
sudo apt-get install git curl build-essential verilator zlib1g-dev binutils-riscv64-unknown-elf python3 gtkwave
bash tools/setup-rtl.sh
```

The script checks out [BIO-sim 7e9c961](https://github.com/baochip/bio-sim/tree/7e9c9615e1c900c7ddae1c4645a87078b217abc3), assembles the BIO code, checks instruction fields, builds the upstream harness and runs the signature grouping. The harness downloads nlohmann/json 3.11.3. GTKWave provides fst2vcd. On the development laptop the Ubuntu GTKWave package was extracted under .local/gtk without installing its GUI. Reload the workbench and select **RTL · live**. Each run starts a fresh process. This is an on-demand simulation. The arrows and replay controls slow down the explanation. Only simulated waveforms carry clock-edge timing, and the stress test reuses saved RTL runs. The endpoint passes input on stdin. It accepts one local request at a time.

```sh
python3 tools/rtl.py BOAT 0102 --trace
python3 tools/rtl.py BOAT --trace
```

The first command captures one schedule, the second sweeps all 75. Each invocation replaces `.local/sweep.json` and retains only the last raw FST, log and JSON command file. Copy any wanted files before another run. Import the sweep via Evidence. With Node 24 in the repo root verify it using `node tools/verify-sweep.mjs .local/sweep.json`. Replace BOAT with AABC to exercise repeated letters with distinct IDs. A second [75-run AABC sweep](docs/AABC.json) is included for import. Run `node tools/verify-sweep.mjs docs/AABC.json` to check its deliveries and ordered tail. All 75 matched, with 24 exactly-once passes. This second sweep omits waveform extraction. Omit --trace for faster delivery-only runs. [Verification and protocol](docs/verification.md) explains edge extraction and masks.

To rerun all 225 cases from scratch and check the resulting data and edge lists against the saved files, run `python3 tools/recheck_rtl.py` in the same Ubuntu environment. This keeps the originals intact. The writer and PASS sweeps can be regenerated inside the simulator environment with `python3 tools/lab_rtl.py`. The script writes .local/writers-rtl.json and .local/pass-rtl.json with FST-derived edge summaries. [Verification details](docs/verification.md) cover their interpretation.

## Physical Dabao

The signed UF2 was installed and tested through a direct USB data cable. Boot1 used COM13 and the application enumerated on COM14 in this session. Your port numbers may differ. Read [board setup and risks](docs/hardware-setup.md) before changing any firmware. **The first developer boot can erase device secrets and advance permanent state.** With Dabao Processor Lab already running on a dedicated board, connect via USB data cable and select **Connect Dabao** in Chrome or Edge. After a reset, if the bootloader appears on a board with Dabao Processor Lab already installed, choose **Start installed app**, wait for the port change and connect again. The app requires a versioned CDC handshake. A saved record does not imply a current connection.

## Tests

```sh
npm run check
npm run lint
npm test
node tools/verify-sweep.mjs
node tools/verify-sweep.mjs public/silicon.json public/rtl.json
node tools/verify-sweep.mjs docs/silicon-AABC.json docs/AABC.json
npm run build
npx playwright install chromium
npm run e2e
```

The live browser test skips if the simulator is absent. The USB test skips unless SAMETICK_PORT names a dedicated board already running this firmware. For that opt-in test, close Web Serial, create .local, install pyserial and point SAMETICK_PYTHON at a Windows Python executable. The test saves its response under .local and performs no flashing.

## Evidence and scope

JSON v1 stores source, input, card IDs, grouping, build metadata, reports, queue state and timestamp. Export JSON to replay. CSV gives a summary. The local browser keeps the latest 500 observations. Imported JSON is unauthenticated. [Limitations](submission/known-limitations.md) include the unsuccessful first synchronization attempt, single-board coverage and timing scope. Next steps include replication on other boards, follow-up on the event path and finer clock offsets.

## Credits and license

Dabao Processor Lab code and artwork use the [MIT license](LICENSE). The documented behavior, processor and harness are Baochip work. [BIO-sim](https://github.com/baochip/bio-sim) and [Armstrong Subero’s SDK](https://github.com/ArmstrongSubero/dabao-sdk) are fetched separately under their own licenses. The board build uses the SDK’s CDC example, Corigine driver and TinyUSB. Preserve their notices when distributing firmware. Bricolage Grotesque, Geist and IBM Plex Mono are served from Fontsource under the SIL OFL. Lucide provides interface icons. Dependency versions are locked in package-lock.json. [Submission materials](submission/project-description.md) include a recording script and checklist.
