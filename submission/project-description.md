# SameTick · When PASS hides a failure

A Dabao takes four jobs marked P, A, S, S. Its four processors return PASS. A normal string comparison passes. Job IDs tell a different story. Two cores received job 03, while job 04 stayed in the queue.

SameTick is a local concurrency debugger for the four RISC-V cores in Baochip-1x’s BIO engine. The schedule controls let you group readers, inspect an RTL clock edge, and test exactly-once delivery. The repair engine separates simultaneous readers while keeping earlier groups ahead of later ones. Running the repaired schedule produces PASS again. This time four different jobs arrive.

Reversing the experiment turned up a [question about the programming manual](../docs/writer-finding.md). Four cores wrote to an empty queue and each reported completion separately. Only core 0 appeared in the queue. The manual describes contenders waiting their turn. The published design reproduced the board result. Separating the writers restored all four entries.

On one Dabao A0 we ran two hardware-verified USB sweeps through Python and Chrome Web Serial. Each tested 75 schedules for BOAT, PASS and competing writers five times, in shuffled order. All **2,250** responses matched the corresponding RTL result. Every run has a raw USB frame, a test ID and a specific schedule. Clock-edge evidence comes from Verilator.

The board’s hardware random number generator chose each test order. The on-chip crypto accelerator computed a SHA-256 fingerprint of the responses. Chrome checked that fingerprint independently. Judges can download a file and check it offline. A public checksum checks consistency and cannot certify who made a recording.

Keep PASS or enter four letters in Chrome. Click **Run live test** and select the Dabao if asked. Follow the split arrows, then choose **Separate the readers**. Without hardware, **See an example** replays a saved measurement. The [source and reproduction steps](../README.md) include the RISC-V programs, firmware build, simulator driver, waveform extraction and a standalone verifier.
