# Proposed BIO guide clarification

Draft for review against the [contention paragraph](https://github.com/baochip/baochip-1x/blob/750f0e844bfd0a1bb238aa40c99ee1949e3f7ed5/docs/src/ch02-00-bio-overview.md#L123-L127). No upstream issue or patch has been submitted.

## Suggested wording

On the tested Dabao A0, simultaneous BIO writes to the same FIFO can advance both cores while enqueueing only one value, even when the FIFO has space for both. With a common release and divider of one, the lowest-numbered writer won each tie in our tests. If every value matters, schedule distinct write slots or serialize access. Check delivery by reading the destination. A separate completion flag alone cannot establish delivery.

We observed a related behavior for simultaneous writes to the software event set and clear registers. Different cores writing disjoint masks in one slot can lose updates, even when the selected core writes zero. Separate writes when all event bits matter.

## Regression cases to reproduce before adopting this wording

| Case | Observation on one A0 | Control |
|---|---|---|
| Empty F1, C0 and C1 write their IDs at once | F0 returns 0 and 1, F1 returns 0 | Move C1 one instruction later and F1 returns 0 then 1 |
| All four set one bit apiece | 0x000001 | Four slots yield 0x00000f |
| All four clear one bit apiece | 0xfffffe | Four slots yield 0xfffff0 |
| Set masks 0, 2, 0, 8 | 0x000000 | Four slots yield 0x00000a |

Run `npm run discover` for the [FIFO evidence](discovery.md) and `npm run programs` for the [program evidence](chip-apps.md). The new event experiment distinguishes the simulator's internal latch from the software-visible status read. That read differed in the pinned build. Independent reproduction on another simulator build and board revision would help establish the scope. The tests do not cover a full FIFO, simultaneous host traffic, different clock ratios or concurrent set and clear.
