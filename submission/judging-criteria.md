# Judge’s guide

**Start with [Discover](https://github.com/anshitraj/dabao/raw/refs/heads/main/submission/Discover.html).** Save the file and open it in Chrome or Edge. Choose **Minimize**, then **Verify repair**. Watch the missing ID return. **Which rule predicts the queue?** tests four explanations against 3,120 recorded cases. The [walkthrough](../docs/discover.mp4) also shows the live simulator. From a checkout with Node 24, `npm run discover` regenerates the report without installing packages.

| Criterion | What to try |
|---|---|
| Works | Connect a dedicated board running Dabao Processor Lab, click **Run live test**, then **Separate the readers**. The output still says PASS, but the numbers on the cards change. Try your own four letters with **Change word**. See the [live Chrome pair](../docs/chrome-repair-pass.json). |
| New | The reader broadcast is documented. Dabao Processor Lab tracks each card by number, separates readers while preserving their order and includes a [writer experiment](../docs/writer-finding.md) that tests the programming guide’s waiting rule against real hardware and RTL. |
| Open | MIT source and reproducible inputs. Run `npm run verify:silicon` with Node 24, even without a board. The independent Python decoder checks all four captures and verifies the two new hardware fingerprints. |
| Uses the silicon | Four BIO cores, register FIFOs, hardware IDs, threshold events and the on-board VexRiscv host running USB CDC. The hardware random number generator picks the test order. The on-chip SHA-256 accelerator fingerprints each ordered set of USB replies. Chrome independently checks the recording. |

The [official brief](https://crossbar-inc.com/pages/dabao-hackathon) allows any stack. Dabao Processor Lab focuses on verification, BIO and tooling. A native RISC-V application manages the four processors. No operating system, protected processes, die inspection or signing key is involved.

Start at the [README](../README.md). [Chrome report](../docs/chrome-hardware.md) · [Limits](known-limitations.md) · [Credits](../docs/research.md).
