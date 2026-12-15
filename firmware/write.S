.option norvc
.text
# After readiness, release each group with a persistent FIFO event.
lui x27,0x10000
srli x1,x31,30
slli x2,x1,3
1: addi x2,x2,-1
bgtz x2,1b
mv x18,x1
mv x3,x30
# Each core attempts exactly one write of its hardware ID into F1.
mv x17,x1
# Independent staggered completion tokens in F0, even for a lost write.
slli x2,x1,3
2: addi x2,x2,-1
bgtz x2,2b
mv x16,x1
3: j 3b
