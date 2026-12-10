"""Isolated Linux OBS/CEF browser-source smoke, after pnpm build:pages.

No real OBS profile, recording, streaming, or persistent test state.
Only the loopback copy of the built files is instrumented.
"""
import argparse, html, urllib.request, urllib.parse, atexit
import http.server, json, os, pathlib, subprocess, tempfile, threading, time, uuid, signal, resource
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--mode',choices=['shared','fallback','direct','portable','youtube','twitch-auth','recursion','danmaku','native-discovery'],default='shared')
parser.add_argument('--diagnostics',action='store_true',help='Require the runtime diagnostics HUD during recursion mode')
parser.add_argument('--hardware',action='store_true',help='Do not disable CEF hardware acceleration in the temporary profile')
parser.add_argument('--channel',default='xqc')
parser.add_argument('--platform',choices=['twitch','kick'],default='twitch',help='Kick is supported only in portable mode')
parser.add_argument('--timeout',type=int,default=60)
parser.add_argument('--native-fixture',type=pathlib.Path)
args=parser.parse_args()
if args.mode=='native-discovery' and not args.native_fixture:parser.error('--native-fixture required')
if args.diagnostics and args.mode!='recursion':parser.error('--diagnostics requires recursion mode')
import re
if args.platform=='kick' and args.mode!='portable':parser.error('Kick requires portable mode')
if not re.fullmatch(r'[a-z0-9_-]{1,40}' if args.platform=='kick' else r'[a-z0-9_]{1,25}',args.channel):parser.error('invalid channel')
resource.setrlimit(resource.RLIMIT_CORE,(0,0))
ROOT=pathlib.Path(__file__).resolve().parents[2]/'dist-pages'
if not ROOT.is_dir():raise SystemExit('Run pnpm build:pages first')
events=[]
# Synthetic restricted key, never sent to Google.
YT_KEY='AIzaFixtureKeyForTestingOnly012345678901'
YT_VIDEO='jfKfPfyJRdk'
api_requests=[]
app_origin=None
api_origin=None
forget_allowed=False
TW_TOKEN='synthetic-fixture-token'
twitch_requests=[]
twitch_sockets=[]
oauth_requests=[]
# Reuse the exact socket fixture from the Chromium integration test.
twitch_worker_fixture=pathlib.Path(__file__).with_name('twitch-auth-worker-fixture.js').read_bytes()

class YouTubeFixture(http.server.BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def cors_headers(self,status):
  self.send_response(status)
  self.send_header('Access-Control-Allow-Origin',app_origin)
  self.send_header('Access-Control-Allow-Headers','x-goog-api-key')
  self.send_header('Access-Control-Allow-Methods','GET, OPTIONS')
  self.send_header('Content-Type','application/json')
  self.end_headers()
 def do_OPTIONS(self):self.cors_headers(204)
 def do_GET(self):
  from urllib.parse import urlsplit,parse_qs
  u=urlsplit(self.path);query=parse_qs(u.query)
  record=dict(path=u.path,correct=self.headers['X-Goog-Api-Key']==YT_KEY,origin=self.headers['Origin'],referer=self.headers['Referer'],hasKey='key' in query,cursor=query.get('pageToken',[None])[0])
  api_requests.append(record)
  if not record['correct']:self.cors_headers(403);self.wfile.write(b'{}');return
  if u.path.endswith('/videos'):
   result=dict(items=[dict(snippet=dict(channelId='fixture-channel',channelTitle='Fixture'),liveStreamingDetails=dict(activeLiveChatId='fixture-chat'))])
  elif u.path.endswith('/liveChat/messages'):
   n=sum(r['path'].endswith('/liveChat/messages') for r in api_requests)
   from datetime import datetime,timezone
   stamp=datetime.now(timezone.utc).isoformat()
   result=dict(nextPageToken='next-'+str(n),pollingIntervalMillis=100,activePollItem=dict(id='fixture-poll',snippet=dict(type='pollEvent',publishedAt=stamp,pollDetails=dict(metadata=dict(status='active',questionText='Choose a path',options=[dict(optionText='Left'),dict(optionText='Right')])))),items=[dict(id='fixture-message-'+str(n),snippet=dict(type='textMessageEvent',publishedAt=stamp,displayMessage='Test message'),authorDetails=dict(channelId='viewer',displayName='Fixture viewer'))])
  else:self.cors_headers(404);self.wfile.write(b'{}');return
  self.cors_headers(200);self.wfile.write(json.dumps(result).encode())

class Server(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
 def reply_json(self,value,status=200):
  self.send_response(status);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps(value).encode())
 def twitch_api(self,body=b''):
  from urllib.parse import urlsplit,parse_qs
  from datetime import datetime,timezone
  u=urlsplit(self.path)
  if u.path.endswith('/authorize'):
   params=parse_qs(u.query)
   valid=params.get('client_id')==['public-client'] and params.get('response_type')==['token'] and params.get('redirect_uri')==[app_origin+'/overlay-kit/twitch-setup.html'] and len(params.get('state',[]))==1
   oauth_requests.append(valid)
   if not valid:self.send_error(400);return
   from urllib.parse import urlencode
   self.send_response(302);self.send_header('Location',params['redirect_uri'][0]+'#'+urlencode(dict(state=params['state'][0],access_token=TW_TOKEN,token_type='bearer')));self.end_headers();return
  correct=self.headers.get('Authorization') in ('OAuth '+TW_TOKEN,'Bearer '+TW_TOKEN)
  if u.path.endswith('/revoke'):
   fields=parse_qs(body.decode());correct=fields.get('token')==[TW_TOKEN] and fields.get('client_id')==['public-client']
  record=dict(path=u.path,correct=correct,leak=TW_TOKEN in self.path);twitch_requests.append(record)
  if not correct:self.reply_json({},401);return
  if u.path.endswith('/revoke'):self.reply_json({});return
  if u.path.endswith('/validate'):self.reply_json(dict(client_id='public-client',user_id='10',login='garden',scopes=['user:read:chat','channel:read:polls','channel:read:redemptions'],expires_in=7200));return
  if u.path.endswith('/eventsub/subscriptions') and self.command=='POST':
   row=json.loads(body);record['subscription']=row;self.reply_json(dict(data=[dict(row,id='sub-'+row['type'],status='enabled')]),202);return
  if u.path.endswith('/polls'):
   self.reply_json(dict(data=[dict(id='p1',status='ACTIVE',title='Choose',choices=[dict(id='a',title='Left',votes=4)],started_at=datetime.now(timezone.utc).isoformat(),duration=120)]));return
  if u.path.endswith('/custom_rewards'):self.reply_json(dict(data=[dict(id='r1',title='Song',cost=5,is_enabled=True)]));return
  self.reply_json(dict(data=[],pagination={}))
 def do_POST(self):
  if args.mode=='twitch-auth' and self.path.startswith('/fixture/'):
   self.twitch_api(self.rfile.read(min(int(self.headers.get('Content-Length',0)),65536)));return
  if args.mode=='twitch-auth' and self.path=='/socket':
   twitch_sockets.append(json.loads(self.rfile.read(min(int(self.headers.get('Content-Length',0)),65536))));self.send_response(204);self.end_headers();return
  if self.path!='/probe':self.send_error(404);return
  try:
   x=json.loads(self.rfile.read(min(int(self.headers['Content-Length']),65536))); events.append(x)
   if x.get('kind')!='chat':print(json.dumps(x),flush=True)
   self.send_response(204);self.send_header('Access-Control-Allow-Origin','*');self.end_headers()
  except Exception:self.send_error(400)
 def do_GET(self):
  from urllib.parse import urlsplit
  u=urlsplit(self.path)
  if args.mode=='twitch-auth' and u.path.startswith('/fixture/'):
   self.twitch_api();return
  if args.mode in ('youtube','twitch-auth') and u.path=='/probe-control':
   ready={e.get('source') for e in events if e.get('kind')=='poll'}=={'A','B'} and forget_allowed
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(json.dumps({'forget':ready}).encode());return
  if not u.path.startswith('/overlay-kit/'):self.send_error(404);return
  p=(ROOT/u.path.removeprefix('/overlay-kit/')).resolve()
  if not p.is_relative_to(ROOT) or not p.is_file():self.send_error(404);return
  b=p.read_bytes()
  if p.suffix=='.html':
   inject="""<script>
const report=(kind,extra={})=>fetch('/probe',{method:'POST',body:JSON.stringify({kind,source:new URLSearchParams(location.search).get('probe'),...extra})}).catch(()=>{});
report('page',{shared:typeof SharedWorker,ua:navigator.userAgent});
window.addEventListener('error',e=>report('page-error',{message:e.message}));
const original=window.SharedWorker;
if(original)window.SharedWorker=class extends original{constructor(...args){super(...args);report('worker-constructed');this.addEventListener('error',()=>report('worker-error'));}};
const ws=window.WebSocket;window.WebSocket=class extends ws{constructor(...args){super(...args);report('page-socket',{provider:String(args[0]).includes('twitch')?'twitch':'other'});}};
const seen=new Set();setInterval(()=>{for(const el of document.querySelectorAll('.overlay-chat-message[data-message-id]')){const id=el.getAttribute('data-message-id');if(!seen.has(id)){seen.add(id);report('chat',{id});}}},300);
</script>"""
   if args.mode=='danmaku':
    inject+=r"""
<script>
const startDanmakuProbe=setInterval(()=>{
 const root=document.querySelector('#overlay-root[data-chat-layout="danmaku"]');
 if(!root)return;
 clearInterval(startDanmakuProbe);
 const art={id:'smile',code:'Smile',url:location.origin+'/overlay-kit/assets/smile.svg',overlays:[],modifiers:[]};
 for(let i=0;i<16;i++)window.postMessage({type:'overlay-kit-simulated-chat',message:{
  id:'native-flight-'+i,sourceId:'preview:simulator',platform:'twitch',timestamp:Date.now(),
  user:{id:'fixture-'+i,name:'Fox '+i,color:'#ee6622',badges:[]},
  parts:[{type:'text',text:i%3===0?'longer wrapped message '+i:'Hello '+i},{type:'emote',emote:art}]
 }},location.origin);
 let samples=0,moves=0,visible=0,queued=0,collisions=0,escaped=0,departed=false,artwork=false,switched=false;
 const previous=new Map(),seen=new Set();
 const timer=setInterval(()=>{
  if(switched){
   if(root.dataset.chatLayout==='stack'&&!root.querySelector('[data-danmaku-state]')){
    clearInterval(timer);report('danmaku-finished',{samples,moves,visible,queued,collisions,escaped,departed,artwork,rows:root.querySelectorAll('[data-message-id^="native-flight-"]').length});
   }
   return;
  }
  const bounds=root.getBoundingClientRect(),rows=[...root.querySelectorAll('[data-message-id^="native-flight-"]')];
  if(!rows.length)return;
  samples++;
  const active=rows.filter(e=>e.dataset.danmakuState==='flying');
  queued=Math.max(queued,rows.length-active.length);
  for(const e of active){
   const id=e.dataset.messageId,rect=e.getBoundingClientRect();
   if(previous.has(id)&&previous.get(id)>rect.left+.5)moves++;
   previous.set(id,rect.left);seen.add(id);
   if(e.querySelector('img')?.naturalWidth>0)artwork=true;
  }
  const rectangles=active.map(e=>e.getBoundingClientRect()).filter(r=>r.right>bounds.left&&r.left<bounds.right);
  visible=Math.max(visible,rectangles.length);
  for(const [i,a] of rectangles.entries()){
   if(a.top<bounds.top-1||a.bottom>bounds.bottom+1)escaped++;
   for(const b of rectangles.slice(i+1))if(a.right>b.left+.5&&b.right>a.left+.5&&a.bottom>b.top+.5&&b.bottom>a.top+.5)collisions++;
  }
  departed=seen.has('native-flight-0')&&!root.querySelector('[data-message-id="native-flight-0"]');
  if(samples>=15&&moves>5&&departed&&rows.length){
   switched=true;
   window.postMessage({type:'overlay-kit-preview-settings',settings:{chatLayout:'stack',ttl:120}},location.origin);
  }
 },100);
},100);
</script>"""
   if args.mode=='recursion':
    inject+=r"""
<script>
const ready=setInterval(()=>{
 const canvas=document.querySelector('.overlay-wall-recursion');
 if(!canvas)return;
 clearInterval(ready);
 const art=['smile','hat','heart'];
 for(let i=0;i<3;i++)window.postMessage({type:'overlay-kit-simulated-chat',message:{id:'native-recursion-'+i,sourceId:'preview:simulator',timestamp:Date.now(),user:{id:'fixture-'+i,name:'Fixture '+i,badges:[]},parts:[{type:'emote',emote:{id:art[i],code:art[i],url:location.origin+'/overlay-kit/assets/'+art[i]+'.svg',overlays:[],modifiers:[]}}]}},location.origin);
 let old='',checks=0;
 const timer=setInterval(()=>{
  const heads=[...document.querySelectorAll('[data-wall-item^="native-recursion-"]')];
  if(heads.length!==3||heads.some(e=>!e.querySelector('img')?.complete))return;
  const positions=heads.map(e=>e.style.translate+' '+e.style.rotate).join('|');
  const p=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  let pixels=0;for(let i=3;i<p.length;i+=4)if(p[i]>16)pixels++;
  if(old&&old!==positions&&pixels>500&&++checks>=3){
   clearInterval(timer);report('recursion',{pixels,heads:heads.length,width:canvas.width,height:canvas.height});
   window.postMessage({type:'overlay-kit-preview-settings',settings:{wallField:'none',motion:'orbit'}},location.origin);
   const cleanup=setInterval(()=>{if(!canvas.isConnected){clearInterval(cleanup);report('recursion-disabled',{heads:document.querySelectorAll('[data-wall-item^="native-recursion-"]').length});}},100);
  }
  old=positions;
 },250);
},100);
</script>"""
   if args.mode=='recursion' and args.diagnostics:
    inject=inject.replace("if(old&&old!==positions&&pixels>500&&++checks>=3){", "const hud=document.querySelector('.overlay-runtime-diagnostics');if(old&&old!==positions&&pixels>500&&hud?.textContent.includes('callbacks/s')&&hud.textContent.includes('3 active')&&++checks>=3){report('diagnostics',{text:hud.textContent});")
   if args.mode=='twitch-auth':
    inject=inject.replace("get('probe'),","get('probe')??'A',")
    inject+=r"""
<script>
const nativeFetch=window.fetch.bind(window);
window.fetch=(input,init)=>/^https:\/\/(id|api)\.twitch\.tv\//.test(String(input))?nativeFetch(String(input).replace(/^https:\/\/(id|api)\.twitch\.tv/,location.origin+'/fixture'),init):nativeFetch(input,init);
if(location.pathname.endsWith('/twitch-setup.html')){
 const signingOut=new URLSearchParams(location.search).has('forget');
 const task=setInterval(()=>{
  const button=document.querySelector('#twitch-action'),status=document.querySelector('#twitch-status');
  if(!button||button.disabled||button.hidden)return;
  if(signingOut){
   if(button.textContent==='Sign out'){button.click();return;}
   if(status.textContent==='Signed out.'){clearInterval(task);report('setup-forgot',{removed:localStorage.getItem('overlay-kit-twitch-account-v1')===null});}return;
  }
  if(status.textContent.startsWith('Authorized.')){
   clearInterval(task);report('setup-saved',{saved:!!localStorage.getItem('overlay-kit-twitch-account-v1'),scrubbed:!location.hash});
   location.replace('events.html?source=twitch:garden&poll=1&probe=A');return;
  }
  if(button.textContent==='Sign in with Twitch'&&status.textContent==='Not signed in.'){clearInterval(task);button.click();}
 },100);
}else{
 const timer=setInterval(()=>{
  if(!document.querySelector('.overlay-engagement-card[data-kind=poll]')?.textContent.includes('Choose'))return;
  clearInterval(timer);report('poll',{saved:!!localStorage.getItem('overlay-kit-twitch-account-v1')});
  const gone=setInterval(()=>{if(!document.querySelector('.overlay-engagement-card[data-kind=poll]')&&localStorage.getItem('overlay-kit-twitch-account-v1')===null){clearInterval(gone);report('poll-removed');}},100);
  if(new URLSearchParams(location.search).get('probe')==='A'){
   const control=setInterval(async()=>{if(!(await (await fetch('/probe-control')).json()).forget)return;clearInterval(control);const frame=document.createElement('iframe');frame.hidden=true;frame.src='twitch-setup.html?forget=1&probe=forget';document.body.append(frame);},300);
  }
 },100);
}
</script>"""
   if args.mode=='youtube':
    inject+="""
<script>
const nativeFetch=window.fetch.bind(window);
window.fetch=(input,init)=>String(input).startsWith('https://www.googleapis.com/youtube/v3/')?nativeFetch(String(input).replace('https://www.googleapis.com',API),init):nativeFetch(input,init);
if(location.pathname.endsWith('/youtube-setup.html')){
 const task=setInterval(()=>{
  const input=document.querySelector('input[type=password]'),share=document.querySelector('input[type=checkbox]'),save=document.querySelector('button[type=submit]');
  if(!input||!share||!save)return;
  clearInterval(task);
  if(new URLSearchParams(location.search).has('forget')){
   const forget=Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Forget key');
   forget.click();report('setup-forgot',{removed:localStorage.getItem('myrqyry-overlay-kit-youtube-restricted-key-v1')===null});return;
  }
  input.value=KEY;save.click();if(!share.checked)share.click();
  report('setup-saved',{saved:localStorage.getItem('myrqyry-overlay-kit-youtube-restricted-key-v1')===KEY,sharing:share.checked});
  location.replace('events.html?source=youtube:'+VIDEO+'&poll=1&probe=A');
 },100);
}else{
 const timer=setInterval(()=>{
  const poll=document.querySelector('.overlay-engagement-card[data-kind=poll]');
  if(poll?.textContent.includes('Choose a path')){
   clearInterval(timer);report('poll',{saved:localStorage.getItem('myrqyry-overlay-kit-youtube-restricted-key-v1')===KEY});
   const gone=setInterval(()=>{if(!document.querySelector('.overlay-engagement-card[data-kind=poll]')&&localStorage.getItem('myrqyry-overlay-kit-youtube-restricted-key-v1')===null){clearInterval(gone);report('poll-removed');}},100);
   if(new URLSearchParams(location.search).get('probe')==='A'){
    const control=setInterval(async()=>{const response=await fetch('/probe-control');if(!(await response.json()).forget)return;clearInterval(control);const frame=document.createElement('iframe');frame.hidden=true;frame.src='youtube-setup.html?forget=1&probe=forget';document.body.append(frame);},300);
   }
  }
 },100);
}
</script>""".replace('API',json.dumps(api_origin)).replace('KEY',json.dumps(YT_KEY)).replace('VIDEO',json.dumps(YT_VIDEO))
   b=b.replace(b'<head>',b'<head>'+inject.encode(),1)
  elif args.mode=='twitch-auth' and p.suffix=='.js' and 'twitch-browser-account' in p.name:
   b=b.replace(b'https://id.twitch.tv/oauth2/authorize',(app_origin+'/fixture/oauth2/authorize').encode())
  elif 'shared-browser-worker' in p.name:
   events.append({'kind':'worker-load'});print('worker-load',flush=True)
   if args.mode=='fallback':self.send_error(404);return
   if args.mode=='twitch-auth':b=twitch_worker_fixture+b
   if args.mode=='youtube':
    rewrite="const nativeFetch=globalThis.fetch.bind(globalThis);globalThis.fetch=(input,init)=>String(input).startsWith('https://www.googleapis.com/youtube/v3/')?nativeFetch(String(input).replace('https://www.googleapis.com',"+json.dumps(api_origin)+"),init):nativeFetch(input,init);\n"
    b=rewrite.encode()+b
   b=b"""const report=(kind)=>fetch('/probe',{method:'POST',body:JSON.stringify({kind})}).catch(()=>{});report('worker-start');const NativeSocket=globalThis.WebSocket;globalThis.WebSocket=class extends NativeSocket{constructor(...args){super(...args);report('worker-socket');}};\n"""+b
  self.send_response(200);self.send_header('Content-Type',self.guess_type(str(p)));self.end_headers();self.wfile.write(b)
with tempfile.TemporaryDirectory(prefix='overlay-obs-',dir='/dev/shm' if pathlib.Path('/dev/shm').is_dir() else None) as td:
 t=pathlib.Path(td);config=t/'config'/'obs-studio'; profile=config/'basic/profiles/Probe'; scenes=config/'basic/scenes'
 profile.mkdir(parents=True);scenes.mkdir(parents=True)
 (config/'user.ini').write_text('[General]\nFirstRun=true\nBrowserHWAccel='+str(args.hardware).lower()+'\nLastVersion=537001984\n[Basic]\nProfile=Probe\nProfileDir=Probe\nSceneCollection=Probe\nSceneCollectionFile=Probe\nConfigOnNewProfile=false\n[BasicWindow]\nPreviewEnabled=true\n')
 (config/'global.ini').write_text('[General]\nFirstRun=true\nBrowserHWAccel='+str(args.hardware).lower()+'\n[Video]\nRenderer=OpenGL\n')
 (profile/'basic.ini').write_text('[General]\nName=Probe\n[Video]\nBaseCX=640\nBaseCY=480\nOutputCX=640\nOutputCY=480\nFPSCommon=10\n[Audio]\nSampleRate=48000\nChannelSetup=Stereo\n')
 httpd=http.server.ThreadingHTTPServer(('127.0.0.1',5219 if args.mode=='native-discovery' else 0),Server);threading.Thread(target=httpd.serve_forever,daemon=True).start();port=httpd.server_address[1]
 app_origin=f'http://127.0.0.1:{port}'
 api=None
 if args.mode=='youtube':
  api=http.server.ThreadingHTTPServer(('127.0.0.1',0),YouTubeFixture);threading.Thread(target=api.serve_forever,daemon=True).start();api_origin=f'http://127.0.0.1:{api.server_address[1]}'
 def src(name,id,settings):
  return dict(name=name,id=id,versioned_id=id,uuid=str(uuid.uuid4()),prev_ver=537001984,settings=settings,enabled=True,volume=1.0,balance=.5,mixers=0,muted=True)
 sources=[src(n,'browser_source',dict(url=f"http://127.0.0.1:{port}/overlay-kit/chat.html?{'sharedChat=0&' if args.mode=='direct' else ''}source=twitch:{args.channel}&probe={n}",width=320,height=240,shutdown=False,shutdown_when_not_visible=False)) for n in ['A','B']]
 if args.mode=='danmaku':
  for source in sources:
   source['settings']['url']=app_origin+'/overlay-kit/chat.html?preview=1&live=0&layout=danmaku&danmakuSpeed=4&ttl=120&padding=6&font=18&size=24&max=40&messageOutline=2&messageBg=user-color&nameplate='+('floating' if source['name']=='B' else 'inline')+'&probe='+source['name']
 if args.mode=='recursion':
  for source in sources:
   source['settings']['url']=app_origin+'/overlay-kit/wall.html?preview=1&wallField=recursion&distance=70&wallTrailResolution=100&wallTrailHalfLife=0.5&wallTtl=60&probe='+source['name']+('&debug=1&live=0' if args.diagnostics else '')
 if args.mode=='youtube':
  sources[0]['settings']['url']=app_origin+'/overlay-kit/youtube-setup.html?probe=A'
  sources[1]['settings']['url']=app_origin+'/overlay-kit/events.html?source=youtube:'+YT_VIDEO+'&poll=1&probe=B'
 if args.mode=='twitch-auth':
  sources[0]['settings']['url']=app_origin+'/overlay-kit/twitch-setup.html?probe=A'
  sources[1]['settings']['url']=app_origin+'/overlay-kit/events.html?source=twitch:garden&poll=1&probe=B'
 native=None
 if args.mode=='native-discovery':
  fixture_log=(t/'native.log').open('w+')
  native=subprocess.Popen([str(args.native_fixture.resolve(strict=True)),'--serve-browser-fixture'],env={**os.environ,'QT_QPA_PLATFORM':'offscreen','C7_DISCOVERY_FIXTURE_PORT':'5220'},stdout=fixture_log,stderr=fixture_log)
  def stop_native():
   if native.poll() is None:
    native.terminate()
    try:native.wait(timeout=5)
    except subprocess.TimeoutExpired:native.kill();native.wait()
  atexit.register(stop_native)
  deadline=time.monotonic()+8
  while time.monotonic()<deadline:
   fixture_log.seek(0)
   if 'FIXTURE_READY 5220' in fixture_log.read():break
   assert native.poll() is None,'Native fixture exited'
   time.sleep(.05)
  else:raise AssertionError('Native fixture did not start')
  req=urllib.request.Request('http://127.0.0.1:5220/discover?channel=twitch%3Aroom&portable=1',headers={'Origin':app_origin})
  with urllib.request.urlopen(req,timeout=3) as r:grant=json.load(r)
  sources[0]['settings']['url']=app_origin+'/overlay-kit/chat.html?source=twitch:room&probe=A'
 if args.mode in ('portable','native-discovery'):
  template=(ROOT/'portable-overlay.html').read_text()
  for source in sources[1:] if args.mode=='native-discovery' else sources:
   name=source['name']
   inject="""<script>
const report=(kind,extra={})=>fetch(PROBE,{method:'POST',body:JSON.stringify({kind,source:NAME,...extra})}).catch(()=>{});
report('page',{ua:navigator.userAgent,origin:location.origin});
window.addEventListener('error',e=>report('page-error',{message:e.message}));
const ws=window.WebSocket;window.WebSocket=class extends ws{constructor(...args){super(...args);report('page-socket',{provider:String(args[0]).includes('twitch')?'twitch':'other'});}};
const seen=new Set();setInterval(()=>{for(const el of document.querySelectorAll('.overlay-chat-message[data-message-id]')){const id=el.getAttribute('data-message-id');if(!seen.has(id)){seen.add(id);report('chat',{id});}}},300);
</script>""".replace('PROBE',json.dumps(f'http://127.0.0.1:{port}/probe')).replace('NAME',json.dumps(name))
   query=f'source={args.platform}:{args.channel}'
   if args.mode=='native-discovery':
    query=urllib.parse.urlencode([('source','twitch:room'),('chatProvider','chatterino'),('nativeLocal',json.dumps(dict(channel=grant['channel'],endpoint=grant['endpoint'])))])
   file=t/(name+'.html');file.write_text(template.replace('<head>','<head>'+inject,1).replace('data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"',f'data-view="chat" data-portable-query="{html.escape(query,quote=True)}"'))
   source['settings'].pop('url');source['settings'].update(is_local_file=True,local_file=str(file))
 items=[dict(name=s['name'],source_uuid=s['uuid'],visible=True,locked=False,rot=0,align=5,bounds_type=0,bounds_align=0,pos=dict(x=i*320,y=0),scale=dict(x=1,y=1),bounds=dict(x=0,y=0),id=i+1) for i,s in enumerate(sources)]
 scene=src('Probe','scene',dict(items=items,id_counter=2));scene['canvas_uuid']='6c69626f-6273-4c00-9d88-c5136d61696e';sources.append(scene)
 (scenes/'Probe.json').write_text(json.dumps(dict(name='Probe',sources=sources,groups=[],scene_order=[dict(name='Probe')],current_scene='Probe',current_program_scene='Probe',current_transition='Fade',transition_duration=300,transitions=[],quick_transitions=[],saved_projectors=[],resolution=dict(x=640,y=480),migration_resolution=dict(x=640,y=480),version=2,canvases=[])))
 env=os.environ.copy()
 env.update(HOME=str(t),XDG_CONFIG_HOME=str(t/'config'),XDG_DATA_HOME=str(t/'data'),XDG_CACHE_HOME=str(t/'cache'),LIBGL_ALWAYS_SOFTWARE='1',QT_QPA_PLATFORM='xcb',LP_NUM_THREADS='2')
 env.pop('OBS_WEBSOCKET_PORT',None)
 with (t/'obs.log').open('w+') as log:
  p=subprocess.Popen(['xvfb-run','-a','-s','-screen 0 1024x768x24','obs','--multi','--safe-mode','--disable-shutdown-check','--no-updater','--disable-missing-files-check','--collection','Probe','--profile','Probe','--scene','Probe'],env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
  try:
   a=set();b=set();until=time.monotonic()+args.timeout
   while time.monotonic()<until and p.poll() is None:
    a={e['id'] for e in events if e.get('kind')=='chat' and e.get('source')=='A'};b={e['id'] for e in events if e.get('kind')=='chat' and e.get('source')=='B'}
    if args.mode in ('youtube','twitch-auth'):
     if {e.get('source') for e in events if e.get('kind')=='poll'}=={'A','B'}:break
    elif args.mode=='danmaku':
     if {e.get('source') for e in events if e.get('kind')=='danmaku-finished'}=={'A','B'}:break
    elif args.mode=='recursion':
     if {e.get('source') for e in events if e.get('kind')=='recursion-disabled'}=={'A','B'}:break
    elif a&b:break
    time.sleep(.5)
   counts={k:sum(e['kind']==k for e in events) for k in {e['kind'] for e in events}}
   print('RESULT',json.dumps(dict(common=len(a&b),kinds=counts,exit=p.poll(),mode=args.mode,hardware=args.hardware)),flush=True)
   try:
    assert p.poll() is None,'OBS exited before verification'
    if args.mode=='danmaku':
     results=[e for e in events if e.get('kind')=='danmaku-finished']
     assert {e.get('source') for e in results}=={'A','B'},results
     assert all(e['moves']>5 and e['visible']>0 and e['queued']>0 and e['collisions']==0 and e['escaped']==0 and e['departed'] and e['artwork'] and e['rows']>0 for e in results),results
     assert counts.get('page-error',0)==0 and counts.get('page-socket',0)==0
     print('PASS: native OBS CEF Danmaku movement, lane isolation, emotes, departure and live layout switch',flush=True)
    elif args.mode=='recursion':
     assert {e.get('source') for e in events if e.get('kind')=='recursion'}=={'A','B'}
     assert {e.get('source') for e in events if e.get('kind')=='recursion-disabled' and e.get('heads')==3}=={'A','B'}
     assert counts.get('page-error',0)==0
     if args.diagnostics:
      assert {e.get('source') for e in events if e.get('kind')=='diagnostics' and '3 active' in e.get('text','') and 'p95' in e.get('text','')}=={'A','B'}
     print('PASS: native OBS CEF two recursive walls, real texture pixels, moving heads and disable cleanup',flush=True)
    elif args.mode=='youtube':
     assert {e.get('source') for e in events if e.get('kind')=='poll'}=={'A','B'},'Both native sources must render the current poll'
     assert all(e.get('saved') for e in events if e.get('kind') in ('setup-saved','poll')),'Credential not shared in CEF storage'
     assert counts.get('setup-saved')==1 and counts.get('page-error',0)==0
     assert counts.get('worker-start')==1,'Expected one worker'
     assert sum(r['path'].endswith('/videos') for r in api_requests)==1,'Expected one video lookup'
     assert sum(r['path'].endswith('/liveChat/messages') for r in api_requests)==1,'Expected one poll'
     assert all(r['correct'] and not r['hasKey'] and r['origin']==app_origin and r['referer']==app_origin+'/' for r in api_requests),api_requests
     print('PASS: native OBS setup navigation, shared key storage, one cross-origin polling cursor and two rendered polls',flush=True)
     forget_allowed=True
     until=time.monotonic()+10
     while time.monotonic()<until and p.poll() is None:
      if {e.get('source') for e in events if e.get('kind')=='poll-removed'}=={'A','B'} and any(e.get('kind')=='setup-forgot' and e.get('removed') for e in events):break
      time.sleep(.2)
     assert {e.get('source') for e in events if e.get('kind')=='poll-removed'}=={'A','B'},'Both overlays must remove stale poll on forget'
     assert any(e.get('kind')=='setup-forgot' and e.get('removed') for e in events),'Key must be removed'
     before=len(api_requests);time.sleep(11)
     assert p.poll() is None and len(api_requests)==before,'Polling continued after key removal or OBS exited'
     assert not any(e.get('kind')=='page-error' for e in events)
     print('PASS: native OBS Forget key clears both overlays and stops polling beyond next provider interval',flush=True)
    elif args.mode=='twitch-auth':
     assert {e.get('source') for e in events if e.get('kind')=='poll'}=={'A','B'},'Both sources must render authenticated poll'
     assert oauth_requests==[True]
     assert any(e.get('kind')=='setup-saved' and e.get('saved') and e.get('scrubbed') for e in events)
     assert counts.get('worker-start')==1 and counts.get('page-error',0)==0
     assert sum(r['auth'] and r['action']=='open' for r in twitch_sockets)==1
     subs=[r['subscription'] for r in twitch_requests if 'subscription' in r]
     assert subs and all(r['condition']['broadcaster_user_id']=='10' for r in subs)
     assert all(r['correct'] and not r['leak'] for r in twitch_requests)
     print('PASS: native OBS Twitch fixture redirect, shared account storage, one authenticated socket, two rendered polls',flush=True)
     forget_allowed=True
     until=time.monotonic()+10
     while time.monotonic()<until and p.poll() is None:
      if {e.get('source') for e in events if e.get('kind')=='poll-removed'}=={'A','B'} and any(e.get('kind')=='setup-forgot' and e.get('removed') for e in events):break
      time.sleep(.2)
     assert {e.get('source') for e in events if e.get('kind')=='poll-removed'}=={'A','B'}
     assert any(e.get('kind')=='setup-forgot' and e.get('removed') for e in events)
     until=time.monotonic()+5
     while time.monotonic()<until and not any(not r['auth'] and r['action']=='open' for r in twitch_sockets):time.sleep(.1)
     assert sum(r['auth'] and r['action']=='close' for r in twitch_sockets)==1
     assert sum(not r['auth'] and r['action']=='open' for r in twitch_sockets)==1,'Anonymous fallback must use one shared socket'
     assert sum(r['auth'] and r['action']=='open' for r in twitch_sockets)==1,'Unexpected second authenticated socket'
     assert sum(r['path'].endswith('/revoke') and r['correct'] for r in twitch_requests)==1
     assert not any(e.get('kind')=='page-error' for e in events)
     print('PASS: native OBS sign-out clears both widgets and closes authenticated socket, revocation fixture accepted, one anonymous fallback socket',flush=True)
    else:
     assert a&b,'No common real chat message rendered'
    if args.mode not in ('youtube','twitch-auth','recursion','danmaku'):
     assert counts.get('page')==2,'Expected two independent browser sources'
     assert counts.get('page-error',0)==0,'Uncaught browser source error'
     if args.mode=='shared':
      assert counts.get('worker-start')==1 and counts.get('worker-socket')==1,'Expected one worker and provider socket'
      assert counts.get('page-socket',0)==0,'Unexpected direct provider socket'
     elif args.mode=='native-discovery':
      assert counts.get('worker-start',0)==0 and counts.get('worker-load',0)==0,'Unexpected worker start'
      assert counts.get('page-socket',0)==0,'Unexpected direct provider socket'
      assert all(i.startswith('twitch:room:') for i in a&b)
      print('PASS: actual OBS CEF ordinary browser URL auto discovery and paired Local File share native event IDs',flush=True)
     else:
      assert counts.get('worker-start',0)==0,'Unexpected worker start'
      assert counts.get('page-socket',0)==2,'Expected two direct provider sockets'
      if args.mode=='fallback':assert counts.get('worker-load',0)>0,'No worker startup attempt'
     print('PASS: native OBS CEF '+args.mode+' live chat',flush=True)
   except AssertionError:
    log.seek(0);print('OBS LOG TAIL\n'+''.join(log.readlines()[-55:]),flush=True)
    raise
  finally:
   if p.poll() is None:
    os.killpg(p.pid,signal.SIGTERM)
    try:p.wait(timeout=5)
    except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL);p.wait()
   httpd.shutdown()
   if api:api.shutdown()
   if native:stop_native()
