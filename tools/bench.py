"""Bounded, single-port CDC acquisition. Stream one hardware report per handshake."""
import sys, json, secrets, re
from datetime import datetime, timezone
import serial
from serial.tools.list_ports import comports

device, template, start = sys.argv[1:]
if not re.fullmatch(r'B[0-9a-f]{12}|S[0-9a-f]{20}', start):
    sys.exit("Invalid report request")
if not any(p.device == device and (p.vid,p.pid)==(0x1209,1) for p in comports()):
    sys.exit('No compatible CDC application on selected port')
with serial.Serial(device,115200,timeout=4,write_timeout=2) as port:
    def exchange(request):
        port.write((request+'\n').encode('ascii'))
        response=port.read_until(b'\n',256)
        if not response.endswith(b'\n'):
            raise RuntimeError(f'Incomplete response {response!r}')
        return response[:-1].decode('ascii')
    hello='H'+secrets.token_hex(4)
    if exchange(hello)!='1'+hello+template+'00':
        sys.exit('Dabao Processor Lab handshake failed')
    print(json.dumps([exchange(start), None]),flush=True)
    for request in sys.stdin:
        request=request.strip()
        if not re.fullmatch(r'(R[0-9a-f]{8}[0-3]{4}[0-9a-f]{32}|W[0-9a-f]{8}[0-3]{4}|D[0-9a-f]{8}[0-4](?!ffff)[0-3f]{4})',request):
            sys.exit('Unknown test request')
        raw=exchange(request)
        print(json.dumps([raw, datetime.now(timezone.utc).isoformat()]),flush=True)
        if not raw.startswith('1'+request) or raw[65+len(request):67+len(request)]!='00':
            break
    print(json.dumps([exchange("E"+start[1:9]), None]),flush=True)
