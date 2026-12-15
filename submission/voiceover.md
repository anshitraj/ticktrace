# Dabao Processor Lab voiceover

[Watch the walkthrough](../docs/apps.mp4) · [Download the timed script](../docs/voiceover.srt) · [Inspect the hardware results](../docs/chip-apps.md#live-solana-devnet-verification)

Use the start of the MP4 as zero. The recording runs 64.76 seconds at 25 frames per second. Read the words in the last column, leaving a short breath at each change of scene. These cues follow the picture. The captions already in the video summarize the results.

| Time in the video | On screen | Narration |
|---|---|---|
| 00:00.00–00:08.68 | Opening | Two crates are too warm. Why did the chip report zero alerts? We built Dabao Processor Lab to find out. |
| 00:08.68–00:12.16 | Sample temperatures | Two of these four samples exceed eight degrees Celsius. |
| 00:12.16–00:19.76 | Simultaneous writes | All four cores write at once. Core zero wins, and its reading is normal. Both warnings disappear. |
| 00:19.76–00:22.80 | Separated writes | We stagger the writes. Both alerts arrive. |
| 00:22.80–00:30.00 | Hardware and simulation | The board shows us the result. BIO-sim lets us look inside the circuit and see which update got through. |
| 00:30.00–00:35.72 | Timing sweep | We tested 256 timings. 184 lost at least one alert. |
| 00:35.72–00:44.96 | Custom BIO program | Now I’m changing the program itself. I add nine to each reading, then tag each packet with the core that sent it. |
| 00:44.96–00:49.84 | Packet results | Writing together, one packet gets through. Taking turns, all four arrive. |
| 00:49.84–00:57.52 | Solana Devnet | Next, we fetch a finalized transaction from Solana Devnet. Dabao checks its digital signature right on the chip. |
| 00:57.52–01:04.76 | One-bit test | Dabao and the browser both accept the original. Flip one signature bit, and both reject it. |

## What happened in plain language

All four cores finished their work. They shared one place to write alerts, and when they wrote at the same instant, only one update survived in this test. Core zero had no warning to send, so the shared result looked normal even though crates 2 and 4 were too warm. We gave each core a separate turn. Both warnings appeared with the same readings and code.

The readings were samples. The hardware results came from a physical Dabao A0 over USB. BIO-sim let us inspect internal signals. The simulator's internal alert bits matched the board in the separated run, even though its separate status read returned zero. The cause of that difference is still open.

The final check is separate. Solana’s public Devnet service reported the transaction as finalized. Dabao and the browser each verified the same signed message, then rejected a copy with one signature bit changed. No funds moved in this verification.
