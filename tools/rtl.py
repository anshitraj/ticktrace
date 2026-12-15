"""Drive a clean upstream BIO-sim process per requested grouping."""
import shutil, tempfile
import subprocess as sp, json, re, hashlib, pathlib, sys, itertools, uuid, datetime
P = pathlib.Path
sim = P('.local/bio-sim')
binary = P('.local/read.bin')
commit = sp.check_output(['git','-C',str(sim),'rev-parse','HEAD'],text=True).strip()
version = sp.check_output(['verilator','--version'],text=True).strip()
sha = hashlib.sha256(binary.read_bytes()).hexdigest()

def run(word, slots, root=P('.local')):
    writing = word is None
    template = P('.local/write.bin') if writing else binary
    converter = shutil.which('fst2vcd') or ('.local/gtk/usr/bin/fst2vcd' if P('.local/gtk/usr/bin/fst2vcd').exists() else None)
    trace = '--trace' in sys.argv or ('--stdin' in sys.argv and converter)
    fst = str(root/'read.fst')
    jobs = [(i+1)<<21 | ord(c) for i,c in enumerate(word or "")]
    commands = []
    def cmd(op, **args):
        commands.append(dict(cmd=op, **args))
    def settle():
        cmd('run', cycles=1200)
        cmd('peek', name='sfr_event_status')
        cmd('peek', name='sfr_flevel')
    masks = []
    for i in range(4):
        code = bytearray(template.read_bytes())
        code[3] = 16 << int(slots[i])
        masks.append(code)
        dest = root/f'core{i}.bin'
        dest.write_bytes(code)
        cmd('load',core=i,bin=str(dest))
        cmd('clock',core=i,style='fixed',div_int=1)
    cmd('poke',name='sfr_elevel',value=0x10540000)
    cmd('poke',name='sfr_etype',value=0xf00000)
    cmd('start',cores=list(range(4)))
    settle()
    if not writing: cmd('fifo_write',bank=0,data=jobs)
    cmd('peek',name='sfr_flevel')
    for step in sorted(set(slots)):
        cmd('fifo_write',bank=2+int(step)//2,value=1)
        settle()
    for bank in [1,0]:
        cmd('fifo_drain',bank=bank)
    config = dict(commands=commands)
    if trace:
        config['trace'] = dict(file=fst)
    path = root/'read.json'
    path.write_text(json.dumps(config))
    log = sp.check_output([str(sim/'build/bio_sim'),str(path)],text=True,timeout=10,stderr=sp.STDOUT)
    (root/'last.log').write_text(log)

    levels = [int(h,16) for h in re.findall(r'\[peek\] sfr @0x00c = 0x(\w+)',log)]
    values = [int(h,16) for h in re.findall(r'\[fifo_drain\] +\[\d+\] = 0x(\w+)',log)]
    n = (levels[-1]>>4)&15
    record = dict(v=1,id=str(uuid.uuid4()),word=word,slots=slots,source='rtl',
        timestamp=datetime.datetime.now(datetime.UTC).isoformat(),firmware=sha,
        imageHash=hashlib.sha256(b''.join(masks)).hexdigest(),commit=commit,version=version,
        jobs=jobs,levels=levels,before=levels[1]&15,after=levels[-1]&15,
        reports=values[:n],tail=values[n:],status='complete' if n==4 else 'incomplete',
        raw='\n'.join(line for line in log.splitlines() if line.startswith(('[peek]', '[fifo_drain]', '[done]', '[selftest]', '[poke] WARN'))))

    if writing:
        record = dict(v=1,kind='write',id=record['id'],timestamp=record['timestamp'],source='rtl',slots=slots,
            firmware=hashlib.sha256(template.read_bytes()).hexdigest(),imageHash=record['imageHash'],
            commit=commit,version=version,levels=levels[1:],queue=values[:n],acks=values[n:],raw=record['raw'])
    if trace:
        from edges import extract
        from io import StringIO
        vcd=sp.check_output([converter or 'fst2vcd',fst],text=True,timeout=20)
        record['edges']=extract(StringIO(vcd), writing)
    return record

if __name__ == '__main__':
    if '--stdin' in sys.argv:
        data=json.load(sys.stdin)
        with tempfile.TemporaryDirectory() as tmp:
            print(json.dumps(run(None if data.get('kind')=='write' else data['word'],data['slots'],P(tmp))))
        sys.exit()
    args = [a for a in sys.argv[1:] if a != '--trace']
    word = args[0] if args else 'BOAT'
    schedules = [''.join(t) for t in itertools.product('0123',repeat=4)
                 if set(t)==set('0123'[:int(max(t))+1])]
    if len(word)!=4: raise ValueError('four code points required')
    if len(args)>1:
        if args[1] not in schedules: raise ValueError('invalid grouping')
        schedules=[args[1]]
    records=[]
    for slots in schedules:
        records.append(run(word, slots))
        P('.local/sweep.json').write_text(json.dumps(records,indent=2))
    print(len(records),'records in .local/sweep.json')


