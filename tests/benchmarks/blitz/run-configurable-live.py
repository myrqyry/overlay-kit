"""Exercise the packaged configurable source, not the old HTML snapshot pipe."""
import argparse
import json
import os
import pathlib
import queue
import subprocess
import threading
import re
import snapshot_pixels
from snapshot_pixels import W,H,check
from PIL import Image

BASE=pathlib.Path(__file__).resolve().parent
REPO=BASE.parents[2]

def reader(pipe,q,log,filter_prefix=None):
    for line in pipe:
        log.write(line);log.flush()
        if filter_prefix is None or line.startswith(filter_prefix):q.put(line.strip())
    q.put(None)

def receive(q):
    value=q.get(timeout=20)
    assert value is not None,'child exited before acknowledgement'
    return value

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
    p.add_argument('host',type=pathlib.Path)
    p.add_argument('package',type=pathlib.Path)
    p.add_argument('directory',type=pathlib.Path)
    p.add_argument('--software',action='store_true')
    p.add_argument('--artwork',action='store_true')
    p.add_argument('--mixed-artwork',action='store_true')
    p.add_argument('--presentation',action='store_true')
    p.add_argument('--policy',action='store_true')
    p.add_argument('--stress',action='store_true')
    p.add_argument('--rolling',action='store_true')
    p.add_argument('--retain',action='store_true')
    p.add_argument('--retain-fence',action='store_true')
    p.add_argument('--soak',action='store_true')
    args=p.parse_args()
    directory=args.directory.resolve();directory.mkdir(parents=True,exist_ok=True)
    env=os.environ.copy()
    if args.artwork or args.policy or args.mixed_artwork: env['NODE_OPTIONS']='--import='+str(BASE/'artwork-fetch-fixture.mjs')
    if args.mixed_artwork: env['BLITZ_TEST_MIXED_ARTWORK']='1'
    cmd=[str(args.host.resolve()),str(args.package.resolve()),str(directory),'--isolated-live']
    if args.software:
        cmd=['xvfb-run','-a',*cmd];env.update(LIBGL_ALWAYS_SOFTWARE='1',LP_NUM_THREADS='2')
    snapshot_pixels.ROWS.append(['b'])
    with (directory/'server.log').open('w') as slog,(directory/'server-error.log').open('w') as serr,(directory/'obs.log').open('w') as olog:
        server=subprocess.Popen([str(REPO/'node_modules/.bin/tsx'),str(BASE/'relay-event-driver.ts'),str(directory),'--serve',*(['--policy'] if args.policy else ['--mixed-artwork'] if args.mixed_artwork else ['--artwork'] if args.artwork else [])],cwd=REPO,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=serr,text=True)
        host=None
        try:
            sq,oq=queue.Queue(),queue.Queue()
            threading.Thread(target=reader,args=(server.stdout,sq,slog),daemon=True).start()
            port=json.loads(receive(sq))['port']
            def upstream(step):
                server.stdin.write(json.dumps({'step':step})+'\n');server.stdin.flush()
                assert json.loads(receive(sq))=={'step':step}
            upstream('seed')
            host=subprocess.Popen(cmd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
            threading.Thread(target=reader,args=(host.stdout,oq,olog,'LIVE_'),daemon=True).start()
            host.stdin.write(str(port)+'\n');host.stdin.flush()
            assert receive(oq)=='LIVE_READY'
            def command(line):
                host.stdin.write(line+'\n');host.stdin.flush()
                assert receive(oq)=='LIVE_ACK '+line
            count=0
            def capture(stage,rows,settled=1,pending=0):
                nonlocal count
                command(f'{rows} {settled} {pending}')
                print('LIVE',count,pixels(directory/f'live-{count}.rgba',stage),flush=True);count+=1
            if args.policy:
                def policy_capture(mask):
                    nonlocal count
                    command(f'3 1 0 {10+mask}')
                    im=Image.frombytes('RGBA',(W,H),(directory/f'live-{count}.rgba').read_bytes())
                    for i,identity in enumerate(['a','b','c']):
                        y=20+72*i
                        name=snapshot_pixels.COLORS[identity]
                        assert sum(a>200 and all(abs(v-c)<30 for v,c in zip((r,g,b),name)) for r,g,b,a in im.crop((70,y+4,260,y+35)).getdata())>8
                        pink=sum(p==(240,40,180,255) for p in im.crop((65,y,440,y+64)).getdata())
                        assert (pink>100)==bool(mask&(1<<i)),(i,mask,pink)
                    assert im.crop((20,236,460,300)).getchannel('A').getbbox() is None
                    print('POLICY',count,'visible artwork mask',mask,flush=True);count+=1
                command('art-on');policy_capture(7)
                command('policy-flagged');policy_capture(6)
                command('policy-static');policy_capture(2)
                command('policy-off');policy_capture(7)
                upstream('clear');capture(3,0)
            elif args.retain_fence:
                import time
                capture(0,3)
                command('rolling-on');capture(0,3)
                # Warm current frame, then force an ordinary capacity eviction.
                upstream('add');capture(1,4)
                command('hold');upstream('flood')
                capture(1,4,0,1)
                # Original row a is no longer in adapter's four-row replay
                # buffer but IS still in the held visible frame.
                upstream('delete-a');command('expect-invalid-pending')
                capture(3,0,0,1)
                upstream('clear');command('release');capture(3,0)
                upstream('seed');capture(0,3)
                command('hold');upstream('add')
                capture(0,3,0,1)
                time.sleep(.7);capture(3,0,0,1)
                command('release');capture(1,4)
            elif args.soak:
                import time,psutil
                capture(0,3)
                command('rolling-on');capture(0,3)
                root=psutil.Process(host.pid)
                def sample():
                    procs=[root,*root.children(recursive=True)]
                    pids={p.pid for p in procs}
                    pss={}
                    for proc in procs:
                        try:
                            name=pathlib.Path(proc.exe()).name
                            pss[name]=round(pss.get(name,0)+proc.memory_full_info().pss/1048576,2)
                        except (psutil.NoSuchProcess,psutil.AccessDenied):pass
                    gpu={}
                    if not args.software:
                        result=subprocess.run(['nvidia-smi','--query-compute-apps=pid,used_gpu_memory','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=3)
                        if result.returncode==0:
                            for line in result.stdout.splitlines():
                                fields=line.split(',')
                                if len(fields)==2 and fields[0].strip().isdigit() and int(fields[0]) in pids and fields[1].strip().isdigit():
                                    gpu[fields[0].strip()]=int(fields[1])
                    return {'pss_by_process_name_mib':pss,'compute_vram_by_pid_mib':gpu}
                samples=[];start=time.monotonic()
                for block in range(5):
                    errors=[]
                    def stream():
                        try:upstream('soak')
                        except BaseException as e:errors.append(e)
                    t=threading.Thread(target=stream);t.start()
                    while t.is_alive():
                        samples.append(sample())
                        t.join(timeout=3)
                    assert not errors,errors
                    capture(1,4)
                    upstream('clear');capture(3,0)
                    upstream('seed');capture(0,3)
                    print('SOAK',block+1,json.dumps(samples[-1]),flush=True)
                report={'messages':3000,'seconds':round(time.monotonic()-start,2),'samples':samples}
                (directory/'soak.json').write_text(json.dumps(report,indent=2))
                print('SOAK SUMMARY',json.dumps(report),flush=True)
            elif args.rolling:
                import time
                capture(0,3)
                if args.retain:command('rolling-on');capture(0,3)
                error=[]
                def paced():
                    try:upstream('paced')
                    except BaseException as e:error.append(e)
                t=threading.Thread(target=paced);t.start()
                # Let first paced rows arrive; sample independent scene pixels
                # while the server continues sending, not just after settling.
                time.sleep(.3)
                command('sample-rolling');t.join(timeout=25)
                assert not t.is_alive() and not error,error
                capture(1,4)
                upstream('clear');capture(3,0)
                upstream('seed');capture(0,3)
            elif args.stress:
                import time,psutil
                root=psutil.Process(host.pid)
                def memory():
                    total=0
                    for proc in [root,*root.children(recursive=True)]:
                        try:total+=proc.memory_full_info().pss
                        except (psutil.NoSuchProcess,psutil.AccessDenied):pass
                    return round(total/1048576,2)
                samples=[]
                started_at=time.monotonic()
                capture(0,3)
                for i in range(12):
                    command('hold')
                    for _ in range(3):upstream('flood')
                    upstream('clear')
                    capture(3,0,0,1)
                    command('release')
                    capture(3,0)
                    upstream('seed');capture(0,3)
                    samples.append(memory())
                    print('STRESS',i+1,'events',300*(i+1),'PSS MiB',samples[-1],flush=True)
                print('STRESS SUMMARY',json.dumps({'messages':3600,'seconds':round(time.monotonic()-started_at,2),'pss_mib':samples}),flush=True)
            elif args.artwork or args.mixed_artwork:
                def art_capture(stage,rows,art):
                    nonlocal count
                    expected=10+(1<<rows)-1 if args.mixed_artwork and art==1 else art
                    command(f'{rows} 1 0 {expected}')
                    path=directory/f'live-{count}.rgba'
                    if art==1:
                        if args.mixed_artwork:
                            im=Image.frombytes('RGBA',(W,H),path.read_bytes())
                            for i in range(rows):
                                assert sum(p==(240,40,180,255) for p in im.crop((65,20+72*i,440,84+72*i)).getdata())>100
                        print('MIXED' if args.mixed_artwork else 'PNG',count,pixels(path,stage),flush=True)
                    else:
                        im=Image.frombytes('RGBA',(W,H),path.read_bytes())
                        assert (25,205,185,255) not in set(im.getdata())
                        if args.mixed_artwork:assert (240,40,180,255) not in set(im.getdata())
                        print('PNG',count,'text fallback / cleared',flush=True)
                    count+=1
                art_capture(0,3,2) # default off
                command('art-on');art_capture(0,3,1)
                upstream('add');art_capture(1,4,1)
                upstream('delete');art_capture(2,3,1)
                upstream('clear');art_capture(3,0,2)
                upstream('seed');art_capture(0,3,1)
                command('art-off');art_capture(0,3,2)
            elif args.presentation:
                def style_capture(identities):
                    nonlocal count
                    rows=len(identities)
                    command(f'{rows} 1 0 3')
                    im=Image.frombytes('RGBA',(W,H),(directory/f'live-{count}.rgba').read_bytes())
                    if not rows: assert im.getchannel('A').getbbox() is None
                    for i in range(4):
                        y=20+68*i
                        if i>=rows: assert im.crop((19,y,622,min(y+64,H))).getchannel('A').getbbox() is None
                        else:
                            r,g,b,a=im.getpixel((600,y+32))
                            assert all(abs(x-v)<=2 for x,v in zip((r,g,b,a),(10,20,30,64)))
                            name=snapshot_pixels.COLORS[identities[i]]
                            assert sum(a>200 and all(abs(v-c)<30 for v,c in zip((r,g,b),name)) for r,g,b,a in im.crop((70,y+4,280,y+35)).getdata())>8
                            assert im.getpixel((600,y+66))[3]==0
                    assert im.getpixel((5,52))[3]==0 and im.getpixel((638,52))[3]==0
                    print('STYLE',count,identities,flush=True);count+=1
                capture(0,3)
                command('style');style_capture(['b','c'])
                upstream('delete');style_capture(['c'])
                upstream('add');style_capture(['c','d'])
                upstream('clear');style_capture([])
                upstream('seed');style_capture(['b','c'])
                command('classic');capture(0,3)
            else:
                capture(0,3)
                command('status-connected')
                command('hold');upstream('add')
                for _ in range(3):capture(0,3,0,1)
                command('release');capture(1,4)
                command('hold');upstream('delete')
                capture(3,0,0,1) # immediate blank while deletion output is withheld
                command('release');capture(2,3)
                upstream('stop');capture(3,0,0);command('status-reconnecting')
                upstream('restart');capture(4,2);command('status-connected')
                command('kick');capture(6,1)
                command('disable');capture(3,0,0);command('status-disabled')
                command('enable');capture(4,2)
                command('reset');capture(4,2)
                upstream('clear');capture(3,0)
            host.stdin.close();assert host.wait(timeout=15)==0
            server.stdin.close();assert server.wait(timeout=10)==0
            log=(directory/'obs.log').read_text()
            started=re.findall(r'\[blitz-isolated\] started \w+ pid=(\d+)',log)
            reaped=re.findall(r'\[blitz-isolated\] reaped pid=(\d+)',log)
            assert sorted(started)==sorted(reaped),(started,reaped)
            assert 'unload created=1 destroyed=1' in log
            assert 'backend='+('cpu' if args.software else 'gpu') in log
            if args.soak:
                print(f'PASS: {count} soak scene captures, 3000 paced messages, all children reaped',flush=True)
                return
            if args.rolling:
                print(next(l for l in log.splitlines() if l.startswith('ROLLING ')),flush=True)
                print('PASS: rolling 1500 messages, final state, moderation, restore and child retirement',flush=True)
                return
            if args.retain_fence:
                print(f'PASS: {count} rolling-fence captures; evicted-row deletion invalidated held frame and age limit blanked pending append',flush=True)
                return
            if args.policy or args.stress:
                print(f'PASS: {count} configured source captures ({"policy" if args.policy else "stress"}); all children reaped',flush=True)
                return
            if args.mixed_artwork:
                assert log.count('[artwork-fixture] served bounded packed PNG')==1
                assert log.count('[artwork-fixture] served bounded WebP')==1
                print(f'PASS: {count} mixed PNG/WebP source captures, small CDN variants and moderation',flush=True)
                return
            if args.artwork:
                assert log.count('[artwork-fixture] served bounded PNG')==2
                print(f'PASS: {count} configured PNG source captures, two deduplicated downloads, opt-in/off and moderation',flush=True)
                return
            if args.presentation:
                print(f'PASS: {count} native presentation scene captures; responsive width, gap, alpha, capacity and moderation',flush=True)
                return
            print(f'PASS: {count} configured live scene captures; append retention, moderation blank, reconnect, scope switch, disabled source, {len(started)} child reaps',flush=True)
        finally:
            for child in (host,server):
                if child and child.poll() is None:
                    child.terminate()
                    try:child.wait(timeout=3)
                    except subprocess.TimeoutExpired:child.kill();child.wait()
if __name__=='__main__':main()
