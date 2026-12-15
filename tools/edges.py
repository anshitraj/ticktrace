"""Read only the named BIO nets, sampling settled values just before rising aclk."""
import json, sys
from pathlib import Path

def extract(lines, writing=False):
    readers = [f'mach_regfifo_rd[{i}]' for i in range(4)]
    wanted = {*readers, 'aclk','regfifo_re[0]','regfifo_level[0]','regfifo_rdata[0]','en_sync'}
    if writing:
        readers = [f'mach_regfifo_wr[{i}]' for i in range(4)]
        wanted = {*readers, 'aclk','regfifo_we[1]','regfifo_level[1]','regfifo_wdata[1]','en_sync','stall'}
    codes, state, edges = {}, {}, []
    edge=0
    for line in lines:
        if line.startswith('$var'):
            _, _, _, code, name, *_ = line.split()
            if name in wanted:
                codes[code]=name
        elif line.startswith('#'):
            time=int(line[1:])
            prior=state.copy()
        elif line.startswith(('b','0','1')):
            if line[0]=='b':
                value,code=line[1:].split()
            else:
                value,code=line[0],line[1:].strip()
            if code not in codes: continue
            name=codes[code]
            state[name]=int(value,2)
            if name!='aclk' or value!='1': continue
            edge+=1
            active=[i for i,r in enumerate(readers) if prior.get(r,0)&(2 if writing else 1) and prior['en_sync']&(1<<i)]
            if writing:
                if active or prior.get('regfifo_we[1]'):
                    edges.append(dict(edge=edge,cores=active,writeEnable=prior['regfifo_we[1]'],
                        level=prior['regfifo_level[1]'],data=prior['regfifo_wdata[1]'],stall=prior['stall']))
                continue
            if active or prior.get('regfifo_re[0]'):
                edges.append(dict(edge=edge,vcdTime=time,cores=active,readEnable=prior['regfifo_re[0]'],
                    level=prior['regfifo_level[0]'],head=prior['regfifo_rdata[0]']))
    if set(codes.values())!=wanted or not edges: raise ValueError('Incomplete waveform')
    return edges

if __name__=='__main__':
    records=json.loads(Path('.local/sweep.json').read_text())
    if len(records)!=1: raise ValueError('Run exactly one --trace experiment')
    with open('.local/read.vcd') as lines:
        print(json.dumps(dict(id=records[0]['id'],edges=extract(lines)),indent=2))
