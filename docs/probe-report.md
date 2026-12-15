# Dabao Processor Lab · FIFO writer experiment

Capture time supplied by host · 2026-12-15T18:54:26.769626+00:00

3120 unique configurations, 0 board/RTL disagreements, 2080 delivery failures, 2080 cases with verified alternate timings.

The [programming guide](https://github.com/baochip/baochip-1x/blob/750f0e844bfd0a1bb238aa40c99ee1949e3f7ed5/docs/src/ch02-00-bio-overview.md#L123-L127) describes waiting under contention. We test the consequence that each completed writer leaves its ID once when capacity suffices. The separate [RTL comparison](https://github.com/baochip/bio-sim/blob/7e9c9615e1c900c7ddae1c4645a87078b217abc3/rtl/bio_bdma.sv#L695-L756) checks FIFO levels, queued data and completion tokens.

Selected 40000. Smallest matching loss in the bounded reduction search 000ff.
Key = number of preloaded markers, then C0–C3 instruction offsets. f parks a core after rendezvous. Offsets count NOP instructions. The repair moves writes within a fixed four-instruction window. Earlier groups stay earlier, ties use core ID.

| Case | Completed | Board additions | RTL additions | Delivery | Board vs RTL | Verified alternative |
|---|---|---|---|---|---|---|
|40000|C0 · C1 · C2 · C3|C0|C0|Fail|Match|40123|
|40123|C0 · C1 · C2 · C3|C0 · C1 · C2 · C3|C0 · C1 · C2 · C3|Pass|Match|—|
|000ff|C0 · C1|C0|C0|Fail|Match|001ff|
|0f0ff|C1|C1|C1|Pass|Match|—|
|00fff|C0|C0|C0|Pass|Match|—|
|001ff|C0 · C1|C0 · C1|C0 · C1|Pass|Match|—|

## Reproduction and measurements

- All writers eventually arrive (any order) · 1040/3120 · counterexample 00000
- Lowest ID per instruction offset · 3120/3120
- Highest ID per instruction offset · 1040/3120 · counterexample 00000
- Only the first write survives the entire burst · 300/3120 · counterexample 00001

### 40000

    python3 tools/probe_rtl.py 40000

USB frame

    1D8ebb18f540000f320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b0004400554000000800000008100000082000000830000000000000000000000010000000200000003

Simulated edges · edge, request mask, prior depth, write enable, data, stall mask

    7059, 15, 4, 1, 0, 0

### 40123

    python3 tools/probe_rtl.py 40123

USB frame

    1D8ebb132e40123f320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b0004400584000000800000008100000082000000830000000000000001000000020000000300000000000000010000000200000003

Simulated edges · edge, request mask, prior depth, write enable, data, stall mask

    7059, 1, 4, 1, 0, 0
    7063, 2, 5, 1, 1, 0
    7067, 4, 6, 1, 2, 0
    7071, 8, 7, 1, 3, 0

### 000ff

    python3 tools/probe_rtl.py 000ff

USB frame

    1D8ebb15a9000fff320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b0004000512000000000000000000000001

Simulated edges · edge, request mask, prior depth, write enable, data, stall mask

    6803, 3, 0, 1, 0, 0

### 0f0ff

    python3 tools/probe_rtl.py 0f0ff

USB frame

    1D8ebb18510f0fff320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b00040005110000000100000001

Simulated edges · edge, request mask, prior depth, write enable, data, stall mask

    6803, 2, 0, 1, 1, 0

### 00fff

    python3 tools/probe_rtl.py 00fff

USB frame

    1D8ebb186f00ffff320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b00040005110000000000000000

Simulated edges · edge, request mask, prior depth, write enable, data, stall mask

    6803, 1, 0, 1, 0, 0

### 001ff

    python3 tools/probe_rtl.py 001ff

USB frame

    1D8ebb1730001fff320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b000400052200000000000000010000000000000001

Simulated edges · edge, request mask, prior depth, write enable, data, stall mask

    6803, 1, 0, 1, 0, 0
    6807, 2, 1, 1, 1, 0

Hardware SHA-256 of opening and ordered frames (LF included)

    1fcc638cdff282ce451172f1e92e2d72b8f6d66f88ae9b46188eb155718f48e6

Published RTL sweep SHA-256 (LF text)

    5b8397ae7f5331545f86346b1155dc1e18d952ad52b1f031a1456a04306f3faa

Save the full JSON alongside this report. Run python3 tools/probe_board.py --file CAPTURE.json from the project checkout. The public checksum cannot authenticate the origin of a recording. Only simulation provides clock edges. This experiment covers a single FIFO, bounded offsets and no concurrent host accesses. Additional silicon revisions and other loads need separate testing.
