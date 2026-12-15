set -eu
mkdir -p .local
for name in read write; do
  riscv64-unknown-elf-as -march=rv32i -mabi=ilp32 firmware/$name.S -o .local/$name.o
  riscv64-unknown-elf-objcopy -O binary -j .text .local/$name.o .local/$name.bin
  sha256sum .local/$name.bin
  python3 tools/check_image.py .local/$name.bin
done
