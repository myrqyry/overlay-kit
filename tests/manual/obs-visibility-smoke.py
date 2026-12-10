"""Real OBS scene-switch visibility smoke (pnpm build:pages first).
Requires Linux OBS and xvfb-run. No provider traffic,
streaming, recording, or changes to the user's OBS profile.
"""
import http.server, json, os, pathlib, resource
import signal, subprocess, tempfile, threading, time, uuid

resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
ROOT = pathlib.Path(__file__).resolve().parents[2] / 'dist-pages'
assert (ROOT / 'wall.html').is_file(), 'Run pnpm build:pages'
events = []
command = None
# Instrument only the disposable response, before the production entry executes.
PROBE = r"""<script>
const inkTimers=new Set(),timeout=window.setTimeout.bind(window),clear=window.clearTimeout.bind(window);
window.setTimeout=(fn,ms,...args)=>{const id=timeout(()=>{inkTimers.delete(id);fn(...args);},ms);if(ms===125)inkTimers.add(id);return id;};
window.clearTimeout=id=>{inkTimers.delete(id);clear(id);};
const pending=new Set(),raf=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
window.requestAnimationFrame=fn=>{const id=raf(t=>{pending.delete(id);fn(t);});pending.add(id);return id;};
window.cancelAnimationFrame=id=>{pending.delete(id);cancel(id);};
const report=(kind,extra={})=>fetch('/probe',{method:'POST',body:JSON.stringify({kind,...extra})}).catch(()=>{});
window.addEventListener('error',e=>report('error',{message:e.message}));
const snapshot=()=>({raf:pending.size,inkTimers:inkTimers.size,hidden:document.hidden,heads:document.querySelectorAll('[data-wall-item]').length,
 debug:document.querySelector('.overlay-runtime-diagnostics')?.textContent,ink:document.querySelector('#overlay-root')?.style.getPropertyValue('--wall-boil-filter')});
function admit(id){window.postMessage({type:'overlay-kit-simulated-chat',message:{id,sourceId:'preview:simulator',timestamp:Date.now(),user:{id,name:id,badges:[]},parts:[{type:'emote',emote:{id:'smile',code:'smile',url:location.origin+'/assets/smile.svg',overlays:[],modifiers:[]}}]}},location.origin);}
let initialized=false;
const poll=setInterval(()=>{
 if(!initialized&&document.querySelector('.overlay-wall-recursion')&&document.querySelector('.overlay-runtime-diagnostics')){
  initialized=true;admit('before-hide');
  // Attach after production renderer subscriptions, so the snapshot observes their cancellation.
  window.addEventListener('obsSourceVisibleChanged',event=>{
   const visible=event.detail?.visible;
   report('obs-visibility',{visible,...snapshot()});
   if(visible===false)admit('while-hidden');
  });
 }
 if(initialized)report('sample',snapshot());
},200);
</script>"""

class Server(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path=='/controller.html':
            data=b"""<!doctype html><script>
let previous=null;
setInterval(async()=>{try{const next=await (await fetch('/command',{cache:'no-store'})).json();
if(next!==previous&&window.obsstudio){previous=next;if(next==='Blank'||next==='Probe')window.obsstudio.setCurrentScene(next);}
}catch{}},200);
</script>"""
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
        elif self.path=='/command':
            self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(json.dumps(command).encode())
        elif self.path.split('?')[0]=='/wall.html':
            data=(ROOT/'wall.html').read_text().replace('<head>','<head>'+PROBE,1).encode()
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
        else: super().do_GET()
    def do_POST(self):
        if self.path!='/probe': self.send_error(404);return
        length=int(self.headers.get('Content-Length','0'))
        if length>8192:self.send_error(413);return
        events.append(json.loads(self.rfile.read(length)))
        self.send_response(204);self.end_headers()

def wait_for(predicate,description,timeout=25):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        result=predicate()
        if result:return result
        time.sleep(.1)
    raise AssertionError(f'{description}: {events[-10:]}')

def src(name,kind,settings):
    return dict(name=name,id=kind,versioned_id=kind,uuid=str(uuid.uuid4()),prev_ver=537001984,settings=settings,enabled=True,volume=1,balance=.5,mixers=0,muted=True)

def main():
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Server)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    global command
    with tempfile.TemporaryDirectory(prefix='overlay-obs-visibility-') as directory:
        tmp=pathlib.Path(directory);config=tmp/'config'/'obs-studio'
        profile=config/'basic'/'profiles'/'Probe';scenes=config/'basic'/'scenes'
        for path in (profile,scenes):path.mkdir(parents=True)
        (config/'user.ini').write_text('[General]\nFirstRun=true\nBrowserHWAccel=false\nLastVersion=537001984\n[Basic]\nProfile=Probe\nProfileDir=Probe\nSceneCollection=Probe\nSceneCollectionFile=Probe\nConfigOnNewProfile=false\n[BasicWindow]\nPreviewEnabled=true\n')
        (config/'global.ini').write_text('[General]\nFirstRun=true\nBrowserHWAccel=false\n[Video]\nRenderer=OpenGL\n')
        (profile/'basic.ini').write_text('[General]\nName=Probe\n[Video]\nBaseCX=640\nBaseCY=360\nOutputCX=640\nOutputCY=360\nFPSCommon=30\n[Audio]\nSampleRate=48000\nChannelSetup=Stereo\n')
        url=f'http://127.0.0.1:{server.server_port}/wall.html?preview=1&live=0&wallField=recursion&wallStyle=boiling-ink&wallTtl=60&debug=1'
        browser=src('Wall','browser_source',dict(url=url,width=640,height=360,shutdown=False,shutdown_when_not_visible=False))
        item=dict(name=browser['name'],source_uuid=browser['uuid'],visible=True,locked=False,rot=0,align=5,bounds_type=0,bounds_align=0,pos=dict(x=0,y=0),scale=dict(x=1,y=1),bounds=dict(x=0,y=0),id=1)
        # Only this local, synthetic controller receives advanced OBS permission.
        controller=src('Controller','browser_source',dict(url=f'http://127.0.0.1:{server.server_port}/controller.html',width=1,height=1,shutdown=False,webpage_control_level=4))
        control_item={**item,'name':'Controller','source_uuid':controller['uuid'],'id':2}
        probe=src('Probe','scene',dict(items=[item,control_item],id_counter=2));blank=src('Blank','scene',dict(items=[control_item],id_counter=2))
        for scene in (probe,blank):scene['canvas_uuid']='6c69626f-6273-4c00-9d88-c5136d61696e'
        (scenes/'Probe.json').write_text(json.dumps(dict(name='Probe',sources=[browser,controller,probe,blank],groups=[],scene_order=[dict(name='Probe'),dict(name='Blank')],current_scene='Probe',current_program_scene='Probe',current_transition='Cut',transition_duration=0,transitions=[],quick_transitions=[],saved_projectors=[],resolution=dict(x=640,y=360),migration_resolution=dict(x=640,y=360),version=2,canvases=[])))
        env={**os.environ,'HOME':str(tmp),'XDG_CONFIG_HOME':str(tmp/'config'),'XDG_DATA_HOME':str(tmp/'data'),'XDG_CACHE_HOME':str(tmp/'cache'),'LIBGL_ALWAYS_SOFTWARE':'1','QT_QPA_PLATFORM':'xcb','LP_NUM_THREADS':'2'}
        env.pop('OBS_WEBSOCKET_PORT',None)
        log_path=tmp/'obs.log'
        with log_path.open('w') as log:
            obs=subprocess.Popen(['xvfb-run','-a','-s','-screen 0 1024x768x24','obs','--multi','--safe-mode','--disable-shutdown-check','--no-updater','--disable-missing-files-check','--collection','Probe','--profile','Probe','--scene','Probe'],env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            before=wait_for(lambda:next((e for e in reversed(events) if e['kind']=='sample' and e['heads']==1 and e['raf']>=2 and e['inkTimers']>=1 and 'p95' in (e['debug'] or '')),None),'visible renderer')
            command='Blank'
            hidden=wait_for(lambda:next((e for e in events if e['kind']=='obs-visibility' and e['visible'] is False),None),'native hide')
            assert hidden['raf']==0 and hidden['inkTimers']==0 and 'paused' in hidden['debug'],hidden
            time.sleep(2)
            command='Probe'
            shown=wait_for(lambda:next((e for e in events if e['kind']=='obs-visibility' and e['visible'] is True),None),'native show')
            resumed=wait_for(lambda:next((e for e in reversed(events) if e['kind']=='sample' and e['heads']==2 and e['raf']>=2 and e['inkTimers']>=1 and 'p95' in (e['debug'] or '')),None),'retained hidden admission and resumed renderer')
            assert not [e for e in events if e['kind']=='error'],events
            print(json.dumps(dict(before=before,hidden=hidden,shown=shown,resumed=resumed)),flush=True)
            print('PASS: native OBS program scene switch cancels and restores renderer work without destroying the browser source',flush=True)
        except Exception:
            print(log_path.read_text()[-6000:],flush=True);raise
        finally:
            if obs.poll() is None:
                os.killpg(obs.pid,signal.SIGTERM)
                try:obs.wait(timeout=8)
                except subprocess.TimeoutExpired:os.killpg(obs.pid,signal.SIGKILL);obs.wait()
            server.shutdown()
if __name__=='__main__':main()
