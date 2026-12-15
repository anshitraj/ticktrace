# Dabao Processor Lab

Four processors wrote their IDs to a queue with space for all four. Every processor reported finishing. The queue held just one ID.

Dabao Processor Lab lets you investigate that result on a real board, in BIO-sim or with the [offline explorer](Discover.html). Open **Discover**, choose **Minimize** and then **Verify repair**. Two cores writing to an empty queue still reproduce the loss. Each writer succeeds alone. Move one write a single instruction later and both arrive.

We ran all 3,120 combinations of starting depth, active writers and instruction timing in our [bounded experiment](../docs/discovery.md) twice on one Dabao A0. The recorded queues matched the simulated circuit in every case. In 2,080 configurations at least one writer's ID was missing. The lab found and checked an alternate timing for every failure. The [engineering report](../docs/probe-report.md) contains the frames, simulated edges and commands to reproduce the finding.

The [programming guide](https://baochip.github.io/baochip-1x/ch02-00-bio-overview.html) describes competing writers waiting their turn. We hope the experiment helps clarify what programmers can rely on. The [55-second walkthrough](../docs/discover.mp4) replays a hardware recording and runs six fresh simulations.

## Try the chip apps

Watch the [live hardware demo](../docs/apps.mp4), then open the downloaded [offline lab](ChipApps.html) and choose **Replay recording**. With four sample crate temperatures, two exceeded the threshold. A simultaneous write hid both alerts on a real board. Scheduling the writes separately preserved both. We measured at least one missing alert in 184 of 256 slot patterns.

The [program editor](../docs/chip-apps.md) supports 19 RV32I operations. Run your own program on all four BIO cores, inspect the simulated event latch and status read separately, and export the measured results. A separate live verifier fetches a finalized Solana Devnet transaction and compares the board CPU's Ed25519 result against WebCrypto. The downloadable viewer replays the recorded checks.

## Try the reader experiment

Try PASS. When the last two processors read together, both receive the first S. The output still spells PASS, but the second S sits unread. Click **Separate the readers**. The word stays the same. Now each processor has read a different numbered card.

The app runs small RISC-V programs on the four BIO processors inside the Baochip-1x. It compares what arrives over USB with the results of a simulation of the published circuit design. You can inspect the simulated clock cycle where two processors read the same card.

The earlier [reader and writer suite](../docs/writer-finding.md) used a different way of controlling timing. We ran two hardware-verified USB sweeps through Python and Chrome Web Serial. Each tested 75 schedules for BOAT, PASS and competing writers five times in shuffled order. All **2,250** responses matched the corresponding RTL result. Clock-edge evidence comes from Verilator.

The board’s hardware random number generator chose each test order. The on-chip crypto accelerator computed a SHA-256 fingerprint of the responses. Chrome checked that fingerprint independently. Judges can download a file and check it offline. A public checksum checks consistency and cannot certify who made a recording.

Keep PASS or enter four letters in Chrome. Click **Run live test** and select the Dabao if asked. Follow the split arrows, then choose **Separate the readers**. Without hardware, **See an example** replays a saved measurement. The [source and reproduction steps](../README.md) include the RISC-V programs, firmware build, simulator driver, waveform extraction and a standalone verifier.
