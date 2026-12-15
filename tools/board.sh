set -eu
bash tools/assemble.sh
sdk=.local/sdk
rev=26003ea0e64d36519e5860c553e99b2324ab9922
test "$(git -C "$sdk" rev-parse HEAD)" = "$rev"
tmp=$(mktemp -d)
git -C "$sdk" archive HEAD | tar -x -C "$tmp"
mono=.local/monocypher
if [ ! -d "$mono" ]; then
    git clone --branch 4.0.2 --depth=1 https://github.com/LoupVaillant/Monocypher.git "$mono"
fi
test "$(git -C "$mono" rev-parse HEAD)" = 0d85f98c9d9b0227e42cf795cb527dff372b40a4
git -C "$mono" archive HEAD src/monocypher.{c,h} src/optional/monocypher-ed25519.{c,h} |
    tar -x -C "$tmp"
cp "$tmp"/src/optional/monocypher-ed25519.{c,h} "$tmp/src"
python3 - "$tmp" <<'PY'
from pathlib import Path
import struct,hashlib,sys
root=Path(sys.argv[1])
# Fail closed if the SDK's secondary polling limit expires before data arrives.
trng=root/'src/bao1x/hardware_trng/trng.c'
driver=trng.read_text()
mark='    /* Read from buffer B */'
assert driver.count(mark)==1
trng.write_text(driver.replace(mark, '''    if(FIFO5_COUNT()<word_count) {
        TRNG_AR = 0xA5;
        return -2;
    }
''' + mark))
main=root/'examples/usb_cdc/main.c'
build=root/'bao_flash.sh'
driver=build.read_text()
marker='            third_party/tinyusb/src/tusb.c'
assert driver.count(marker)==1
build.write_text(driver.replace(marker, '            src/monocypher.c\n            src/monocypher-ed25519.c\n'+marker)
                 .replace('CFLAGS="-Os ', 'CFLAGS="-Os -ffunction-sections -fdata-sections -Isrc '))
main.with_name('apps.inc').write_bytes(Path('firmware/apps.c').read_bytes())
s=main.read_text()
main.write_text(s[:s.index('static void echo_task')]+Path('firmware/host.c').read_text()+'\n'+s[s.index('int main(void)'):])
with main.with_name('image.h').open('w') as hdr:
    for name in ('read','write','probe','kernel'):
        data=Path('.local/'+name+'.bin').read_bytes()
        hdr.write('#define '+name.upper()+'_HASH "'+hashlib.sha256(data).hexdigest()+'"\n')
        hdr.write('static uint32_t '+name+'_code[]={'+','.join(hex(x[0]) for x in struct.iter_unpack('<I',data))+'};\n')
PY
sed -i 's/riscv-none-elf-/riscv64-unknown-elf-/g' "$tmp/bao_flash.sh"
echo "Temporary build $tmp"
bash "$tmp/bao_flash.sh" build usb_cdc
cp "$tmp/build/usb_cdc.uf2" .local/sametick.uf2
sha256sum .local/sametick.uf2
