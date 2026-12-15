"""Capture or independently check a complete writer timing sweep. Never flashes a device."""
import argparse
from datetime import datetime, timezone
import hashlib
import itertools
import json
from pathlib import Path
import re
import secrets

TEMPLATE = 'f320389849530365cb8a341bd13b902e6194a6ee0b7c179f477616d25d8b6e4b'
HELLO = '67c24885135e9b07b44b892eab499a634449f09bc878368f3462fa47b6815600'


def require(test, message):
    if not test:
        raise ValueError(message)


def plan(seed):
    keys = [''.join(row) for row in itertools.product('01234',*['0123f']*4)
            if row[1:] != ('f',)*4]
    for i in range(len(keys)-1,0,-1):
        seed = (seed*1664525+1013904223) & 0xffffffff
        j = seed*(i+1) >> 32
        keys[i], keys[j] = keys[j], keys[i]
    return keys


def decode(line, key, nonce):
    prefix = '1D'+nonce+key+TEMPLATE+'00'
    require(line.startswith(prefix) and re.fullmatch('[0-9a-f]+',line[len(prefix):]),
            f'Bad response for {key}: {line[:100]}')
    data = line[len(prefix):]
    before, after = int(data[:4],16), int(data[4:8],16)
    n, m = (after>>4)&15, after&15
    depth = int(key[0])
    require(before==0x400+16*depth and after>>8==5 and n<=8 and len(data)==8*(1+n+m), key)
    drain = [int(data[i:i+8],16) for i in range(8,len(data),8)]
    writers = [i for i,s in enumerate(key[1:]) if s!='f']
    require(sorted(drain[n:])==writers and drain[:depth]==list(range(128,128+depth)), key)
    return [[before,after],drain]


def capture(port, path):
    import serial
    from serial.tools.list_ports import comports
    require(not path.exists(), 'Choose a new output path to preserve the earlier recording')
    path.parent.mkdir(parents=True,exist_ok=True)
    require(any(p.device==port and (p.vid,p.pid)==(0x1209,1) for p in comports()),'Select the application port')
    with serial.Serial(port,115200,timeout=4,write_timeout=2) as usb:
        def exchange(request):
            usb.write((request+'\n').encode('ascii'))
            reply = usb.read_until(b'\n',256)
            require(reply.endswith(b'\n'),'Missing CDC frame. Check the probe firmware.')
            return reply[:-1].decode('ascii')
        session = secrets.token_hex(4)
        require(exchange('H'+session)=='1H'+session+HELLO+'00','Wrong application')
        opening = exchange('B'+session+'0c30')
        require(re.fullmatch('2B'+session+'0c3000[0-9a-f]{32}',opening),'Hardware report unavailable')
        frames = []
        keys = plan(int(opening[16:24],16))
        for i,key in enumerate(keys):
            nonce = f'{(int(session,16)+i+1)&0xffffffff:08x}'
            raw = exchange('D'+nonce+key)
            decode(raw,key,nonce)
            frames.append(raw)
            if (i+1)%520==0:
                print(i+1, 'USB responses', flush=True)
        closing = exchange('E'+session)
    doc = dict(format='dabao-probe-1',timestamp=datetime.now(timezone.utc).isoformat(),
               opening=opening,frames=frames,closing=closing)
    verify(doc)
    with path.open('x',encoding='utf-8') as output:
        output.write(json.dumps(doc,indent=1)+'\n')


def verify(doc, rtl=None):
    start, rows = doc['opening'], doc['frames']
    require(doc['format']=='dabao-probe-1' and re.fullmatch('2B[0-9a-f]{8}0c3000[0-9a-f]{32}',start)
            and len(rows)==3120 and len(set(re.findall('.{8}',start[16:])))>1,'Invalid opening or count')
    session = start[2:10]
    digest = hashlib.sha256(('\n'.join([start,*rows])+'\n').encode('ascii')).hexdigest()
    require(doc['closing']=='2E'+session+'000c30'+digest,'Invalid SHA-256 or closing')
    if rtl:
        require(rtl['template']==TEMPLATE and rtl['rev']=='7e9c9615e1c900c7ddae1c4645a87078b217abc3'
                and len(rtl['rows'])==3120, 'Wrong reference set')
    missing, different = [], []
    for i,key in enumerate(plan(int(start[16:24],16))):
        nonce = f'{(int(session,16)+i+1)&0xffffffff:08x}'
        levels, drain = decode(rows[i],key,nonce)
        depth = int(key[0])
        target = sorted([i for i,s in enumerate(key[1:]) if s!='f'],key=lambda i:key[1+i])
        n = levels[1]>>4 & 15
        if drain[depth:n]!=target:
            missing.append(key)
        if rtl:
            a,b,edges = rtl['rows'][key]
            if [a,b]!=[levels,drain]:
                different.append(key)
            require([e[4] for e in edges if e[3]]==b[depth:(a[1]>>4)&15],key+' waveform')
    print('SHA-256 verified',digest)
    print(len(rows),'distinct cases,',len(missing),'differ from ordered delivery')
    if rtl:
        print(len(different),'board vs RTL differences',different[:10])
        require(not different,'Inspect board/RTL disagreement')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--capture',metavar='PORT')
    parser.add_argument('--file',type=Path)
    parser.add_argument('--rtl',type=Path,default=Path('public/probe-rtl.json'))
    args = parser.parse_args()
    if args.capture:
        capture(args.capture, args.file or Path('.local/probe-board.json'))
    else:
        verify(json.loads((args.file or Path('public/probe-board.json')).read_text()),
               json.loads(args.rtl.read_text()))
