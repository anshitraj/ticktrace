"""Collect all reader PASS and writer references with waveform evidence."""
from rtl import run, tempfile, P, itertools, json, sys
sys.argv.append('--trace')
slots = [''.join(t) for t in itertools.product('0123', repeat=4)
         if set(t)==set('0123'[:int(max(t))+1])]
slots.sort(key=lambda s:(len(set(s)),s))
with tempfile.TemporaryDirectory() as root:
    for word, name in [(None, 'writers-rtl'), ('PASS','pass-rtl')]:
        records=[]
        for s in slots:
            r=run(word,s,P(root))
            records.append(r)
            if len(records)%15==0: print(name,len(records),flush=True)
        P('.local/'+name+'.json').write_text(json.dumps(records,indent=2)+'\n')
