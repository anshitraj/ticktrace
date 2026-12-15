# Four channels, two missing alerts

[Captioned live demo](apps.mp4) · [Offline app](https://github.com/anshitraj/ticktrace/raw/refs/heads/main/submission/ChipApps.html) · [USB and RTL examples](../public/programs.json) · [1,024 physical trials](program-sweep.json)

![The same two alerts disappear and return on the connected board](apps.png)

## Try it in a minute

Open the downloaded HTML and click **Replay recording**. Four sample readings represent cold shipments. Crates 2 and 4 exceed the example threshold of 8.0 °C. In slot pattern `0000` both alerts vanish. In `0123` they both arrive. The only change is the timing of the final write. **Sweep 256 · model** explores every assignment of four cores to four slots. Click a square to load it. To try different data, import a one-line CSV such as `6.5,9.1,7.3,10.8`. Values are nonnegative tenths of a degree, encoded as integers from 0 to 65535. The example uses supplied readings. There are no attached temperature sensors.

With the [updated application](hardware-setup.md) already on a dedicated lab board, run `npm ci` and `npm run dev`. Open [Chip apps](http://127.0.0.1:5173/#apps), connect the application USB port and choose **Run on Dabao** or **Sweep 256 · USB**. The two-run check also runs fresh BIO-sim when the [local simulator](../README.md#build-live-rtl) is available. The 256-case sweep compares each USB result with a software model. It makes no per-case RTL claim. Without a board the app labels predictions, local simulation and recordings separately.

## What the programs do

The [BIO wrapper](../firmware/kernel.S) reads a per-core sample into x4, sets x1 to the core ID and initializes x5 through x9 to zero. The cold-chain example converts a reading into one bit per hot crate.

```asm
sltiu x5, x4, 81
xori  x5, x5, 1
sll   x4, x5, x1
```

All four cores arrive at an F2 barrier. After a common release they wait zero to three NOPs, then write x4 to x28. A zero from core 0 still competes for the write. Four distinct completion IDs subsequently arrive in F0. Under these conditions the lowest core ID per slot predicted the accepted value. The repair orders cores by requested slot, breaking ties by core ID, then assigns each a different slot.

| Program on one Dabao A0 | All together | Separated | Full result out of 256 schedules |
|---|---|---|---:|
| Cold chain, x28 | 0 alerts | 2 alerts | 72 |
| Packet logger, F1 | 68 | 68, 93, 166, 271 | 24 |
| Set four distinct flags, x28 | 0x000001 | 0x00000f | 24 |
| Clear four flags from 0xffffff, x29 | 0xfffffe | 0xfffff0 | 24 |

Of the 256 cold-chain schedules, 28 lost both alerts and 156 lost one. All 1,024 USB observations agreed with the model, including queue levels and acknowledgements. These counts exhaust this discrete experiment. They do not estimate field failure rates. The packet logger packs the channel ID into the bottom two bits, so identical samples can still be distinguished.

**Custom BIO** accepts 1–12 RV32I operations or eight hex digits per line, with optional `#` comments. Use x0, x1 or x4–x9 as inputs and x4–x9 as destinations. x4 is the output. Supported operations are `add sub sll slt sltu xor srl sra or and addi slli slti sltiu xori srli srai ori andi`. Shift counts in immediate form range from 0 to 31. Other immediates are signed 12-bit integers. The encoding must avoid 20 in the second source field, including immediate bits, as a conservative BIO restriction. [One test per mnemonic](alu.json) uses both high and low values. This is bounded execution testing, with no proof for arbitrary programs.

The [browser](../src/program.ts), [firmware](../firmware/apps.c) and [RTL runner](../tools/kernel_rtl.py) each restrict the program independently. There is no user-supplied branch, load, store, CSR, system instruction, GPIO operation or direct FIFO access. The wrapper fixes the output target and writes only volatile BIO instructions during a test. Five negative cases in the physical runner check rejected instructions.

## A simulator discrepancy worth reproducing

On [BIO-sim 7e9c961](https://github.com/baochip/bio-sim/blob/7e9c9615e1c900c7ddae1c4645a87078b217abc3/rtl/bio_bdma.sv#L834-L863) with Verilator 5.032, the internal `event_aggregator.q` in the FST ends at 0x00000a for the separated cold-chain case. The board's low 24 status bits are also 0x00000a. The simulator's APB read at 0x040 returns 0x10000000, with zero low bits. The app compares the simulated **latch** with the model and displays the separate **status read** and any difference. This is an observation about the pinned build. Its cause is unresolved. The physical device exposes register values over USB, without internal clock traces.

After setting up RTL, run in Linux or Ubuntu under WSL from the repository root.

```sh
echo '{"mode":1,"inputs":[65,91,73,108],"offsets":"0123","words":[85078675,1229459,1217075]}' |
  python3 tools/kernel_rtl.py --keep .local/alert-trace
(cd .local/alert-trace && ../bio-sim/build/bio_sim rerun.json)
```

Use a new destination each time. The runner preserves four machine images, the simulator log, a portable command file and the original FST. Compare the final `q` in the `event_aggregator` scope with the APB read in `run.log`. [Proposed guide clarification](bio-guide-correction.md).

## Live Solana Devnet verification

Open **Chip apps → Solana Devnet** in the local web app. Connect the board. Click **Verify on Dabao** to fetch a recent supported transaction, or enter a public Devnet transaction signature. Every click starts a new lookup. There is no background subscription. A network error, unsupported transaction or disconnected board cannot trigger a saved or browser-only result.

The browser checks the cluster genesis hash. For automatic selection it searches up to three recent finalized blocks for a successful legacy transaction with a single signer. It derives the transaction ID from the signature and cross-checks the block slot and serialized bytes using [getTransaction](https://solana.com/docs/rpc/http/gettransaction) with finalized commitment. For a supplied ID it queries that transaction directly and checks the returned signature against the ID. Finality and execution status come from the public Devnet RPC. The device verifies the original signed message, then checks a copy with one signature bit flipped. The software never requests keys, signs or broadcasts.

![Devnet check on a connected Dabao](devnet.png)

The [filmed receipt](devnet.json) contains the public packet from slot 533458239 and both USB exchanges. The offline HTML rechecks those saved replies against WebCrypto. Network history may expire and the RPC can rate limit requests. Use the following commands from the repository root with Node 24.

```sh
node tools/verify-devnet.mjs docs/devnet.json
node tools/verify-devnet.mjs docs/devnet.json --online
node tools/verify-devnet.mjs docs/devnet-first.json --online
# Live hardware with pyserial, after disconnecting the browser from the port
SAMETICK_PORT=COM14 node tools/verify-devnet.mjs --live
```

Add a public transaction signature after `--live` to select it. In PowerShell set `$env:SAMETICK_PORT='COM14'` separately. Set `SAMETICK_PYTHON` if the pyserial interpreter is outside PATH. The live runner writes `.local/latest-devnet.json`. Offline audits check the signature and recording consistency. The optional online check asks Devnet for the original packet again. A signature cannot establish payment settlement or prove which physical device produced a recording.

The Solana example checks one public signature over the unchanged serialized legacy message. [Solana's transaction structure](https://solana.com/docs/core/transactions/transaction-structure) defines a 64-byte signature and the message layout. The browser checks packet bounds and indices, then uses WebCrypto. The Dabao CPU independently runs [Monocypher 4.0.2](https://github.com/LoupVaillant/Monocypher/tree/0d85f98c9d9b0227e42cf795cb527dff372b40a4) in software. Firmware checks the packet envelope and extracts the first account key. No PKE acceleration is claimed.

The earlier [fixture generator](../tools/memo.mjs) remains a regression test for offline signatures and the 1,232-byte packet boundary. Its zero-blockhash memo is excluded from the live Devnet flow. Do not use this experimental checker as a transaction authorization system.

## Recheck the evidence

With Node 24, `npm run programs` rechecks the example captures. `npm test` also validates the sweep, instruction cases and [263 frames from the film](app-film-frames.json). The film is a single screen recording, with captions and a trimmed startup. [Playwright forwards each line to pyserial](../tools/film-apps.mjs) for the physical board on COM14. This bypasses the native port chooser in the recording. It uses fresh device replies and local simulations. No camera footage is included.

```sh
node tools/check-export.mjs path/to/dabao-app.json
npm run programs -- --rtl
# With a compatible board, local RTL and Python with pyserial, close Web Serial first.
npm run programs -- --port COM14 --sweep
SAMETICK_PORT=COM14 node tools/check-alu.mjs
SAMETICK_PORT=COM14 node tools/film-apps.mjs
npm run portable -- --apps
```

Substitute the actual port and set `SAMETICK_PYTHON` if needed. The board runner refreshes `public/programs.json` and writes the sweep to `.local/program-sweep.json`. The ALU runner writes `.local/alu.json`. Filming needs Playwright Chromium, ffmpeg with libass, and ffprobe, plus Vite running on port 5173. The offline build embeds the example USB and simulator captures. The USB request digest binds the request to a reply for error detection. It is unkeyed, so a recording alone cannot authenticate the device.

## Protocol and artwork

A P line contains an eight-hex-digit nonce, one mode digit (0 FIFO, 1 set, 2 clear), four slot digits, four 16-bit hex samples and up to twelve 32-bit hex words. M takes the nonce followed by the hex packet. The response starts with 3, command and nonce, SHA-256 of the ASCII request excluding LF, then two status digits. Success is 00. P adds the template SHA-256, four digits of FIFO levels, six of events, the F1 words and four F0 IDs. M adds 01 for signature match or 00 for rejection.

The [procedural board view](../src/board3d.ts) is an illustration. Pin labels and placement references follow [Dabao v3c](https://github.com/baochip/dabao/tree/f1957a9f21be79f1a6c26d6807d0411eed38d357), including the [pin table](https://github.com/baochip/dabao/blob/f1957a9f21be79f1a6c26d6807d0411eed38d357/docs/pinout/pins.csv). Component details, routing and underside features are simplified. Use the original schematic for wiring. The underlying board design and reproduced pin information retain the [CERN-OHL-W-2.0 license](Dabao-LICENSE.txt). Three.js renders the view on demand. Bundled stills cover browsers without WebGL.
