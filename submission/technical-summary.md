# Technical summary

The VexRiscv host loads one RV32I template per test on all four BIO processors. Per-core event masks on x27 select FIFO-level conditions that release waiting x30 reads. Staggered readiness tokens and persistent conditions avoid relying on USB timing. The host acquires queue snapshots before draining.

**Readers.** Each core takes one x16 sample and reports through x17 with its core number. In BOAT grouping 0102, simulated edge 6817 has two readers of job 01 and one F0 read enable. In PASS grouping 0122, edge 9601 has two readers of job 03. The UI ranks strictly ordered schedules satisfying all earlier-group constraints, then checks a new run.

**Writers.** Each core writes its hardware ID to x17, then checks in separately on x16. With all four together, simulated edge 6307 shows one F1 write and no asserted stall. The board produced one queued ID and four check-ins. [Reproduction and interpretation](../docs/writer-finding.md).

**Evidence.** Two 1,125-trial sessions used one A0 board with hardware-selected seeds 2586847236 and 3956390544. Each had 375 BOAT reads, 375 PASS reads and 375 writer tests. In each, 1,125 matched RTL, 360 delivered four distinct IDs and no repeated case changed. A matching observation does not establish the physical clock of a transaction.

**Hardware verification.** Dabao samples four words from the TRNG. The first word determines the shuffle unless the operator requests a specific order. The SCE hashes the opening line and all replies as the board produces them. Chrome’s Web Crypto and an offline Python checker independently reproduce the SHA-256 digest. It covers the USB recording and excludes host metadata. Anyone can recalculate a public hash, so this is a consistency check. The earlier two sessions (seeds 20261215 and 424242) have no hardware fingerprint.

[Protocol](../docs/verification.md) · [Firmware](../firmware/host.c) · [RTL acquisition](../tools/rtl.py) · [Python check](../tools/check_captures.py).
