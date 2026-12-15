# Dabao Processor Lab voiceover

[Watch the walkthrough](../docs/apps.mp4) · [Download the timed script](../docs/voiceover.srt) · [Inspect the hardware results](../docs/chip-apps.md#live-solana-devnet-verification)

Use the start of the MP4 as zero. The recording runs 64.76 seconds at 25 frames per second. Read the words in the last column, leaving a short breath at each change of scene. These cues follow the picture. The captions already in the video summarize the results.

| Time in the video | On screen | Narration |
|---|---|---|
| 00:00.00–00:08.68 | Opening | We gave the Dabao chip four temperature readings. Two should have triggered warnings. So why did we get none? |
| 00:08.68–00:12.16 | Sample temperatures | We set the limit at eight degrees Celsius. |
| 00:12.16–00:19.76 | Simultaneous writes | Each processor checks one reading. All four report at once, but only the first processor’s “all clear” gets through. |
| 00:19.76–00:22.80 | Separated writes | Let them take turns. Both warnings appear. |
| 00:22.80–00:30.00 | Hardware and simulation | The real board shows us what happened. We use BIO-sim to look inside the chip’s design and see why. |
| 00:30.00–00:35.72 | Timing sweep | At least one warning went missing in 184 out of 256 tests. |
| 00:35.72–00:44.96 | Custom BIO program | Now I’ll change the code so each processor adds its number to the message. That way, we can see exactly whose messages arrive. |
| 00:44.96–00:49.84 | Packet results | All at once, only one message arrives. Taking turns, all four arrive. |
| 00:49.84–00:57.52 | Solana Devnet | Next, we fetch a transaction from Solana’s test network, Devnet. Dabao checks its digital signature. |
| 00:57.52–01:04.76 | One-bit test | Dabao and the browser both accept the signature. We change just one bit, and both reject it. |

## What happened in plain language

The first processor saw a normal temperature. When all four processors reported at the same instant, only that first result reached the shared alert register. The second and fourth readings were above the limit, but neither warning appeared. We kept the same readings and gave each processor a separate turn. Both warnings arrived.

The readings were samples. The hardware results came from a physical Dabao A0 over USB. BIO-sim let us inspect internal signals. The simulator's internal alert bits matched the board in the separated run, even though its separate status read returned zero. The cause of that difference is still open.

The final check is separate. Solana’s public Devnet service reported the transaction as finalized. Dabao and the browser each verified the same signed message, then rejected a copy with one signature bit changed. No funds moved in this verification.
