.option norvc
.text
# All four cores rendezvous, including the ones that will park.
lui x27,0x10000
srli x1,x31,30
slli x2,x1,3
1: addi x2,x2,-1
bgtz x2,1b
mv x18,x1
mv x3,x30
# Patch words 7..10 with one write and three nops, or park at word 7.
mv x17,x1
nop
nop
nop
# Padding before AND after the write keeps the acknowledgement epoch fixed.
slli x2,x1,3
2: addi x2,x2,-1
bgtz x2,2b
mv x16,x1
3: j 3b
