"""Run the real normalized fixture adapter and native OBS source concurrently.
Only synthetic chat events, no provider traffic or normal OBS profile.
"""
import argparse
import json
import os
import pathlib
import queue
import subprocess
import threading
import time
from PIL import Image
from snapshot_pixels import W,H,check

EXPECTED_IDS=[
 ['twitch:room:same','kick:room:same','twitch:room:c'],
 ['twitch:room:same','kick:room:same','twitch:room:c','twitch:room:d'],
 ['twitch:room:same','twitch:room:c','twitch:room:d'],
 [],
 ['kick:room:same','twitch:room:c'],
 ['twitch:room:c'],
]
SCHEDULE=(0,1,2,3,'stale','duplicate',0,4,5,3)
BASE=pathlib.Path(__file__).resolve().parent
REPO=BASE.parents[2]

def reader(pipe,out,log=None):
    try:
        for line in pipe:
            if log:
                log.write(line);log.flush()
            if not log or line.startswith('EVENT_ACK '):
                out.put(line)
    finally:
        out.put(None)

def receive(q,seconds=20):
    result=q.get(timeout=seconds)
    if result is None:raise RuntimeError('child exited before acknowledgement')
    return result

def pixels(path,stage):
    data=bytearray(path.read_bytes())
    assert len(data)==W*H*4
    for i in range(0,len(data),4):
        a=data[i+3]
        assert all(c<=a for c in data[i:i+3])
        if a:
            for c in range(i,i+3):data[c]=min(255,(data[c]*255+a//2)//a)
    return check(Image.frombytes('RGBA',(W,H),bytes(data)),stage)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('exe',type=pathlib.Path)
    p.add_argument('directory',type=pathlib.Path)
    p.add_argument('--software',action='store_true')
    p.add_argument('--isolated-package',type=pathlib.Path)
    args=p.parse_args()
    directory=args.directory.resolve()
    directory.mkdir(parents=True,exist_ok=True)
    command=[str(args.exe.resolve()),str(directory),'--source-events']
    if args.isolated_package:
        command=[str(args.exe.resolve()),str(args.isolated_package.resolve()),str(directory),'--isolated-events']
    env=os.environ.copy()
    if args.software:
        command=['xvfb-run','-a',*command]
        env.update(LIBGL_ALWAYS_SOFTWARE='1',LP_NUM_THREADS='2')
    with (directory/'obs.log').open('w') as obslog,(directory/'adapter.log').open('w') as adapterlog:
        driver=[str(REPO/'node_modules/.bin/tsx'),str(BASE/('relay-event-driver.ts' if args.isolated_package else 'event-driver.ts'))]
        if args.isolated_package: driver.append(str(directory))
        adapter=subprocess.Popen(driver,cwd=REPO,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=adapterlog,text=True)
        obs=None
        try:
            obs=subprocess.Popen(command,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            aq,oq=queue.Queue(),queue.Queue()
            # Decode child stdout in a reader thread so a blocked read cannot
            # extend the per-step deadline indefinitely.
            import io
            obsout=io.TextIOWrapper(obs.stdout,encoding='utf-8',errors='replace')
            threading.Thread(target=reader,args=(adapter.stdout,aq),daemon=True).start()
            threading.Thread(target=reader,args=(obsout,oq,obslog),daemon=True).start()
            adapter_revision=source_revision=0
            frames={}
            for i,step in enumerate(SCHEDULE):
                if isinstance(step,int):
                    adapter.stdin.write(json.dumps({'stage':step})+'\n');adapter.stdin.flush()
                    frame=json.loads(receive(aq))
                    assert frame['ids']==EXPECTED_IDS[step],frame['ids']
                    assert frame['revision']>adapter_revision
                    adapter_revision=frame['revision'];source_revision+=1
                    frames[step]=frame
                    stage=step
                else:
                    frame=frames[1] if step=='stale' else {**frames[1],'revision':frames[3]['revision']}
                    stage=3
                html=frame['html'].encode()
                assert 0<len(html)<=65536
                obs.stdin.write(f"{frame['revision']} {len(html)}\n".encode()+html+b'\n')
                obs.stdin.flush()
                ack=receive(oq).strip().split()
                assert ack==['EVENT_ACK',str(i),str(adapter_revision),str(source_revision)],ack
                result=pixels(directory/f'events-{i}.rgba',stage)
                print('EVENT',i,step,'adapter_revision',adapter_revision,'source_revision',source_revision,result,flush=True)
            obs.stdin.close()
            assert obs.wait(timeout=20)==0
            adapter.stdin.close()
            assert adapter.wait(timeout=5)==0
            print('PASS: ten native scene captures, eight accepted adapter revisions, stale and duplicate transport snapshots fenced',flush=True)
        finally:
            for child in (obs,adapter):
                if child and child.poll() is None:
                    child.terminate()
                    try:child.wait(timeout=3)
                    except subprocess.TimeoutExpired:child.kill();child.wait()
if __name__=='__main__':main()
