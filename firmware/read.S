.option norvc
.text
# Patch only the high byte of instruction 0 with a FIFO event mask.
lui x27,0x10000
srli x1,x31,30
slli x2,x1,3
1: addi x2,x2,-1
bgtz x2,1b
mv x18,x1
mv x3,x30
mv x4,x16
# Spread reports after the sample. Host waits between releases.
slli x2,x1,3
2: addi x2,x2,-1
bgtz x2,2b
slli x5,x1,30
or x17,x4,x5
3: j 3b
