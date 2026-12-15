# Dabao Processor Lab · Verification report

2026-12-15T18:02:29.280Z · Chrome Web Serial

COMPLETE · 1125/1125 board responses matched RTL. 1125 requested.
225/225 cases · 900 repeat trials · 0 changed from first observation.
360 trials delivered all four distinct card or writer IDs. A delivery failure can agree with RTL.
BOAT 375 · PASS 375 · Writers 375
Seed 3956390544 · shuffled blocks of 225 · host timestamps only. Cycle evidence comes from RTL.

## USB transcript
Dabao SCE and independent SHA-256 matched for the opening and 1125 ordered USB replies, including line feeds.
SHA-256 52b5c81ce06812d5da658a1fe6181512c6ddff6fb91d4cad1635ca68a05842ba
Hardware random sample ebd1ba90a0a967b557b32f6f799b15ca · order chosen by Dabao.
This public checksum detects differences. It cannot prove board identity or protect host metadata. The verifier recomputes the summary separately.

BIO-sim 7e9c9615e1c900c7ddae1c4645a87078b217abc3
Reader SHA-256 67c24885135e9b07b44b892eab499a634449f09bc878368f3462fa47b6815600
Writer SHA-256 13d2875858e3ae662a92c1b7abf57da9a5cb6bfd857847130393ca320da517c8
Reproduce with `npm run verify:silicon -- --port COMn --seed 3956390544 --runs 1125`.


## Mismatches and changed repeats

## Tested schedules

| Test | Group per core | Trials | RTL matches |
|---|---|---:|---:|
| BOAT | 0000 | 5 | 5 |
| BOAT | 0001 | 5 | 5 |
| BOAT | 0010 | 5 | 5 |
| BOAT | 0011 | 5 | 5 |
| BOAT | 0012 | 5 | 5 |
| BOAT | 0021 | 5 | 5 |
| BOAT | 0100 | 5 | 5 |
| BOAT | 0101 | 5 | 5 |
| BOAT | 0102 | 5 | 5 |
| BOAT | 0110 | 5 | 5 |
| BOAT | 0111 | 5 | 5 |
| BOAT | 0112 | 5 | 5 |
| BOAT | 0120 | 5 | 5 |
| BOAT | 0121 | 5 | 5 |
| BOAT | 0122 | 5 | 5 |
| BOAT | 0123 | 5 | 5 |
| BOAT | 0132 | 5 | 5 |
| BOAT | 0201 | 5 | 5 |
| BOAT | 0210 | 5 | 5 |
| BOAT | 0211 | 5 | 5 |
| BOAT | 0212 | 5 | 5 |
| BOAT | 0213 | 5 | 5 |
| BOAT | 0221 | 5 | 5 |
| BOAT | 0231 | 5 | 5 |
| BOAT | 0312 | 5 | 5 |
| BOAT | 0321 | 5 | 5 |
| BOAT | 1000 | 5 | 5 |
| BOAT | 1001 | 5 | 5 |
| BOAT | 1002 | 5 | 5 |
| BOAT | 1010 | 5 | 5 |
| BOAT | 1011 | 5 | 5 |
| BOAT | 1012 | 5 | 5 |
| BOAT | 1020 | 5 | 5 |
| BOAT | 1021 | 5 | 5 |
| BOAT | 1022 | 5 | 5 |
| BOAT | 1023 | 5 | 5 |
| BOAT | 1032 | 5 | 5 |
| BOAT | 1100 | 5 | 5 |
| BOAT | 1101 | 5 | 5 |
| BOAT | 1102 | 5 | 5 |
| BOAT | 1110 | 5 | 5 |
| BOAT | 1120 | 5 | 5 |
| BOAT | 1200 | 5 | 5 |
| BOAT | 1201 | 5 | 5 |
| BOAT | 1202 | 5 | 5 |
| BOAT | 1203 | 5 | 5 |
| BOAT | 1210 | 5 | 5 |
| BOAT | 1220 | 5 | 5 |
| BOAT | 1230 | 5 | 5 |
| BOAT | 1302 | 5 | 5 |
| BOAT | 1320 | 5 | 5 |
| BOAT | 2001 | 5 | 5 |
| BOAT | 2010 | 5 | 5 |
| BOAT | 2011 | 5 | 5 |
| BOAT | 2012 | 5 | 5 |
| BOAT | 2013 | 5 | 5 |
| BOAT | 2021 | 5 | 5 |
| BOAT | 2031 | 5 | 5 |
| BOAT | 2100 | 5 | 5 |
| BOAT | 2101 | 5 | 5 |
| BOAT | 2102 | 5 | 5 |
| BOAT | 2103 | 5 | 5 |
| BOAT | 2110 | 5 | 5 |
| BOAT | 2120 | 5 | 5 |
| BOAT | 2130 | 5 | 5 |
| BOAT | 2201 | 5 | 5 |
| BOAT | 2210 | 5 | 5 |
| BOAT | 2301 | 5 | 5 |
| BOAT | 2310 | 5 | 5 |
| BOAT | 3012 | 5 | 5 |
| BOAT | 3021 | 5 | 5 |
| BOAT | 3102 | 5 | 5 |
| BOAT | 3120 | 5 | 5 |
| BOAT | 3201 | 5 | 5 |
| BOAT | 3210 | 5 | 5 |
| PASS | 0000 | 5 | 5 |
| PASS | 0001 | 5 | 5 |
| PASS | 0010 | 5 | 5 |
| PASS | 0011 | 5 | 5 |
| PASS | 0012 | 5 | 5 |
| PASS | 0021 | 5 | 5 |
| PASS | 0100 | 5 | 5 |
| PASS | 0101 | 5 | 5 |
| PASS | 0102 | 5 | 5 |
| PASS | 0110 | 5 | 5 |
| PASS | 0111 | 5 | 5 |
| PASS | 0112 | 5 | 5 |
| PASS | 0120 | 5 | 5 |
| PASS | 0121 | 5 | 5 |
| PASS | 0122 | 5 | 5 |
| PASS | 0123 | 5 | 5 |
| PASS | 0132 | 5 | 5 |
| PASS | 0201 | 5 | 5 |
| PASS | 0210 | 5 | 5 |
| PASS | 0211 | 5 | 5 |
| PASS | 0212 | 5 | 5 |
| PASS | 0213 | 5 | 5 |
| PASS | 0221 | 5 | 5 |
| PASS | 0231 | 5 | 5 |
| PASS | 0312 | 5 | 5 |
| PASS | 0321 | 5 | 5 |
| PASS | 1000 | 5 | 5 |
| PASS | 1001 | 5 | 5 |
| PASS | 1002 | 5 | 5 |
| PASS | 1010 | 5 | 5 |
| PASS | 1011 | 5 | 5 |
| PASS | 1012 | 5 | 5 |
| PASS | 1020 | 5 | 5 |
| PASS | 1021 | 5 | 5 |
| PASS | 1022 | 5 | 5 |
| PASS | 1023 | 5 | 5 |
| PASS | 1032 | 5 | 5 |
| PASS | 1100 | 5 | 5 |
| PASS | 1101 | 5 | 5 |
| PASS | 1102 | 5 | 5 |
| PASS | 1110 | 5 | 5 |
| PASS | 1120 | 5 | 5 |
| PASS | 1200 | 5 | 5 |
| PASS | 1201 | 5 | 5 |
| PASS | 1202 | 5 | 5 |
| PASS | 1203 | 5 | 5 |
| PASS | 1210 | 5 | 5 |
| PASS | 1220 | 5 | 5 |
| PASS | 1230 | 5 | 5 |
| PASS | 1302 | 5 | 5 |
| PASS | 1320 | 5 | 5 |
| PASS | 2001 | 5 | 5 |
| PASS | 2010 | 5 | 5 |
| PASS | 2011 | 5 | 5 |
| PASS | 2012 | 5 | 5 |
| PASS | 2013 | 5 | 5 |
| PASS | 2021 | 5 | 5 |
| PASS | 2031 | 5 | 5 |
| PASS | 2100 | 5 | 5 |
| PASS | 2101 | 5 | 5 |
| PASS | 2102 | 5 | 5 |
| PASS | 2103 | 5 | 5 |
| PASS | 2110 | 5 | 5 |
| PASS | 2120 | 5 | 5 |
| PASS | 2130 | 5 | 5 |
| PASS | 2201 | 5 | 5 |
| PASS | 2210 | 5 | 5 |
| PASS | 2301 | 5 | 5 |
| PASS | 2310 | 5 | 5 |
| PASS | 3012 | 5 | 5 |
| PASS | 3021 | 5 | 5 |
| PASS | 3102 | 5 | 5 |
| PASS | 3120 | 5 | 5 |
| PASS | 3201 | 5 | 5 |
| PASS | 3210 | 5 | 5 |
| write | 0000 | 5 | 5 |
| write | 0001 | 5 | 5 |
| write | 0010 | 5 | 5 |
| write | 0011 | 5 | 5 |
| write | 0012 | 5 | 5 |
| write | 0021 | 5 | 5 |
| write | 0100 | 5 | 5 |
| write | 0101 | 5 | 5 |
| write | 0102 | 5 | 5 |
| write | 0110 | 5 | 5 |
| write | 0111 | 5 | 5 |
| write | 0112 | 5 | 5 |
| write | 0120 | 5 | 5 |
| write | 0121 | 5 | 5 |
| write | 0122 | 5 | 5 |
| write | 0123 | 5 | 5 |
| write | 0132 | 5 | 5 |
| write | 0201 | 5 | 5 |
| write | 0210 | 5 | 5 |
| write | 0211 | 5 | 5 |
| write | 0212 | 5 | 5 |
| write | 0213 | 5 | 5 |
| write | 0221 | 5 | 5 |
| write | 0231 | 5 | 5 |
| write | 0312 | 5 | 5 |
| write | 0321 | 5 | 5 |
| write | 1000 | 5 | 5 |
| write | 1001 | 5 | 5 |
| write | 1002 | 5 | 5 |
| write | 1010 | 5 | 5 |
| write | 1011 | 5 | 5 |
| write | 1012 | 5 | 5 |
| write | 1020 | 5 | 5 |
| write | 1021 | 5 | 5 |
| write | 1022 | 5 | 5 |
| write | 1023 | 5 | 5 |
| write | 1032 | 5 | 5 |
| write | 1100 | 5 | 5 |
| write | 1101 | 5 | 5 |
| write | 1102 | 5 | 5 |
| write | 1110 | 5 | 5 |
| write | 1120 | 5 | 5 |
| write | 1200 | 5 | 5 |
| write | 1201 | 5 | 5 |
| write | 1202 | 5 | 5 |
| write | 1203 | 5 | 5 |
| write | 1210 | 5 | 5 |
| write | 1220 | 5 | 5 |
| write | 1230 | 5 | 5 |
| write | 1302 | 5 | 5 |
| write | 1320 | 5 | 5 |
| write | 2001 | 5 | 5 |
| write | 2010 | 5 | 5 |
| write | 2011 | 5 | 5 |
| write | 2012 | 5 | 5 |
| write | 2013 | 5 | 5 |
| write | 2021 | 5 | 5 |
| write | 2031 | 5 | 5 |
| write | 2100 | 5 | 5 |
| write | 2101 | 5 | 5 |
| write | 2102 | 5 | 5 |
| write | 2103 | 5 | 5 |
| write | 2110 | 5 | 5 |
| write | 2120 | 5 | 5 |
| write | 2130 | 5 | 5 |
| write | 2201 | 5 | 5 |
| write | 2210 | 5 | 5 |
| write | 2301 | 5 | 5 |
| write | 2310 | 5 | 5 |
| write | 3012 | 5 | 5 |
| write | 3021 | 5 | 5 |
| write | 3102 | 5 | 5 |
| write | 3120 | 5 | 5 |
| write | 3201 | 5 | 5 |
| write | 3210 | 5 | 5 |