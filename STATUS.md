# Dabao Processor Lab handoff · 16 December 2026

## Current build · Discover

The probe-enabled application was installed on the existing A0 development board. All 139 UF2 blocks fall within the application partition. The SDK reported unchanged boot hashes, enabled bootwait and a successful boot1 reset check. The application reappeared on COM14.

- [Two sweeps](docs/discovery.md) with different hardware-selected orders covered 3,120 distinct cases each. Every result matched BIO-sim. Of these, 2,080 configurations lost at least one ID. Each has a measured, order-preserving alternative. The smallest observed reproducer uses C0 and C1 with no prefill. A one-instruction move restored both messages.
- The [report](docs/probe-report.md) includes raw frames, deletion controls and edge lists. The two USB sweeps were captured with Python and with the TypeScript engine over a pyserial transport. A repeat simulation produced a byte-identical matrix. The earlier 225 RTL cases and a fresh 1,125-trial hardware test also matched.
- The [walkthrough](docs/discover.mp4) uses a USB recording and on-demand simulation. The [offline viewer](submission/Discover.html) contains data, fonts and code. Choose **Discover** in the running app for live tests. Publishing the repository does not enter the project into the competition.

## Earlier build · live test and hardware verification

The new application was installed with owner approval on the existing developer board. SDK transfer acknowledged 136 blocks. Boot partition hashes were unchanged and bootwait remained enabled. The updated UF2 digest is in [setup](docs/hardware-setup.md). Both H/R/W and hardware reports work on COM14.

- In Chrome, type four letters and click **Run live test**. On COM14, PASS and hvff each returned three distinct IDs, then four after **Separate the readers**. Simultaneous writes delivered one ID, then four when separated.
- Every [custom hvff timing](docs/chrome-hvff.json) captured in regular Chrome matched a [fresh simulation](docs/hvff-rtl.json). All four cards were read once in 24 cases. In the other 51, at least one card was read twice or more. **See an example** is an explicit offline replay.
- [Chrome](docs/chrome-hardware.md) and [pyserial](docs/hardware.md) each obtained a fresh board-selected order and 1,125 matching results. Each had 900 unchanged repeats. Chrome rechecked its downloaded file. Node and Python independently reproduced the fingerprints. The fixed-order test with seed zero also matched on all 225 trials.
- The independent checker decoded all 4,500 frames in four full sessions. The two older sessions below predate hardware fingerprints. All data comes from one A0 board. This is a public checksum, with no hardware identity claim.
- Type checking, lint, production build, 32 tests including physical USB and 10 browser tests including fresh RTL passed. A fresh run of all 225 BIO-sim cases also matched the saved data and clock-edge lists via tools/recheck_rtl.py. The refreshed package includes source, evidence and still images. The [source](https://github.com/anshitraj/dabao) is public. The hackathon entry has not been submitted.

## Earlier build · readers and writers

The owner-authorized combined firmware was installed at 22:52 IST on one Dabao A0. The pre-update audit reported developer mode and an erased state. The SDK acknowledged 117 blocks, verified unchanged boot partition hashes and left bootwait enabled. This version was subsequently replaced by the hardware report build.

- [PASS](docs/chrome-repair-pass.json) stayed PASS while the live repair changed job numbers from 1, 2, 3, 3 to 1, 2, 3, 4. The [BOAT repair](docs/chrome-repair-boat.json) kept core 2 before core 1, so the display changed from BOBA to BAOT.
- Chrome confirmed [one, two and four queued writer IDs](docs/chrome-writers.json) with all four cores checking in. See the [finding](docs/writer-finding.md) for scope and controls.
- [Python](docs/board-lab.md) and [Chrome](docs/chrome-stress.md) each ran 1,125 hardware trials. In total 2,250 matched RTL with 1,800 unchanged repeats within runs. The standalone Python checker corroborated both sets against the logs.
- Build, lint, type checks, 29 unit and hardware tests, and 7 browser tests passed. Chrome hardware runs were checked separately. The updated 1080p video is a captioned replay of recorded measurements. All materials remain local.
- Select **Try hidden PASS**, **Writers**, then **Stress lab** for the walkthrough. If reset, connect to boot1, start the installed application and reconnect to the new CDC port.

## Earlier reader-only build

At 22:27 IST the owner-authorized installation completed on one Dabao A0. Boot1 was on COM13, the native Dabao Processor Lab application enumerated as COM14. The SDK acknowledged 116 blocks and verified unchanged boot0/boot1 partition hashes. Bootwait was already enabled and was left alone. The developer transition may have erased device secrets. Do not assume original credentials remain usable. The board's security state after installation was not independently measured.

- Firmware UF2 SHA-256 db2f91918c33863ddfca8c42ecb29241e38f6ba6eaa5ecb37dad8d696c1431c3.
- The BOAT signature test returned BOBA with T left. Numerical serialization returned BOAT with an empty FIFO.
- Two physical USB sweeps, 75 BOAT observations and 75 AABC observations. Each matched the corresponding RTL outputs, FIFO levels and ordered tails. 24 exactly-once passes and 51 failures per input. All 75 BOAT RTL waveforms checked. No physical cycle timestamps.
- CDC capture files live in public/silicon.json and docs/silicon-AABC.json. The former is bundled in the UI. The latter is available to import together with docs/AABC.json. The failed early software-event prototype is preserved separately.
- After reset select the bootloader port and Start installed app, then reconnect the new application port. No need to reflash this board. One serial client at a time.
- Local only. No uploads or submissions. Deadline 16 December at 07:30 IST.

22:33 IST — 23 tests passed with COM14, including physical acquisition. Five Playwright tests passed. Build, type check and lint passed. Physical acquisition verified through pyserial. Video regenerated with bundled board data and RTL edge inspection.

22:35 IST — Chrome connected to the Dabao Processor Lab application on COM14 via Web Serial. The [shared read](docs/chrome-BOBA.json) returned BOBA and left T in the FIFO. The [one-at-a-time read](docs/chrome-BOAT.json) returned BOAT and emptied it. A separate [Chrome sweep](docs/chrome-sweep.json) matched RTL on all 75 schedules. Exactly 24 delivered each job once. All 77 exports had distinct request IDs and passed offline validation.
