"""Second decoder for the bundled stress captures. No JS or serial dependencies."""
import hashlib
import itertools
import json
import re
from collections import Counter
from pathlib import Path

def load(name):
    return json.loads(Path(name).read_text(encoding="utf-8"))

def require(condition, subject):
    if not condition:
        raise ValueError(f"Evidence mismatch: {subject}")

def decoded(line, slots, test):
    writing = test == 'write'
    base = 14 if writing else 46
    require(line.startswith('1W' if writing else '1R') and line[10:14]==slots, "command")
    require(re.fullmatch('[0-9a-f]+',line[2:]) and line[base+64:base+66]=='00', "status")
    if not writing:
        jobs = [(i+1)<<21 | ord(c) for i,c in enumerate(test)]
        require(line[14:46]==''.join(f'{n:08x}' for n in jobs), "input")
    size = 1 + len(set(slots)) + int(not writing)
    body = line[base+66:]
    levels = [int(body[i:i+4],16) for i in range(0,4*size,4)]
    body = body[4*size:]
    require(len(body)%8==0, "word length")
    words = [int(body[i:i+8],16) for i in range(0,len(body),8)]
    return line[2:10], line[base:base+64], levels,words

def verify_transcript(report):
    """Recompute the SCE digest and independently replay the board-seeded plan."""
    records = report["records"]
    opening, closing = (report["proof"][key] for key in ("opening", "closing"))
    require(report["format"] == "sametick-lab-2" and
            re.fullmatch(r"2B[0-9a-f]{12}00[0-9a-f]{32}", opening), "TRNG opening")
    require(len(records) == int(opening[10:14], 16) == report["total"], "trial count")
    require(len(set(re.findall(r".{8}", opening[16:]))) > 1, "constant random sample")
    state = int(opening[16:24], 16)
    require(state == report["seed"], "TRNG seed")
    digest = hashlib.sha256((opening + "\n").encode("ascii"))
    for x in records:
        digest.update((x["raw"] + "\n").encode("ascii"))
    require(closing == "2E" + opening[2:10] + "00" + f"{len(records):04x}" +
            digest.hexdigest(), "SCE checksum")
    slots = sorted(("".join(row) for row in itertools.product("0123", repeat=4)
                    if set(row) == set("0123"[:1 + int(max(row))])),
                   key=lambda s: (len(set(s)), s))
    for start in range(0, len(records), 225):
        deck = list(itertools.product(("BOAT", "PASS", "write"), slots))
        for i in range(224, 0, -1):
            state = (1664525 * state + 1013904223) & 0xffffffff
            j = (state * (i + 1)) >> 32
            deck[i], deck[j] = deck[j], deck[i]
        for expected, row in zip(deck, records[start:start + 225]):
            require(expected == (row.get("word", "write"), row["slots"]), "order")
    print("SHA-256", digest.hexdigest(), "and shuffle verified")


def main():
    refs = {}
    for test, file in [('BOAT','rtl'),('PASS','pass-rtl'),('write','writers-rtl')]:
        for ref in load('public/'+file+'.json'):
            s = ref['slots']
            refs[test,s] = ref
            rows = [[c for c in range(4) if int(s[c])==g] for g in range(len(set(s)))]
            edges = [e for e in ref['edges'] if e['cores']]
            require(rows==[e['cores'] for e in edges], (test,s,'grouping'))
            if test=='write':
                for i,e in enumerate(edges):
                    require(e['level']==i and e['data']==min(e['cores']) and e['writeEnable']==1, (s,'arbitration'))
                    require(all((e['stall']>>c)&1==0 for c in e['cores']), (s,'stall'))
            else:
                require(all(e['head']==ref['jobs'][i] and e['level']==4-i and e['readEnable']==1
                            for i,e in enumerate(ref['edges'])), (s,'reader edge'))
            # Compare simulator text with the fields used by the USB check.
            raw = ref['raw']
            fifo = [int(n,16) for n in re.findall(r'\[fifo_drain\]\s+\[\d+\] = 0x(\w+)',raw)]
            levels = [int(n,16) for n in re.findall(r'\[peek\] sfr @0x00c = 0x(\w+)',raw)]
            require(levels[int(test=='write'):]==ref['levels'], (s,'simulated levels'))
            require(fifo==(ref['queue']+ref['acks'] if test=='write' else ref['reports']+ref['tail']), (s,'simulated FIFO'))
            path = Path('.local/write.bin' if test=='write' else '.local/read.bin')
            if path.exists():
                template = path.read_bytes()
                require(hashlib.sha256(template).hexdigest()==ref['firmware'], (s,'assembled code'))
                images = b''.join(template[:3]+bytes([16<<int(c)])+template[4:] for c in s)
                require(hashlib.sha256(images).hexdigest()==ref['imageHash'],(s,'patched images'))
    legal = {''.join(t) for t in itertools.product('0123',repeat=4)
             if set(t)==set('0123'[:int(max(t))+1])}
    require(set(refs)==set(itertools.product(['BOAT','PASS','write'],legal)), 'reference coverage')
    seen = set()
    for file in ['public/stress.json', 'docs/chrome-stress.json',
                 'public/hardware.json', 'docs/chrome-hardware.json']:
        report = load(file)
        if 'hardware' in file:
            verify_transcript(report)
        records = report['records']
        counts = Counter()
        for x in records:
            test,s = x.get('word','write'), x['slots']
            counts[test,s]+=1
            ref = refs[test,s]
            ident,digest,levels,words = decoded(x['raw'],s,test)
            require(ident==x['id'] and ident not in seen and x['source']=='board',ident)
            seen.add(ident)
            require(digest==ref['firmware']==x['firmware'] and levels==ref['levels']==x['levels'],ident)
            if test=='write':
                require(words==ref['queue']+ref['acks']==x['queue']+x['acks'],ident)
                require(sorted(x['acks'])==[0,1,2,3] and x['queue']==[s.index(g) for g in sorted(set(s))],ident)
            else:
                require(words==x['reports']+x['tail'] and sorted(words[:4])==sorted(ref['reports']) and words[4:]==ref['tail'],ident)
        require(counts==Counter({case:5 for case in refs}), file)
        print(file,len(records),'verified responses')
    print(len(seen),'distinct IDs across four captures')

if __name__=='__main__':
    main()
