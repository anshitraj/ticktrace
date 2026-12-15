# Four writers continued. Only one ID arrived.

On a Dabao A0 with room for four entries in an initially empty BIO FIFO, four cores each attempted to write their own ID. The host drained one entry, core 0. All four cores then reported completion through a different FIFO. Releasing the writers separately yielded all four IDs in the requested order.

The result agrees with the pinned BIO RTL. It raises a question about the [programming guide, lines 123–127](https://github.com/baochip/baochip-1x/blob/750f0e844bfd0a1bb238aa40c99ee1949e3f7ed5/docs/src/ch02-00-bio-overview.md#L123-L127), which says “Contested writes halt until the core’s turn comes up”. For these non-full queues, we saw no retry in the RTL trace. The experiment does not establish a chip defect, novelty of the behavior or a general guarantee for other revisions.

![Dabao Processor Lab writer results from the saved board capture](writers.png)

## Reproduce in one minute

1. Start Dabao Processor Lab with the [local instructions](../README.md). Select **Dabao · saved sweep**, then **Writers**. With the updated firmware and a dedicated Dabao, select **Physical Dabao** instead.
2. Click **All together**. Compare the four completion tokens against the queue. Expand the raw records below the trace.
3. Click **Separate the writes**, then **Two pairs**. Try **Reverse order** to check that the measurement preserves arrival order. **Export evidence** retains the current pair of board and RTL records and up to 75 recent live writer observations.
4. To rerun the design itself, build BIO-sim, select **RTL · live**, and use **Run live RTL**. The comparison then uses a saved board record.

| Grouping by core | Requested releases | FIFO 1 drain | FIFO 0 completion tokens |
|---|---|---|---|
| 0000 | 0+1+2+3 | 0 | 0, 1, 2, 3 |
| 0011 | 0+1 then 2+3 | 0, 2 | 0, 1, 2, 3 |
| 0123 | 0 then 1 then 2 then 3 | 0, 1, 2, 3 | 0, 1, 2, 3 |
| 3210 | 3 then 2 then 1 then 0 | 3, 2, 1, 0 | 3, 2, 1, 0 |

The first three cases also appear in the [Chrome writer export](chrome-writers.json). A queue containing ID 0 is distinct from an empty FIFO. The observed depth before the drain is one for 0000.

## What each measurement establishes

The [writer program](../firmware/write.S) takes its core ID from x31. F2 collects staggered readiness tokens. Each processor waits on x30 for a persistent level condition selected via x27. The same release group shares a mask. One instruction writes x1 into x17 (F1). The next instructions stagger the check-ins to x16 (F0). The host waits for the cumulative F0 count after each release. Readiness and the final depth are checked independently. The host never competes for F1 during the experiment. No other device or external clock is involved.

For 0000 the [saved Verilator trace summary](../public/writers-rtl.json) shows all four F1 requests on rising edge 6307. F1 depth is zero, write enable is one, data is zero and the four-bit stall vector is zero. F1 has no further writes before the host drain. The [physical capture](../public/writers-silicon.json) has level snapshots 0x0400 and 0x0514. From low to high nibbles the last snapshot means four completion tokens, one queued ID, five F2 entries and zero F3 entries. USB cannot determine the physical clock edge or stall signal. The observed drain and completion tokens are consistent with the simulated mechanism.

In the [RTL stall calculation](https://github.com/baochip/bio-sim/blob/7e9c9615e1c900c7ddae1c4645a87078b217abc3/rtl/bio_bdma.sv#L695-L705), a write to a full FIFO can stop a core. The [priority selection logic](https://github.com/baochip/bio-sim/blob/7e9c9615e1c900c7ddae1c4645a87078b217abc3/rtl/bio_bdma.sv#L713-L756) selects the data and write strobe separately. We found no losing-writer condition in that stall expression. The corresponding [chip source file](https://github.com/baochip/baochip-1x/blob/750f0e844bfd0a1bb238aa40c99ee1949e3f7ed5/rtl/modules/bio_bdma/rtl/bio_bdma.sv#L695-L756) and simulator file have the same Git blob ID, `a41403025fbd35cefc06441c615eb6553b93a144`.

## How consistently did this happen?

For every writer grouping, the FIFO contained exactly one ID per requested group, always the lowest numbered member. Across the two stress captures we measured each grouping ten times on the same board. All 510 trials with shared groups had fewer than four queued entries. All 240 serialized trials delivered four distinct IDs. The 750 total writer trials include 10 four-way collisions. These counts exclude the separate interactive demonstration.

The [command-line capture](../public/stress.json) and [Chrome capture](chrome-stress.json) use different seeds. Run `python3 tools/check_captures.py` from the project root for an independent check of both captures against simulator output. On Windows use `py -3 tools/check_captures.py`. Full queues, host contention, other clocks and other boards are outside this experiment. A useful next step would be to replicate it on another board and ask the maintainers which enqueue guarantee applications should assume.
