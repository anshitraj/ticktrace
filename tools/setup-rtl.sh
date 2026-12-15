set -eu
mkdir -p .local
rev=7e9c9615e1c900c7ddae1c4645a87078b217abc3
if [ ! -d .local/bio-sim ]; then
  git clone https://github.com/baochip/bio-sim .local/bio-sim
  git -C .local/bio-sim checkout --detach "$rev"
fi
test "$(git -C .local/bio-sim rev-parse HEAD)" = "$rev" || { echo 'Unexpected simulator revision'; exit 1; }
bash tools/assemble.sh
make -C .local/bio-sim build
python3 tools/rtl.py BOAT 0102 --trace
