# TickTrace · narrated demo

Recorded board experiments by Anshit Raj. Synthetic Indian English narration.

**00:00**  Look at the word PASS. Four letters in, four letters out. You'd probably move on, right?

**00:07**  Now look at the little numbers. Both processors picked up card three. Card four is still sitting in the queue.

**00:16**  Give them separate turns, and the last card finally gets read. The word on screen looks exactly the same.

**00:23**  That's why I built TickTrace. Here, all four BIO cores on a Dabao board write their own numbers into a shared queue.

**00:32**  There's room for everyone. All four say they're done. But the only number in the queue is zero.

**00:39**  Let's click Minimize. Now the queue starts empty, and only two cores are writing. We still lose one.

**00:48**  Each core works fine on its own. Watch what happens when I move the second write just one instruction later. Both numbers make it through.

**00:57**  I tested 3,120 combinations twice on the same board. In each run, 2,080 lost at least one number.

**01:07**  Why run a simulator if we have the board? USB tells us what arrived. BIO-sim lets us see both requests reach the circuit, and just one get through.

**01:18**  For every case that lost a number, we found a different timing that worked on the board and in simulation.

**01:25**  Here's why that matters. These are sample temperatures. The limit is eight degrees. Two readings are over it.

**01:34**  We're reading a real board over USB. When all four cores report together, the first core's all clear gets through. Both warnings disappear.

**01:45**  Keep the readings exactly the same. Give each core a turn, and there they are. Both warnings.

**01:52**  Every square here is a hardware test. We missed at least one warning in 184 of these 256 timings.

**02:01**  You can try your own code too. Here I'm tagging each packet with the number of the core that sent it.

**02:08**  Run it on the board. One packet comes through. Separate the writes, and we get all four.

**02:16**  One last check. The browser fetches a real transaction from Solana Devnet. The board checks its digital signature.

**02:25**  The board and the browser both accept it. Flip just one bit in the signature, and both reject it. No money moves.

**02:34**  Try the recorded runs in your browser. Start with that second S. It's surprisingly easy to miss.
