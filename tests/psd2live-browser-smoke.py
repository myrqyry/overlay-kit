"""Real loopback Overlay Kit server and clean player, using a private model outside Git."""
import io,os,shutil,subprocess,sys,tempfile,time
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
root=Path(__file__).resolve().parents[1]
model=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix='overlay-p2l-',dir=model.parent) as folder:
    serve=Path(folder)/'public';dest=serve/'vendor/psd2live-player'
    shutil.copytree(root/'public/vendor/psd2live-player',dest)
    shutil.copyfile(root/"public/google-fonts.json",serve/"google-fonts.json")
    shutil.copyfile(model,dest/'private.p2lrt')
    harness=Path(folder)/'host.ts'
    # Source is inert; no account or platform connection is needed.
    harness.write_text("import {createLiveServer} from "+repr(str(root/'server/http.ts'))+";\n"+
      "async function main(){const s=await createLiveServer({port:0,restore:false,root:"+repr(str(serve))+",configPath:"+repr(str(Path(folder)/'config.json'))+",profilePath:"+repr(str(Path(folder)/'profiles.json'))+",oauthFile:"+repr(str(Path(folder)/'accounts.json'))+",source:{connect(){return {close(){}}},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})});console.log('SMOKE_ORIGIN '+s.address);process.on('SIGTERM',async()=>{await s.close();process.exit(0)})}void main()")
    proc=subprocess.Popen(['pnpm','exec','tsx',str(harness)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,start_new_session=True)
    try:
        for line in proc.stdout:
            print(line.rstrip(),flush=True)
            if line.startswith('SMOKE_ORIGIN '):
                origin=line.split()[1];break
        else:raise RuntimeError('Overlay server unavailable')
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':640,'height':800})
            errors=[];foreign=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('request',lambda r:foreign.append(r.url) if not r.url.startswith(origin+'/') and not r.url.startswith('blob:') else None)
            page.goto(origin+'/vendor/psd2live-player/player.html?model=./private.p2lrt&motion=Nod&expression=Smile&clean=1')
            page.wait_for_function("document.querySelector('#stage').dataset.status?.startsWith('Ready')",timeout=20000)
            assert page.locator('#controls').is_hidden()
            assert page.locator('#show').is_hidden()
            im=Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA')
            assert im.getpixel((0,0))[3]==0
            visible=sum(v[3]>80 for v in im.getdata())
            assert visible>3000,visible
            assert not errors,errors
            assert not foreign,foreign
            print(f'OVERLAY_CLEAN actual_loopback_server=1 visible={visible} controls_hidden=1 external_requests=0')
            browser.close()
    finally:
        os.killpg(proc.pid,15)
        try:proc.wait(timeout=5)
        except subprocess.TimeoutExpired:os.killpg(proc.pid,9);proc.wait()
