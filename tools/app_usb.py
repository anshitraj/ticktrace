"""Line transport for the bench runner. Never opens a bootloader port."""
import re, secrets, sys
import serial
from serial.tools.list_ports import comports
device=sys.argv[1]
if not any(p.device==device and (p.vid,p.pid)==(0x1209,1) for p in comports()):
    raise SystemExit('Choose the lab application port')
with serial.Serial(device,115200,timeout=5,write_timeout=3) as port:
    def exchange(line):
        port.write((line+'\n').encode('ascii'))
        response=port.read_until(b'\n',256)
        if not response.endswith(b'\n'):
            raise RuntimeError('Incomplete frame')
        return response[:-1].decode('ascii')
    hello='H'+secrets.token_hex(4)
    if exchange(hello)!='1'+hello+'67c24885135e9b07b44b892eab499a634449f09bc878368f3462fa47b681560000':
        raise RuntimeError('Unexpected application handshake')
    for line in sys.stdin:
        q=line.strip()
        if not re.fullmatch(r'H[a-f0-9]{8}|P[a-f0-9]{37,125}|M[a-f0-9]{276,2472}',q):
            raise ValueError('Unexpected command')
        print(exchange(q),flush=True)
