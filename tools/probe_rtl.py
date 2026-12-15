"""Generate the complete four-writer experiment matrix or replay one configuration."""
import argparse
import hashlib
import itertools
import json
import re
import shutil
import subprocess
import tempfile
from concurrent.futures import ProcessPoolExecutor
from io import StringIO
from pathlib import Path
from edges import extract

REV = '7e9c9615e1c900c7ddae1c4645a87078b217abc3'
SIM = Path('.local/bio-sim')
TEMPLATE = Path('.local/probe.bin').read_bytes()
CONVERTER = shutil.which('fst2vcd') or '.local/gtk/usr/bin/fst2vcd'


def experiment(key, keep=None):
    if not re.fullmatch('[0-4][0-3f]{4}', key) or key[1:] == 'ffff':
        raise ValueError('Use a depth 0..4 and four offsets 0..3 or f (parked)')
    depth = int(key[0])
    commands = []
    def send(cmd, **kwargs):
        commands.append(dict(cmd=cmd, **kwargs))
    def observe():
        send('run', cycles=500)
        send('peek', name='sfr_flevel')
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        for core, slot in enumerate(key[1:]):
            image = bytearray(TEMPLATE)
            image[28:32] = TEMPLATE[32:36]
            if slot == 'f':
                image[28:32] = TEMPLATE[60:64]
            else:
                at = 28 + int(slot)*4
                image[at:at+4] = TEMPLATE[28:32]
            path = root / f'core{core}.bin'
            path.write_bytes(image)
            send('load', core=core, bin=str(path))
            send('clock', core=core, style='fixed', div_int=1)
        send('poke', name='sfr_elevel', value=0x10540000)
        send('poke', name='sfr_etype', value=0xf00000)
        send('start', cores=list(range(4)))
        observe()
        if depth:
            send('fifo_write', bank=1, data=list(range(128,128+depth)))
        observe()
        send('fifo_write', bank=2, value=1)
        observe()
        for bank in (1, 0):
            send('fifo_drain', bank=bank)
        trace = str(root/'probe.fst')
        config = root/'probe.json'
        config.write_text(json.dumps(dict(commands=commands, trace=dict(file=trace))))
        log = subprocess.check_output([str(SIM/'build/bio_sim'), str(config)],
                                      stderr=subprocess.STDOUT, text=True, timeout=15)
        levels = [int(x,16) for x in re.findall(r'\[peek\] sfr @0x00c = 0x(\w+)',log)]
        drain = [int(x,16) for x in re.findall(r'\[fifo_drain\] +\[\d+\] = 0x(\w+)',log)]
        if len(levels)!=3 or levels[:2]!=[1024,1024+16*depth] or levels[2]%16!=4-key.count('f'):
            raise ValueError((key, levels, drain, log[-800:]))
        vcd = subprocess.check_output([CONVERTER,trace], text=True, timeout=15)
        if keep:
            # Make the reproducer movable. Run bio_sim from inside this directory.
            keep.mkdir(parents=True,exist_ok=False)
            for file in root.glob('*.bin'):
                shutil.copy(file, keep)
            shutil.copy(trace, keep)
            (keep/'sim.log').write_text(log)
            for command in commands:
                if 'bin' in command:
                    command['bin'] = Path(command['bin']).name
            (keep/'probe.json').write_text(json.dumps(
                dict(commands=commands, trace=dict(file='rerun.fst')), indent=2))
        edges = [[e['edge'],sum(1 << c for c in e['cores']),e['level'],e['writeEnable'],
                  e['data'],e['stall']] for e in extract(StringIO(vcd), True) if e['cores']]
        return [levels[1:], drain, edges]


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('key', nargs='?')
    args.add_argument('--out', type=Path, default=Path('.local/probe-rtl.json'))
    args.add_argument('--workers', type=int, default=6)
    args.add_argument('--keep', type=Path, help='New directory for one replay, log and waveform')
    flags = args.parse_args()
    if subprocess.check_output(['git','-C',str(SIM),'rev-parse','HEAD'],text=True).strip()!=REV:
        raise ValueError('Use the pinned BIO-sim revision')
    if flags.key:
        print(json.dumps(experiment(flags.key, flags.keep)))
    else:
        if flags.keep:
            args.error('--keep requires a probe key')
        keys = [''.join(s) for s in itertools.product('01234',*['0123f']*4)
                if s[1:]!=tuple('ffff')]
        rows = {}
        with ProcessPoolExecutor(flags.workers) as pool:
            for key, result in zip(keys, pool.map(experiment, keys, chunksize=4)):
                rows[key] = result
                if len(rows)%120==0:
                    print(len(rows), 'of',len(keys),flush=True)
        version = subprocess.check_output(['verilator','--version'],text=True).strip()
        flags.out.write_text(json.dumps(dict(rev=REV,version=version,
            template=hashlib.sha256(TEMPLATE).hexdigest(),rows=rows),separators=(',',':'))+'\n')
