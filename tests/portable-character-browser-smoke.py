"""Real loopback relay + normalized fixture events + actual WASM character."""
import io,os,shutil,subprocess,sys,tempfile,time,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
root=Path(__file__).resolve().parents[1]
model=Path(sys.argv[1]).resolve()
generated="--generated" in sys.argv[2:]
with tempfile.TemporaryDirectory(prefix='overlay-reactive-',dir=model.parent) as folder:
    work=Path(folder);serve=work/'public'
    subprocess.run(['pnpm','exec','vite','build','--outDir',str(serve),'--emptyOutDir'],cwd=root,check=True,stdout=subprocess.DEVNULL)
    shutil.copyfile(model,serve/'private.p2lrt')
    # Actual local hub + fixture upstream; no live platform credentials or connection.
    harness=work/'host.ts'
    harness.write_text("""
import {createLiveServer} from """+repr(str(root/'server/http.ts'))+""";
import {createInterface} from 'node:readline';
async function main(){
 let event;
 const s=await createLiveServer({port:0,restore:false,root:"""+repr(str(serve))+""",configPath:"""+repr(str(work/'config.json'))+""",profilePath:"""+repr(str(work/'profiles.json'))+""",oauthFile:"""+repr(str(work/'accounts.json'))+""",source:{connect(opts){event=opts.onEvent;opts.onStateChange?.('connected');return {close(){}}},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});
 const r=await fetch(s.address+'/api/live/connect',{method:'POST',headers:{Origin:s.address,'Content-Type':'application/json'},body:JSON.stringify({channel:'fixture'})});
 if(!r.ok)throw Error('fixture connection failed');
 createInterface({input:process.stdin}).on('line',line=>{const v=JSON.parse(line);event(v)});
 console.log('SMOKE_ORIGIN '+s.address);
 process.on('SIGTERM',async()=>{await s.close();process.exit(0)});
}void main();
""")
    proc=subprocess.Popen(['pnpm','exec','tsx',str(harness)],cwd=root,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,start_new_session=True)
    def emit(kind,id):
        user={'platform':'twitch','id':'viewer','username':'viewer','displayName':'Viewer'}
        stamp=int(time.time()*1000)
        event={'type':kind,'id':id,'platform':'twitch','channelName':'fixture','timestamp':stamp,'user':user}
        if kind=='message':event['message']={'id':id,'platform':'twitch','channelName':'fixture','timestamp':stamp,'user':user,'text':'hello','fragments':[{'type':'text','text':'hello'}]}
        proc.stdin.write(json.dumps(event)+'\n');proc.stdin.flush()
    try:
        for line in proc.stdout:
            if line.startswith('SMOKE_ORIGIN '):origin=line.split()[1];break
        else:raise RuntimeError('Relay unavailable')
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':640,'height':800})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(origin+'/character.html?model=./private.p2lrt&clean=1')
            page.wait_for_function("document.body.dataset.status==='Character ready'&&document.body.dataset.relay==='connected'",timeout=20000)
            child=page.frames[-1]
            child.evaluate("async () => {const {P2LPlayer}=await import('./assets/p2l.js');for(const name of ['play','expression']){const original=P2LPlayer.prototype[name];P2LPlayer.prototype[name]=function(...args){window[name+'Calls']=(window[name+'Calls']||[]).concat([args]);return original.apply(this,args)}}}")
            if generated:
                child.evaluate("async () => {const {P2LPlayer}=await import('./assets/p2l.js');const update=P2LPlayer.prototype.update;P2LPlayer.prototype.update=function(dt){update.call(this,dt);const i=this.rt.p2l_clip_playing(this.rig);window.currentClip=i<0?null:this.string(this.rt.p2l_clip_name(this.rig,i))}}")
            page.wait_for_timeout(200)
            before=Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
            assert before.getpixel((0,0))[3]==0
            assert page.locator('#panel').is_hidden()
            emit('message','m1')
            child.wait_for_function("window.playCalls?.some(x=>typeof x[0]==='string')&&window.expressionCalls?.some(x=>typeof x[0]==='string')",timeout=5000)
            page.wait_for_timeout(300)
            after=Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
            delta=sum(any(abs(a-b)>12 for a,b in zip(x,y)) for x,y in zip(before.getdata(),after.getdata()))
            assert delta>100,delta
            count=child.evaluate("window.playCalls.filter(x=>x[0]!==null).length")
            emit('message','m1');emit('message','m2')
            page.wait_for_timeout(200)
            assert child.evaluate("window.playCalls.filter(x=>x[0]!==null).length")==count
            emit('subscription','s1')
            child.wait_for_function("n=>window.playCalls.filter(x=>x[0]!==null).length>n",arg=count,timeout=5000)
            child.wait_for_function("window.playCalls.at(-1)?.[0]===null&&window.expressionCalls.at(-1)?.[0]===null",timeout=4000)
            if generated:
                # Use actual evaluated clip names, not just outgoing cue IDs.
                for kind,name in [('subscription','Bow'),('raid','Greet'),('cheer','Cheer')]:
                    page.wait_for_timeout(2100)
                    emit(kind,'generated-'+kind)
                    child.wait_for_function("name=>window.currentClip===name",arg=name,timeout=5000)
                    child.wait_for_function("window.currentClip===null",timeout=5000)
                print('OVERLAY_GENERATED Bow/Greet/Cheer actual evaluated clips via local relay')
            assert not errors,errors
            print('OVERLAY_REACTIVE actual relay/fixture chat + subscription, burst suppression, authored playback, neutral recovery, alpha corner, changed_pixels='+str(delta))
            browser.close()
    finally:
        os.killpg(proc.pid,15)
        try:proc.wait(timeout=5)
        except subprocess.TimeoutExpired:os.killpg(proc.pid,9);proc.wait()
