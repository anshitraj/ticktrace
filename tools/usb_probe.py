"""Opt-in bench test. Only use with Dabao Processor Lab already running and Web Serial closed."""
import secrets,sys
import serial
from serial.tools.list_ports import comports

device, digest, request = sys.argv[1:]
if not any(p.device==device and (p.vid,p.pid)==(0x1209,1) for p in comports()):
    raise SystemExit('Selected port is absent or has an incompatible VID/PID')
with serial.Serial(device,115200,timeout=4,write_timeout=2) as port:
    def send(line):
        port.write((line+'\n').encode('ascii'))
        response=port.read_until(b'\n',256)
        if not response.endswith(b'\n'):
            raise RuntimeError(f'Incomplete frame {response!r}')
        return response[:-1].decode('ascii')
    hello='H'+secrets.token_hex(4)
    if send(hello)!='1'+hello+digest+'00':
        raise RuntimeError('Handshake rejected')
    print(send(request))
