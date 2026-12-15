# SameTick · live demonstration

Open the app in Chrome with the board plugged in. Start with PASS. If Chrome asks for a port, choose **Dabao USB Serial - Dabao CDC**. Check for **Live Dabao · USB** after the run. Without hardware, choose **See an example** and tell the audience this is an earlier measurement.

**First 20 seconds · Ask the audience**  
“Four people take four orders. Two happen to be the same item. If the names match, did everyone get a different order?” Click **Run live test**. “It says PASS. Follow the split arrows from the first S. Job 03 went to two processors. Job 04 stayed behind.” Choose **Separate the readers**. “Same word, four different jobs. Only the timing changed.” Invite someone to choose four letters. Use **Change word**, type them and run the pair again.

**Next 20 seconds · Reverse the experiment**  
Choose **Try four writers**. “Now all four processors send their numbers. All four report finishing. How many messages actually arrived?” Point to the single entry. Click **Separate the writers**. “One change restores all four.” The detailed Writers page shows the completion tokens and the simulated clock edge.

**Next 30 seconds · Let someone else check**  
Click **Open hardware report**. If connected, click **Start stress test** and wait for completion. “The board chooses a random order. We test 225 arrangements five times. The browser checks the result against the simulated circuit, and checks the recording against a fingerprint made on the board.” Point out that the fingerprint checks the recording, while the match count checks the design. Show the number that delivered four distinct IDs. Download **Full JSON** and choose **Check file** to repeat the check offline.

**Optional technical dive · BOAT becomes BOBA**  
Choose **All tools**, then **Workbench**. Set BOAT and the BOAT → BOBA preset, select **Physical Dabao** or **Dabao · saved sweep**, then run or replay. “Processors 0 and 2 took the same B. T stayed behind.” Open **View evidence** and inspect the RTL table. “At simulated edge 6817 there are two readers and one dequeue. The board measures delivery and queue state. Clock edges come from simulation.” Return to the workbench and click **Make every job unique**. “The solver keeps core 2 before core 1. That gives BAOT in core order. Every job arrived.”

Close with “A chip can match its design perfectly and still surprise the person writing the software.”
