# Verification notes

The numbered cards in the browser represent individual entries in the hardware queue. The protocol calls these entries jobs. The existing `sametick-lab-1` and `sametick-lab-2` format names keep earlier captures readable.

## Independent paths

Model v1 assigns job index equal to the rank of each requested group. RTL and USB instead parse packed FIFO values. Each job is a Unicode scalar in bits 20–0 and a one-based ID in bits 29–21. Reports place hardware core identity in bits 31–30. Four scalar values are required. A grapheme made of multiple code points occupies multiple positions.

The schedule string is indexed by core. 0102 means {0,2}, {1}, {3}. The generator ranks all 256 four-slot assignments, compresses gaps, removes duplicates and orders by group count then string. Group counts are 1, 14, 36, 24. Exactly once counts distinct delivered job identities. Broadcast requires job 01 on all four cores. Observe only has no verdict. Repair enumerates the 24 permutations and keeps every pairwise precedence already present. It minimizes changed group positions, then absolute displacement, then lexical slot order. A separate numerical option allows discarding that precedence. For 0102 the preferred order is 0, 2, 1, 3 (slots 0213).

## Experiment

All cores run the same 14-word RV32I template. Only the first instruction's top byte changes. Each x27 mask selects a FIFO-level event. x31 supplies the core number. A short core-dependent delay spaces readiness writes to F2. After four acknowledgements and settling, the host places jobs in F0. F2 > 4, F2 > 5, F3 > 0 and F3 > 1 release successive groups. The thresholds are ELEVEL 0x10540000 and ETYPE 0xf00000. A core waits via x30, then copies x16 once into a private register before delaying and reporting through x17. USB carries whole requests. No USB timing coordinates cores.

The RTL script allows 1200 fast clocks per phase and records levels. The board host polls with a bound and waits for cumulative report counts before releasing another group. F0 is drained only after sampling its level. F1 reports are decoded by core, never by arrival order. The two hosts differ in timing. An agreement establishes only equality of the observed outputs for that configuration.

## Data

JSON v1 contains id, timestamp, word, jobs, slots, source, firmware, levels, before, after, reports, tail and status. RTL includes git revision, simulator tool version, concatenated per-core binary SHA-256 and raw log extracts. Firmware identifies the unpatched BIO template SHA-256. The grouping fixes the mask patch for each core. The hash does not authenticate the host or device. Levels pack F0 through F3 in successive nibbles, least significant first, at ready, loaded and after each group. Model levels are empty. CSV is a summary. JSON is the replay format.

The browser checks schema, job membership, four distinct reporters, firmware, preconditions and final level against the drain. Incompatible or missing records yield Inconclusive. Contract choice can be changed after acquisition. Raw JSON describes delivery independently of that choice. History is per browser origin. Imported records are labeled and unauthenticated. Keep exported originals. Failed acquisition attempts are separate from successful history.

CDC frames use lowercase hexadecimal and LF. H followed by an 8-digit nonce probes firmware. R followed by 8-digit request ID, four slot digits and four 8-digit packed jobs requests a run. Response is 1, request echo, 64-digit template hash, two status digits, then on successful R the 4-digit levels, four 8-digit reports and remaining 8-digit entries. Status 01–0a covers input, init, load, readiness timeout, dirty queues, load timeout, report timeout, final levels, report underflow and input underflow respectively. Reconnect after a framing error.

## Trace interpretation

The bundled records contain FST-derived edge summaries. tools/edges.py samples settled values immediately before each rising aclk, counting from the start of the trace. It masks mach_regfifo_rd[*][0] with en_sync and reads regfifo_re[0], regfifo_level[0] and regfifo_rdata[0]. The drain after all reports is performed by the host. Edge numbers include APB and initialization overhead. They are specific to the harness and configuration. Requested slots are always abstract. The SVG replay uses recorded deliveries and progress snapshots. It does not interpolate measured timing.

Initial software event attempts stalled. See [research](research.md). If a new run disagrees, export the raw JSON before retrying, check freshness and level 0x0400 then 0x0404, compare firmware and masks, and inspect the FST before drawing conclusions. This is a finite test of a block, with no proof of all clock relationships or silicon equivalence.

## Physical comparison · Dabao A0

The on-board CPU used the same 14-instruction BIO template as the simulator, with the same per-core masks. The production path collected records via USB CDC with pyserial 3.5. The physical board ran BOAT and AABC for every ordered grouping, beginning with 0102 and 0123. Timestamps are host receipt times. Each 75-record dataset contains unique request IDs, original ASCII reply frames and the job, core and queue fields decoded from those frames. A separate validation pass reconstructed every frame, checked the template digest and matched records by input and grouping. The CLI compared all FIFO snapshots, each core's job identity and the ordered tail. Both sweeps matched in all 75 cases each. Exactly-once delivery failed in 51 cases per sweep.

The edge table is exclusively from Verilator. An identical delivery pattern on silicon is consistent with the simulated behavior but does not establish the exact physical cycle of a dequeue.

## Writers and repeatability

The second [BIO program](../firmware/write.S) uses the same readiness and release mechanism. It sends a core ID to F1, then a staggered completion token to F0. W requests carry eight hexadecimal ID digits and four group digits. Successful responses contain 1, the W request, the 64-character writer template digest, status 00, the ready and post-group 16-bit levels, the F1 drain in order and the four F0 completion IDs. The last F1 level determines the number of queued IDs. A missing completion makes the trial invalid. A missing F1 ID is a measurable outcome. See [the four-way example](writer-finding.md).

The stress plan numbers slots in canonical schedule order, building a deck of BOAT, PASS and write cases. Fisher–Yates shuffles each block of 225. The 32-bit state advances by multiplying by 1664525 and adding 1013904223 modulo 2^32. Scale each state by the remaining deck size, divide by 2^32 and round down. Consecutive blocks continue the same state. The seed determines case order only. Request IDs and time stamps vary. Web Serial uses a randomly initialized 32-bit counter and the Python-backed CLI uses distinct random IDs.

A repeat differs if its measured per-core jobs, ordered tail or levels change, or its ordered writer queue, completion tokens or levels change. Reader report arrival order is ignored after core-tag decoding. Each repeat compares with the first case observation in that run. Comparison uses saved RTL, without launching a fresh simulator on every trial. The web UI saves checkpoints, stops on malformed frames and retains mismatches for inspection. Reader history, writer exports and stress reports are separate. Use Full JSON with the CLI for the stress format. Reader Evidence imports single reader observations or arrays only.

The earlier [Python capture](../public/stress.json) and [Chrome capture](chrome-stress.json) include all 2,250 USB results. The public PASS and writer subsets select the first observation for each grouping from the Python stress run, so do not add them to the trial count. The report contains template digests and the SHA-256 of the concatenated patched BIO images for each RTL case. These are distinct from the signed application image digest in [setup](hardware-setup.md).


## Hardware reports · sametick-lab-2

The two new captures are [pyserial](../public/hardware.json) and [Chrome Web Serial](chrome-hardware.json). Each contains 1,125 measurements from one Dabao A0. Each matched all 225 recorded circuit cases five times. The older lab-1 captures retain their raw observations and have no board checksum.

1. The board accepts the ordinary H handshake. A B command carries an 8-hex session ID and a 4-hex count (1 to 9,000). S appends a supplied 8-hex shuffle seed instead. For either request, the firmware asks the [TRNG driver](https://github.com/ArmstrongSubero/dabao-sdk/blob/26003ea0e64d36519e5860c553e99b2324ab9922/src/bao1x/hardware_trng/trng.c) for four words. A timeout, four identical words or an immediate repetition of the previous block fails the start. The firmware checks SHA-256 of abc against a known answer and starts a fresh [hardware SHA-256 stream](https://github.com/ArmstrongSubero/dabao-sdk/blob/26003ea0e64d36519e5860c553e99b2324ab9922/src/bao1x/hardware_sha/sha_stream.c).
2. The opening line contains 2, the echoed command, status 00 and the 32-hex public random sample. For B the first word selects the shuffle order. For S the supplied order is used and the sample still varies. The host constructs the deck as above. The shuffle is deterministic and intended for reproducible testing. The SDK’s optional health tests are not enabled here. We make no estimate of entropy or suitability for key generation.
3. The firmware hashes the ASCII opening reply followed by each unchanged R or W reply in order, each including its LF. The closing E command carries the session ID. A successful reply contains 2E, that ID, 00, the 4-hex actual count and 64-hex digest. A partial report can match its fingerprint while remaining incomplete. Starting another report replaces an unfinished stream.
4. Chrome and the Node verifier use Web Crypto to recompute the digest. They check the opening, count, order, unique request IDs, frames and the matching reference case separately. The saved file check also recomputes the summary and reference manifest. The independent Python checker reconstructs the two new orders and digests with integer arithmetic and hashlib, and decodes all four recordings against the simulator logs.
5. The digest excludes the closing reply, host timestamps, client label, summaries, references and decoded metadata. There is no private key, signature, proof of freshness or device attestation. Keep the original fingerprint separately if comparing copies. A changed frame with the old digest fails verification. An author who replaces a transcript can also compute a new digest.

Report error codes in hex are 11 for invalid count, 12 for random-number generation failure, 13 for a constant or repeated sample, 14 for SHA self-test or initialization failure, 15 for a missing or mismatched session, 16 for finalization failure and 17 for a streaming error or excess trial. A failed hardware check cannot fall back to a software-generated board result.
