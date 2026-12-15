"""Run a bounded four-core program using the pinned BIO-sim executable."""
import hashlib, json, re, shutil, struct, subprocess, sys, tempfile
from pathlib import Path

SIM = Path('.local/bio-sim')
REV = '7e9c9615e1c900c7ddae1c4645a87078b217abc3'
TEMPLATE = Path('.local/kernel.bin').read_bytes()
HASH = hashlib.sha256(TEMPLATE).hexdigest()

def latch(trace):
    converter=shutil.which('fst2vcd') or '.local/gtk/usr/bin/fst2vcd'
    vcd=subprocess.check_output([converter,str(trace)],text=True,timeout=8)
    block=vcd.split('$scope module event_aggregator $end',1)[1].split('$upscope',1)[0]
    symbol=re.search(r'\$var \w+ 24 (\S+) q ',block)[1]
    values=re.findall(r'^b([01]{24}) '+re.escape(symbol)+r'$',vcd,re.M)
    return int(values[-1],2)

def allowed(word):
    if type(word) != int or not 0 <= word < 2**32:
        return False
    op, dest, fn, a, b, hi = (word >> shift & mask for shift,mask in
                              [(0,127),(7,31),(12,7),(15,31),(20,31),(25,127)])
    sources = (0,1,4,5,6,7,8,9)
    if dest not in range(4,10) or a not in sources:
        return False
    if op == 51:
        return b in sources and (hi == 0 or hi == 32 and fn in (0,5))
    return op == 19 and b != 20 and (fn not in (1,5) or hi == 0 or fn == 5 and hi == 32)

def run(program, keep=None):
    mode, offsets, inputs, words = (program[k] for k in ('mode','offsets','inputs','words'))
    if (type(mode) != int or mode not in range(3) or not re.fullmatch('[0-3]{4}',offsets)
            or len(inputs) != 4 or any(type(v)!=int or not 0<=v<=65535 for v in inputs)
            or not 1 <= len(words) <= 12 or not all(map(allowed,words))):
        raise ValueError('Unsupported BIO program')
    commands = []
    def send(cmd, **kwargs):
        commands.append(dict(cmd=cmd, **kwargs))
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        for i, slot in enumerate(offsets):
            image = list(struct.unpack('<40I',TEMPLATE))
            for j in range(4):
                image[2+2*j] |= (inputs[i] >> (12-4*j) & 15) << 20
            image[14:14+len(words)] = words
            image[31] = 19
            image[31+int(slot)] = 0x20013 | ((17,28,29)[mode]<<7)
            path = root / f'core{i}.bin'
            path.write_bytes(struct.pack('<40I',*image))
            send('load',core=i,bin=str(path))
            send('clock',core=i,style='fixed',div_int=1)
        send('poke',name='sfr_elevel',value=0x10540000)
        send('poke',name='sfr_etype',value=0xf00000)
        if mode==2:
            send('poke',name='sfr_event_set',value=0xffffff)
        send('start',cores=list(range(4)))
        send('run',cycles=2400)
        send('peek',name='sfr_flevel')
        send('fifo_write',bank=2,value=1)
        send('run',cycles=700)
        send('peek',name='sfr_flevel')
        send('peek',name='sfr_event_status')
        for bank in (1,0):
            send('fifo_drain',bank=bank)
        config=root/'program.json'
        trace=root/'program.fst'
        config.write_text(json.dumps(dict(commands=commands,trace=dict(file=str(trace)))))
        log=subprocess.check_output([str(SIM/'build/bio_sim'),str(config)],
                                    stderr=subprocess.STDOUT,text=True,timeout=12)
        reads=[int(x,16) for x in re.findall(r'\[peek\] sfr @0x\w+ = 0x(\w+)',log)]
        drain=[int(x,16) for x in re.findall(r'\[fifo_drain\] +\[\d+\] = 0x(\w+)',log)]
        if len(reads)!=3 or reads[0]!=1024 or len(drain)<4:
            raise ValueError(log[-800:])
        if keep:
            keep.mkdir(parents=True,exist_ok=False)
            shutil.copy(trace,keep)
            (keep/'run.log').write_text(log)
            for command in commands:
                if 'bin' in command:
                    binary=Path(command['bin'])
                    shutil.copy(binary,keep)
                    command['bin']=binary.name
            (keep/'rerun.json').write_text(json.dumps(dict(
                commands=commands,trace=dict(file='rerun.fst')),indent=2))
        return dict(kernel=HASH,level=reads[1],events=latch(trace),status=reads[2]&0xffffff,
                    fifo=drain[:-4],acks=drain[-4:],rev=REV)

if __name__=='__main__':
    if subprocess.check_output(['git','-C',str(SIM),'rev-parse','HEAD'],text=True).strip()!=REV:
        raise ValueError('Use pinned BIO-sim')
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--keep',type=Path,help='Save the four images, waveform, log and replay config in a new directory')
    print(json.dumps(run(json.load(sys.stdin),parser.parse_args().keep)))
