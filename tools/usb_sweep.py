"""Collect CDC observations only. No predictions or RTL data are used here."""
import itertools, secrets, sys, json
from pathlib import Path
from datetime import datetime, timezone
import serial
from serial.tools.list_ports import comports

template = '67c24885135e9b07b44b892eab499a634449f09bc878368f3462fa47b6815600'
device, word, dest = sys.argv[1:4]
assert len(word) == 4 and word.isprintable()
assert any(p.device == device and (p.vid,p.pid) == (0x1209,1) for p in comports())
schedules = [''.join(t) for t in itertools.product('0123',repeat=4)
             if set(t)==set('0123'[:int(max(t))+1])]
# Begin with the signature run followed by the numerical correction.
schedules.sort(key=lambda s: (s!='0102',s!='0123',len(set(s)),s))
jobs = [(i+1)<<21 | ord(c) for i,c in enumerate(word)]
observations = []
with Path(dest).open('x',encoding='utf8') as out, serial.Serial(device,115200,timeout=4,write_timeout=2) as port:
    def exchange(request):
        port.write((request+'\n').encode('ascii'))
        response = port.read_until(b'\n',256)
        if not response.endswith(b'\n'):
            raise ValueError(f'Partial frame {response!r}')
        return response[:-1].decode('ascii')

    hello='H'+secrets.token_hex(4)
    if exchange(hello)!='1'+hello+template+'00':
        raise ValueError('Firmware handshake failed')
    for slots in schedules:
        ident = secrets.token_hex(4)
        request = 'R'+ident+slots+''.join(f'{job:08x}' for job in jobs)
        raw = exchange(request)
        stamp = datetime.now(timezone.utc).isoformat()
        prefix = '1'+request+template+'00'
        if not raw.startswith(prefix):
            raise ValueError(f'Invalid or unsuccessful response {raw!r}')
        body = raw[len(prefix):]
        size = (len(set(slots))+2)*4
        levels = [int(body[i:i+4],16) for i in range(0,size,4)]
        vals = [int(body[i:i+8],16) for i in range(size,len(body),8)]
        after = levels[-1]&15
        n = (levels[-1]>>4)&15
        record = dict(v=1,id=ident,word=word,slots=slots,jobs=jobs,source='board',firmware=template,
                      timestamp=stamp,origin='USB',connection='CDC handshake v1',before=levels[1]&15,
                      after=after,levels=levels,reports=vals[:n],tail=vals[n:],raw=raw,
                      status='complete' if n==4 and len(body)==size+8*(after+n) else 'incomplete')
        observations.append(record)
        out.seek(0)
        json.dump(observations,out,indent=2)
        out.flush()
        if record['status']!='complete':
            raise ValueError(f'Incomplete observation for {slots}')
        if len(observations)<=2:
            print(slots, ''.join(chr(v&0x1fffff) for v in sorted(record['reports'])), 'left',after)
print(len(observations),'observations in',dest)
