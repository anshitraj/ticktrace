# Dabao Processor Lab

What happens when four processors try to read from the same queue? Dabao Processor Lab is a browser app that lets you try it on a real Dabao board. Enter four letters, set the timing and follow the arrows to see which processor read each letter.

Try PASS. When the last two processors read together, both receive the first S. The output still spells PASS, but the second S sits unread. Click **Separate the readers**. The word stays the same. Now each processor has read a different numbered card.

The app runs small RISC-V programs on the four BIO processors inside the Baochip-1x. It compares what arrives over USB with the results of a simulation of the published circuit design. You can inspect the simulated clock cycle where two processors read the same card.

Reversing the experiment turned up a [question about the programming manual](../docs/writer-finding.md). Four cores wrote to an empty queue and each reported completion separately. Only core 0 appeared in the queue. The manual describes contenders waiting their turn. The published design reproduced the board result. Separating the writers restored all four entries.

On one Dabao A0 we ran two hardware-verified USB sweeps through Python and Chrome Web Serial. Each tested 75 schedules for BOAT, PASS and competing writers five times, in shuffled order. All **2,250** responses matched the corresponding RTL result. Every run has a raw USB frame, a test ID and a specific schedule. Clock-edge evidence comes from Verilator.

The board’s hardware random number generator chose each test order. The on-chip crypto accelerator computed a SHA-256 fingerprint of the responses. Chrome checked that fingerprint independently. Judges can download a file and check it offline. A public checksum checks consistency and cannot certify who made a recording.

Keep PASS or enter four letters in Chrome. Click **Run live test** and select the Dabao if asked. Follow the split arrows, then choose **Separate the readers**. Without hardware, **See an example** replays a saved measurement. The [source and reproduction steps](../README.md) include the RISC-V programs, firmware build, simulator driver, waveform extraction and a standalone verifier.
