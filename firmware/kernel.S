.option norvc
.text
# x4 = a 16-bit unsigned sample, loaded in nibbles to keep x20
# out of both encoded source fields. See tools/assemble.sh for offsets.
lui x27,0x10000
srli x1,x31,30
addi x4,x0,0
slli x4,x4,4
ori x4,x4,0
slli x4,x4,4
ori x4,x4,0
slli x4,x4,4
ori x4,x4,0
addi x5,x0,0
addi x6,x0,0
addi x7,x0,0
addi x8,x0,0
addi x9,x0,0
# 14..25: validated straight-line RV32I instructions
.rept 12
nop
.endr
# All variable computation precedes the common release.
slli x2,x1,5
1: addi x2,x2,-1
bgtz x2,1b
mv x18,x1
mv x3,x30
# 31..34: move one write within this window.
mv x17,x4
nop
nop
nop
slli x2,x1,3
2: addi x2,x2,-1
bgtz x2,2b
mv x16,x1
3: j 3b
