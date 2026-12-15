# Dabao Processor Lab · live demonstration

**Open Discover first.** “Four writers finished. How many messages arrived?” Point to C0 in the queue. “There was space for all four. The board matches the published circuit. Does that match what a programmer would expect?”

Choose **Minimize**. “Two writers and an empty queue are enough. Each works alone. Here both report finishing, yet one message disappears.” Choose **Verify repair**. “We moved the second write one instruction later. Both messages arrived.” Pick a timing square and inspect its result.

Show the selected experiments under **Check the evidence**. Use **Repeat on USB** on a connected probe-enabled board or **Rerun BIO-sim** with the local simulator. Point out the source label. The bundled explorer uses a recorded sweep. The [walkthrough](../docs/discover.mp4) shows recorded USB results and a fresh simulation.

## Optional reader demonstration

Open the app in Chrome with the board plugged in. Start with PASS. If Chrome asks for a port, choose **Dabao USB Serial - Dabao CDC**. Check for **Live Dabao · USB** after the run. Without hardware, choose **See an example** and tell the audience this is an earlier measurement.

**First 20 seconds · Ask the audience**  
“Four processors are about to read PASS. How can we tell if anyone reads the second S?” Click **Run live test**. “It says PASS. Follow the split arrows from the first S. Processors 3 and 4 both read card 03. Card 04 stayed behind.” Choose **Separate the readers**. “Same word, four different cards. Only the timing changed.” Invite someone to choose four letters. Use **Change word**, type them and run the pair again.

**Next 20 seconds · Reverse the experiment**  
Choose **Try four writers**. “Now all four processors send their numbers. All four report finishing. How many messages actually arrived?” Point to the single entry. Click **Separate the writers**. “One change restores all four.” The detailed Writers page shows the completion tokens and the simulated clock edge.

**Next 30 seconds · Let someone else check**  
Click **Open hardware report**. If connected, click **Start stress test** and wait for completion. “The board chooses a random order. We test 225 arrangements five times. The browser checks the result against the simulated circuit, and checks the recording against a fingerprint made on the board.” Point out that the fingerprint checks the recording, while the match count checks the design. Show the number that delivered four distinct IDs. Download **Full JSON** and choose **Check file** to repeat the check offline.

**Optional technical dive · BOAT becomes BOBA**  
Choose **All tools**, then **Workbench**. Set BOAT and the BOAT → BOBA preset, select **Physical Dabao** or **Dabao · saved sweep**, then run or replay. “Processors 0 and 2 took the same B. T stayed behind.” Open **View evidence** and inspect the RTL table. “At simulated edge 6817 there are two readers and one dequeue. The board measures delivery and queue state. Clock edges come from simulation.” Return to the workbench and click **Read one at a time**. “The solver keeps core 2 before core 1. That gives BAOT in core order. Every card was read once.”

Close with “A chip can match its design perfectly and still surprise the person writing the software.”
