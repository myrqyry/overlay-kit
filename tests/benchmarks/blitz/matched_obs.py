"""Matched snapshot/idle comparison in separate disposable OBS GUI profiles.
No streaming/recording; authenticated, ephemeral local websocket control only.
Requires psutil, websocket-client, Pillow, Xvfb and a matching OBS SDK/runtime.
"""
import shutil
import argparse, base64, hashlib, io, json, os, pathlib, secrets, signal, socket, subprocess, tempfile, time, uuid
import psutil, websocket
import queue, threading, re
from PIL import Image
from snapshot_pixels import check, W, H


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); return s.getsockname()[1]

class NotReady(Exception): pass

class Client:
    def __init__(self,port,password):
        self.ws=websocket.create_connection(f'ws://127.0.0.1:{port}',timeout=3,http_proxy_host=None)
        hello=json.loads(self.ws.recv()); assert hello['op']==0,hello
        auth=hello['d']['authentication']
        secret=base64.b64encode(hashlib.sha256((password+auth['salt']).encode()).digest()).decode()
        proof=base64.b64encode(hashlib.sha256((secret+auth['challenge']).encode()).digest()).decode()
        self.ws.send(json.dumps({'op':1,'d':{'rpcVersion':1,'authentication':proof,'eventSubscriptions':0}}))
        assert json.loads(self.ws.recv())['op']==2
    def request(self,kind,**data):
        key=uuid.uuid4().hex
        self.ws.send(json.dumps({'op':6,'d':{'requestType':kind,'requestId':key,'requestData':data}}))
        while True:
            packet=json.loads(self.ws.recv())
            if packet['op']==7 and packet['d']['requestId']==key:
                result=packet['d']
                if result['requestStatus']['code']==207:raise NotReady(kind)
                assert result['requestStatus']['result'],result
                return result.get('responseData',{})
    def capture(self,name="Matched"):
        data=self.request('GetSourceScreenshot',sourceName=name,imageFormat='png',imageWidth=W,imageHeight=H)['imageData']
        return Image.open(io.BytesIO(base64.b64decode(data.split(',',1)[1]))).convert('RGBA')

def source_pixels(im,mode):
    if mode not in ('cef','native-gpu-module','native-live-module'):return im
    # CEF source screenshots are premultiplied, native async ones straight.
    raw=bytearray(im.tobytes())
    for i in range(0,len(raw),4):
        a=raw[i+3]
        if a:
            for c in range(3):raw[i+c]=min(255,(raw[i+c]*255+a//2)//a)
    return Image.frombytes('RGBA',im.size,bytes(raw))

def composite_samples(client):
    results={}
    for label,value in [('black',0xff000000),('white',0xffffffff)]:
        client.request('SetInputSettings',inputName='Background',inputSettings={'color':value},overlay=True)
        target=0 if label=='black' else 255
        for _ in range(20):
            im=client.capture('Probe');corner=im.getpixel((0,0))
            if all(abs(x-target)<3 for x in corner[:3]) and corner[3]==255:break
            time.sleep(.08)
        else:raise AssertionError(('background not settled',label,corner))
        panel=im.getpixel((445,52));assert panel[3]==255 and panel[2]>panel[0]+2,(label,panel)
        results[label]={'corner':corner,'panel':panel,'badge':im.getpixel((44,52))}
    return results

def tree(pid):
    children=psutil.Process(pid).children(recursive=True)
    obs=next(p for p in children if p.name()=='obs')
    return [obs,*obs.children(recursive=True)]

def sample(pid):
    out={}
    for p in tree(pid):
        try:
            m=p.memory_full_info();c=p.cpu_times();out[(p.pid,p.create_time())]=(m.pss,c.user+c.system,p.name())
        except (psutil.NoSuchProcess,psutil.AccessDenied): pass
    return out

def idle(pid,seconds=3):
    a=sample(pid);start=time.monotonic();time.sleep(seconds);b=sample(pid);elapsed=time.monotonic()-start
    stable=a.keys()==b.keys()
    cpu=sum(b[k][1]-a[k][1] for k in a.keys()&b.keys())
    return {'seconds':round(elapsed,3),'stable_process_set':stable,'cpu_core_percent':round(100*cpu/elapsed,2),'pss_mib':round(sum(v[0] for v in b.values())/2**20,2),'processes':[v[2] for v in b.values()]}

def source(name,kind,settings):
    return dict(name=name,id=kind,versioned_id=kind,uuid=str(uuid.uuid4()),prev_ver=537001984,settings=settings,enabled=True,volume=1.,balance=.5,mixers=0,muted=True)

class EventDriver:
    def __init__(self):
        base=pathlib.Path(__file__).resolve().parent;repo=base.parents[2]
        self.process=subprocess.Popen([str(repo/'node_modules/.bin/tsx'),str(base/'event-driver.ts')],cwd=repo,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        self.revision=0
    def snapshot(self,stage):
        self.process.stdin.write(json.dumps({'stage':stage})+'\n');self.process.stdin.flush()
        frame=json.loads(self.process.stdout.readline());assert frame['revision']>self.revision,frame['revision'];self.revision=frame['revision']
        expected=[['twitch:room:same','kick:room:same','twitch:room:c'],['twitch:room:same','kick:room:same','twitch:room:c','twitch:room:d'],['twitch:room:same','twitch:room:c','twitch:room:d'],[],['kick:room:same','twitch:room:c'],['twitch:room:c']]
        assert frame['ids']==expected[stage],frame['ids'];return frame['html']
    def close(self):
        self.process.stdin.close()
        try:self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:self.process.kill();self.process.wait()
        self.process.stdout.close()

class RelayDriver:
    def __init__(self,work):
        base=pathlib.Path(__file__).resolve().parent;repo=base.parents[2]
        root=pathlib.Path(tempfile.mkdtemp(prefix='relay-server-',dir=work))
        self.log=(root/'server-error.log').open('w')
        self.process=subprocess.Popen([str(repo/'node_modules/.bin/tsx'),str(base/'relay-event-driver.ts'),str(root),'--serve'],cwd=repo,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.log,text=True)
        self.q=queue.Queue()
        def reader():
            for line in self.process.stdout:self.q.put(line)
            self.q.put(None)
        threading.Thread(target=reader,daemon=True).start()
        try:self.port=self.receive()['port'];self.step('seed')
        except BaseException:self.close();raise
    def receive(self):
        line=self.q.get(timeout=15);assert line is not None,'relay server exited';return json.loads(line)
    def step(self,step):
        self.process.stdin.write(json.dumps({'step':step})+'\n');self.process.stdin.flush()
        assert self.receive()=={'step':step}
    def close(self):
        self.process.stdin.close()
        try:self.process.wait(timeout=5)
        except subprocess.TimeoutExpired:self.process.kill();self.process.wait()
        self.process.stdout.close();self.log.close()

def run(mode,work,hardware):
    driver=EventDriver() if mode=='native-events' else RelayDriver(work) if mode=='native-live-module' else None
    try:return run_source(mode,work,hardware,driver)
    finally:
        if driver:driver.close()

def run_source(mode,work,hardware,driver):
    root=pathlib.Path(tempfile.mkdtemp(prefix=mode+'-',dir=work));cfg=root/'config/obs-studio';prof=cfg/'basic/profiles/Probe';scenes=cfg/'basic/scenes';wsdir=cfg/'plugin_config/obs-websocket'
    for path in (prof,scenes,wsdir):path.mkdir(parents=True)
    port=free_port();password=secrets.token_urlsafe(32)
    (wsdir/'config.json').write_text(json.dumps(dict(server_enabled=True,server_port=port,auth_required=True,server_password=password,alerts_enabled=False,first_load=False)))
    os.chmod(wsdir/'config.json',0o600)
    hw=str(hardware).lower()
    (cfg/'user.ini').write_text(f'[General]\nFirstRun=true\nBrowserHWAccel={hw}\nLastVersion=537001984\n[Basic]\nProfile=Probe\nProfileDir=Probe\nSceneCollection=Probe\nSceneCollectionFile=Probe\nConfigOnNewProfile=false\n[BasicWindow]\nPreviewEnabled=true\n')
    (cfg/'global.ini').write_text(f'[General]\nFirstRun=true\nBrowserHWAccel={hw}\n[Video]\nRenderer=OpenGL\n')
    (prof/'basic.ini').write_text(f'[General]\nName=Probe\n[Video]\nBaseCX={W}\nBaseCY={H}\nOutputCX={W}\nOutputCY={H}\nFPSCommon=30\n[Audio]\nSampleRate=48000\nChannelSetup=Stereo\n')
    def settings(stage):
        path=work/'snapshots'/f'stage-{stage}.html'
        if mode=='native-gpu-module':return {'html':path.read_text(),'width':W,'height':H}
        if mode=='native-live-module':return {'relay_port':driver.port,'relay_scopes':'twitch:room, kick:room','width':W,'height':H}
        if mode.startswith('native'):return {'html':driver.snapshot(stage) if driver else path.read_text(),'retained':mode!='native'}
        return dict(is_local_file=True,local_file=str(path),width=W,height=H,shutdown=False,shutdown_when_not_visible=False,fps=30,fps_custom=True)
    kind='blitz_isolated_chat_probe' if mode=='native-live-module' else 'blitz_native_gpu_lifecycle_probe' if mode=='native-gpu-module' else 'blitz_snapshot_probe' if mode.startswith('native') else 'browser_source'
    if mode=='native-live-module':
        package=pathlib.Path(os.environ['BLITZ_PROBE_ISOLATED_PACKAGE']).resolve(strict=True)
        shutil.copytree(package,cfg/'plugins/blitz-isolated-qualification')
    elif mode=='native-gpu-module':
        package=pathlib.Path(os.environ['BLITZ_PROBE_MODULE_PACKAGE']).resolve(strict=True)
        shutil.copytree(package/'blitz-native-qualification',cfg/'plugins/blitz-native-qualification')
    elif mode.startswith('native'):
        plug=cfg/'plugins/blitz-snapshot-probe/bin/64bit';plug.mkdir(parents=True);(plug/'blitz-snapshot-probe.so').symlink_to(work/'obs-build/blitz-snapshot-probe.so')
    src=source('Matched',kind,settings(0));item=dict(name=src['name'],source_uuid=src['uuid'],visible=True,locked=False,rot=0,align=5,bounds_type=0,bounds_align=0,pos=dict(x=0,y=0),scale=dict(x=1,y=1),bounds=dict(x=0,y=0),id=1)
    bg=source('Background','color_source_v3',dict(color=0xff000000,width=W,height=H));background=dict(item,name='Background',source_uuid=bg['uuid'],id=2)
    scene=source('Probe','scene',dict(items=[background,item],id_counter=2));scene['canvas_uuid']='6c69626f-6273-4c00-9d88-c5136d61696e'
    (scenes/'Probe.json').write_text(json.dumps(dict(name='Probe',sources=[bg,src,scene],groups=[],scene_order=[dict(name='Probe')],current_scene='Probe',current_program_scene='Probe',current_transition='Fade',transition_duration=300,transitions=[],quick_transitions=[],saved_projectors=[],resolution=dict(x=W,y=H),migration_resolution=dict(x=W,y=H),version=2,canvases=[])))
    env=os.environ.copy();env.update(HOME=str(root),XDG_CONFIG_HOME=str(root/'config'),XDG_DATA_HOME=str(root/'data'),XDG_CACHE_HOME=str(root/'cache'),QT_QPA_PLATFORM='xcb',LP_NUM_THREADS='2');env.pop('OBS_WEBSOCKET_PORT',None)
    if mode in ('native-gpu-module','native-live-module'):env['BLITZ_OBS_QUALIFICATION']='1'
    else:env.pop('BLITZ_OBS_QUALIFICATION',None)
    if not hardware:env['LIBGL_ALWAYS_SOFTWARE']='1'
    else:env.pop('LIBGL_ALWAYS_SOFTWARE',None)
    report={'mode':mode,'hardware_requested':hardware,'stages':[]}
    print('Starting',mode,'profile',root,flush=True)
    client=None
    with (root/'obs.log').open('w+') as log:
        p=subprocess.Popen(['xvfb-run','-a','-s','-screen 0 1024x768x24','obs','--multi','--disable-shutdown-check','--no-updater','--disable-missing-files-check','--collection','Probe','--profile','Probe','--scene','Probe'],env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            deadline=time.monotonic()+25
            while time.monotonic()<deadline:
                assert p.poll() is None,'OBS exited'
                try:client=Client(port,password);break
                except (OSError,websocket.WebSocketException):time.sleep(.25)
            assert client,'websocket startup timed out'
            ready_deadline=time.monotonic()+12
            while time.monotonic()<ready_deadline:
                try:
                    report['version']=client.request('GetVersion')['obsVersion']
                    kinds=client.request('GetInputList')['inputs']
                    if any(x['inputName']=='Matched' and x['inputKind']==kind for x in kinds):break
                except NotReady:pass
                time.sleep(.15)
            else:raise AssertionError('OBS scene/source readiness timed out')
            for index,stage in enumerate((0,1,2,3,0)):
                t=time.monotonic()
                if index:
                    if mode=='native-live-module':driver.step({0:'seed',1:'add',2:'delete',3:'clear'}[stage])
                    else:client.request('SetInputSettings',inputName='Matched',inputSettings=settings(stage),overlay=True)
                deadline=t+12;last=None
                while time.monotonic()<deadline:
                    raw=client.capture();raw.save(root/'last-raw.png');im=source_pixels(raw,mode);im.save(root/'last.png')
                    try:entry=check(im,stage);break
                    except AssertionError as exc:last=exc;time.sleep(.12)
                else:raise AssertionError(f'{mode} stage {stage}: {last}')
                entry['observe_ms']=round((time.monotonic()-t)*1000,2);report['stages'].append(entry);im.save(root/f'{index}-stage-{stage}.png');print(mode,entry,flush=True)
                if index==0:
                    time.sleep(2);report['idle']=idle(p.pid);print(mode,'idle',report['idle'],flush=True)
                    check(source_pixels(client.capture(),mode),stage);report['composite']=composite_samples(client);print(mode,'composite',report['composite'],flush=True)
            if mode in ('native-retained','native-gpu-module'):
                # Exercise bounded burst admission followed by a moderation clear.
                # OBS may coalesce deferred settings callbacks; only the final
                # observed state is promised, not delivery of each intermediate.
                for stage in (1,2,0,1,2,1,0,1,2,3):
                    client.request('SetInputSettings',inputName='Matched',inputSettings=settings(stage),overlay=True)
                t=time.monotonic();deadline=t+8
                while time.monotonic()<deadline:
                    im=client.capture()
                    try:check(im,3);break
                    except AssertionError:time.sleep(.08)
                else:raise AssertionError('burst clear did not settle')
                clear_ms=round((time.monotonic()-t)*1000,2)
                for _ in range(5):
                    time.sleep(.1);check(client.capture(),3)
                client.request('SetInputSettings',inputName='Matched',inputSettings=settings(2),overlay=True)
                deadline=time.monotonic()+8
                while time.monotonic()<deadline:
                    try:check(source_pixels(client.capture(),mode),2);break
                    except AssertionError:time.sleep(.08)
                else:raise AssertionError('post-clear restore did not settle')
                report['burst']={'settings_requests':10,'final_clear_observe_ms':clear_ms,'subsequent_clear_checks':5,'post_clear_restore':True}
                print(mode,'burst',report['burst'],flush=True)
            if mode=='native-events':
                # The current worker must blank rather than retain visible rows
                # if an admitted newest snapshot cannot be rendered.
                client.request('SetInputSettings',inputName='Matched',inputSettings={'html':'<invalid fixture>'},overlay=True)
                deadline=time.monotonic()+8
                while time.monotonic()<deadline:
                    try:check(client.capture(),3);break
                    except AssertionError:time.sleep(.08)
                else:raise AssertionError('failed render retained old pixels')
                for _ in range(3):time.sleep(.1);check(client.capture(),3)
                client.request('SetInputSettings',inputName='Matched',inputSettings=settings(0),overlay=True)
                deadline=time.monotonic()+8
                while time.monotonic()<deadline:
                    try:check(client.capture(),0);break
                    except AssertionError:time.sleep(.08)
                else:raise AssertionError('valid event restore failed')
                for stage in (4,5):
                    client.request('SetInputSettings',inputName='Matched',inputSettings=settings(stage),overlay=True)
                    deadline=time.monotonic()+8
                    while time.monotonic()<deadline:
                        try:check(client.capture(),stage);break
                        except AssertionError:time.sleep(.08)
                    else:raise AssertionError(f'scoped moderation stage {stage} did not settle')
                report['events']={'scoped_user_clear':True,'scoped_source_clear':True,'last_adapter_revision':driver.revision,'scoped_delete_and_late_patch':True,'stale_replay_after_clear':True,'retired_epoch_fenced':True,'invalid_render_blank':True,'restore':True}
                print(mode,'event result',report['events'],flush=True)
            if mode=='native-live-module':
                # A real source property update disables the relay while chat is visible.
                client.request('SetInputSettings',inputName='Matched',inputSettings={'relay_scopes':''},overlay=True)
                end=time.monotonic()+8
                while time.monotonic()<end:
                    try:check(client.capture(),3);break
                    except AssertionError:time.sleep(.1)
                else:raise AssertionError('disabled live source retained old chat')
                client.request('SetInputSettings',inputName='Matched',inputSettings=settings(0),overlay=True)
                end=time.monotonic()+8
                while time.monotonic()<end:
                    try:check(source_pixels(client.capture(),mode),0);break
                    except AssertionError:time.sleep(.1)
                else:raise AssertionError('live source replay after reenable failed')
                report['configuration_disable_restore']=True
                client.request('RemoveInput',inputName='Matched')
                end=time.monotonic()+10
                while time.monotonic()<end:
                    contents=(root/'obs.log').read_text(errors='replace')
                    started=re.findall(r'\[blitz-isolated\] started \w+ pid=(\d+)',contents)
                    reaped=re.findall(r'\[blitz-isolated\] reaped pid=(\d+)',contents)
                    if started and sorted(started)==sorted(reaped) and not any(x['inputName']=='Matched' for x in client.request('GetInputList')['inputs']):break
                    time.sleep(.1)
                else:raise AssertionError(('live source retirement failed',started,reaped))
                report['removed']=True;report['reaped_children']=len(reaped)
                print(mode,'disabled/restored and removed',report['reaped_children'],flush=True)
            if mode=='native-gpu-module':
                client.request('RemoveInput',inputName='Matched')
                end=time.monotonic()+10
                while time.monotonic()<end:
                    if not any(x['inputName']=='Matched' for x in client.request('GetInputList')['inputs']):break
                    time.sleep(.1)
                else:raise AssertionError('removed input still listed')
                # Source destruction is deferred. Check the module's own
                # completion log before terminating the disposable GUI.
                end=time.monotonic()+10
                while time.monotonic()<end:
                    if '[blitz-native-qualification] source retired' in (root/'obs.log').read_text(errors='replace'):break
                    time.sleep(.1)
                else:raise AssertionError('source retirement not observed')
                report['removed']=True
            report['stats']=client.request('GetStats')
        finally:
            if client:client.ws.close()
            if p.poll() is None:
                os.killpg(p.pid,signal.SIGTERM)
                try:p.wait(timeout=8)
                except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL);p.wait()
            log.seek(0);lines=log.read().splitlines();report['renderer_log']=[x for x in lines if 'Loading up OpenGL on adapter' in x or '[obs-browser]: CEF Version' in x or '[blitz-probe] settled=' in x or '[blitz-native-qualification]' in x or '[blitz-isolated]' in x or '[blitz-isolated-worker]' in x]
            print('\n'.join(report['renderer_log']),flush=True)
            # Keep diagnostic logs/screenshots; remove generated local auth secret.
            (wsdir/'config.json').unlink(missing_ok=True)
    return report

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('work',type=pathlib.Path);ap.add_argument('--hardware',action='store_true');ap.add_argument('--mode',choices=['native','native-retained','native-events','native-gpu-module','native-live-module','cef','both','all'],default='both');args=ap.parse_args();work=args.work.resolve(strict=True);assert (work/'.blitz-probe-owned').is_file()
    report=[run(mode,work,args.hardware) for mode in (('native','cef') if args.mode=='both' else ('native','native-retained','native-events','cef') if args.mode=='all' else (args.mode,))]
    if len(report)>1:
        reference=report[-1]['composite']
        for row in report[:-1]:
            for label in ('black','white'):
                assert all(abs(a-b)<=2 for a,b in zip(row['composite'][label]['panel'],reference[label]['panel'])),('composite mismatch',row['mode'],label)
    path=work/('matched-'+args.mode+('-hardware.json' if args.hardware else '-software.json'));path.write_text(json.dumps(report,indent=2));print('REPORT',path,flush=True)
