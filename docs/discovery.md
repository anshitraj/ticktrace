# Discover · two writers, one queued ID

What should happen if two BIO cores write to the same FIFO when there is room for both? The [programming guide](https://github.com/baochip/baochip-1x/blob/750f0e844bfd0a1bb238aa40c99ee1949e3f7ed5/docs/src/ch02-00-bio-overview.md#L123-L127) describes waiting under contention. We interpret that to mean every writer that progresses past its write should leave one ID when capacity suffices. Our observation on one Dabao A0 raises a question about that guarantee.

[Recorded USB sweep](../public/probe-board.json) · [Repeated USB sweep](probe-repeat.json) · [RTL results](../public/probe-rtl.json) · [Generated report](probe-report.md) · [Probe assembly](../firmware/probe.S)

## Smallest example we found

![Two active cores, both writing at offset zero. Only C0 appears in F1.](minimal.png)

| Probe | Active writers | F0 completion tokens | F1 received | Simulated write edges |
|---|---|---|---|---|
| 000ff | C0 and C1 together | 0, 1 | 0 | 6803 |
| 00fff | C0 alone | 0 | 0 | 6803 |
| 0f0ff | C1 alone | 1 | 1 | 6803 |
| 001ff | C1 moved one instruction later | 0, 1 | 0, 1 | 6803, 6807 |

For 000ff the simulated FIFO starts empty. On edge 6803 the request mask is 3, the write enable is 1, the selected data is 0 and the stall mask is 0. F1 receives one word. Both writers subsequently reach a separate acknowledgement instruction. The [stall logic and priority selector](https://github.com/baochip/bio-sim/blob/7e9c9615e1c900c7ddae1c4645a87078b217abc3/rtl/bio_bdma.sv#L695-L756) explain how selection can occur without a stall when space is available. USB independently shows the queue depth, its contents and both completion IDs. Zero is a valid ID.

Moving a single write by one instruction restores both IDs here. That change is specific to a synchronized experiment. Real applications with variable stalls should coordinate access explicitly.

## What we varied

The first digit of each probe is the number of words initially placed in F1. The remaining four positions assign BIO cores 0 through 3 either an instruction offset from 0 to 3 or `f` to park. Every core starts and posts readiness to F2 with a stagger based on its hardware ID. While the cores wait on the same event, the host loads F1 with distinct markers starting at 128. It then adds a fifth token to F2. This releases the cores together.

Each active program contains one F1 write in a four-instruction window padded with NOPs. Moving the write keeps the rest of the program aligned. Parked cores loop before the write. The host waits for active cores to acknowledge on F0, snapshots FIFO levels, then drains F1 and F0. It never competes for F1 during the writes. The eight-word capacity suffices even when all four writers succeed. USB accepts fixed parameters only.

Five starting depths × (five settings per core raised to the fourth power, less the all-parked case) gives **3,120 distinct configurations**. Each sweep covers all of them once, in an order chosen from a hardware random sample. The same board ran two sweeps in different orders. Each produced the same levels, drain data and completion IDs for each key. BIO-sim ran every configuration in a fresh process with waveform tracing. A second complete regeneration produced byte-identical output.

| Check or prediction | Matching cases per sweep |
|---|---:|
| Board levels and drain data equal BIO-sim | 3,120 |
| Each active ID appears once, in any order | 1,040 |
| Lowest core ID at each distinct instruction offset | 3,120 |
| Highest core ID at each distinct instruction offset | 1,040 |
| Only the first write survives the entire burst | 300 |

The prediction counts measure fit to this test family. They do not establish a complete model of the device. The app recomputes them from inputs and queue observations, independent of the RTL verdict.

## How Discover reduces and repairs a failure

1. The analyzer checks the session, message count, seed, order, nonce, assembled program hash, status, preloaded markers, levels, completion IDs and board SHA-256. A malformed run cannot pass. A valid disagreement with RTL is shown first.
2. For a matching board and RTL loss, it enumerates the measured cases obtainable by removing writers, reducing prefill or shortening delays. It keeps cases that still lose at least one originally missing ID. It minimizes active writers, prefill, total delay and finally the case key. This gives an exact minimum within that bounded search. It shows each one-writer deletion as a control.
3. The repair search keeps the same active cores and starting depth. It assigns distinct offsets in original time order, breaking ties by core ID. It prefers moving fewer writes, then moving them a shorter total distance. Both the physical and simulated records must show the intended order and complete delivery. All 2,080 failing cases had such an alternative. Several failures can share one successful timing.
4. **Repeat on USB** and **Rerun BIO-sim** independently repeat the selected original, reduction, deletion controls and repairs. A fresh comparison must match the previously displayed result. Only a full USB sweep includes the hardware transcript digest.

## Reproduce

From the repository root with Node 24, or with Python 3.11+ and its standard library, check the saved evidence.

```sh
npm run discover
node tools/discover.mjs docs/probe-repeat.json 000ff
python3 tools/probe_board.py
python3 tools/probe_board.py --file docs/probe-repeat.json
```

After [simulator setup](../README.md#build-live-rtl) in Ubuntu, regenerate a single waveform, run its paired control, or rebuild all 3,120 configurations. Use a new directory for each retained waveform. The folder includes four assembled programs, an FST, a log and a portable BIO-sim input. Run the upstream bio_sim executable with probe.json from that directory to generate rerun.fst.

```sh
python3 tools/probe_rtl.py 000ff --keep .local/pair
python3 tools/probe_rtl.py 001ff --keep .local/ordered
python3 tools/probe_rtl.py --workers 6
python3 tools/probe_board.py --rtl .local/probe-rtl.json
```

For a fresh acquisition, use a dedicated board that already runs the [probe firmware](hardware-setup.md). Close any other serial client and replace COM14 with your application port. Only the capture command requires pyserial. These commands do not flash.

```sh
python tools/probe_board.py --capture COM14 --file .local/my-sweep.json
python tools/probe_board.py --file .local/my-sweep.json
node tools/discover.mjs .local/my-sweep.json 40000 .local/my-report.md
```

## Data format and limits

The D command is followed by eight hex nonce digits and the five-character key. Its version 1 reply echoes the request, adds the 64-character probe template SHA-256, status, two packed 16-bit level snapshots, then drained 32-bit words from F1 and F0. The 2B and 2E envelopes use the [existing hardware report protocol](verification.md). The digest covers the opening and all D response lines including LF. A timestamp supplied by the host is separate. This public checksum cannot authenticate device identity or prevent deliberate replacement.

The compact RTL row contains the two levels, the concatenated drains and the list of simulated write edges with active BIO requests. Each edge contains rising edge number, request bit mask, prior F1 depth, write enable, selected word and stall mask. Edges are sampled from the FST before the clock transition. The published matrix is pinned by SHA-256 in the app. The static viewer reads the same records and has no simulator or board connection.

The work covers one board, one FIFO, a fixed divider, common release, at most four writers and no concurrent host traffic. No claim is made about full-queue contention, arbitrary clock skew, physical edge times, other devices, or whether this behavior is a previously unknown defect. A useful independent replication would run the same matrix on another revision and compare the six selected cases.
