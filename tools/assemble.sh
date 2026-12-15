set -eu
mkdir -p .local
for name in read write probe kernel; do
  riscv64-unknown-elf-as -march=rv32i -mabi=ilp32 firmware/$name.S -o .local/$name.o
  riscv64-unknown-elf-objcopy -O binary -j .text .local/$name.o .local/$name.bin
  sha256sum .local/$name.bin
  python3 tools/check_image.py .local/$name.bin
done
python3 - <<'PY'
import struct, pathlib
words = struct.unpack("<16I", pathlib.Path(".local/probe.bin").read_bytes())
if words[7:11] != (0x8893,0x13,0x13,0x13) or words[-1]!=0x6f:
    raise ValueError("Probe write, padding or park opcode moved")
kernel = struct.unpack("<40I", pathlib.Path(".local/kernel.bin").read_bytes())
if (kernel[2:9:2] != (0x213,0x26213,0x26213,0x26213)
        or kernel[14:26] != (0x13,)*12 or kernel[31:35] != (0x20893,0x13,0x13,0x13)):
    raise ValueError("Kernel input, program or output window moved")
PY
