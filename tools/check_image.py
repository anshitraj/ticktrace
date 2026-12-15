"""Static checks for the small RV32I BIO program, not a general disassembler."""
import struct, sys
from pathlib import Path
code = Path(sys.argv[1] if len(sys.argv)>1 else '.local/read.bin').read_bytes()
if code[:4] != bytes.fromhex('b70d0010'):
    raise ValueError('First instruction must be lui x27,0x10000')
for slot in range(4):
    image = bytearray(code)
    image[3] = 16 << slot
    for index,(insn,) in enumerate(struct.iter_unpack('<I',image)):
        op, rs1, rs2 = insn & 127, (insn >> 15) & 31, (insn >> 20) & 31
        if op not in {0x37,0x17,0x6f,0x13,0x33,0x63}:
            raise ValueError(f'Unexpected instruction at word {index}')
        if op in {0x37,0x17,0x6f} and rs1 in {16,17,18,19,20,30}:
            raise ValueError(f'Phantom rs1 risk at word {index}')
        if op not in {0x33,0x63} and rs2 == 20:
            raise ValueError(f'Phantom rs2 risk at word {index}')
print('Checked four RV32I mask variants')
