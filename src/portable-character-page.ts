import {connectLiveSource,getLiveCapability} from './live-client'
import {createPortableReactionGate,resolveReaction,type Reaction,type Choice} from './portable-character-reactions'
const frame=document.querySelector<HTMLIFrameElement>('#rig')!
const panel=document.querySelector<HTMLElement>('#panel')!
const status=document.querySelector<HTMLElement>('#status')!
const relayStatus=document.querySelector<HTMLElement>('#relay-status')!
const file=document.querySelector<HTMLInputElement>('#file')!
const url=document.querySelector<HTMLInputElement>('#url')!
const params=new URLSearchParams(location.search)
const clean=params.get('clean')==='1'
panel.hidden=clean
let ready=false,loaded=false,disposed=false,clips:Choice[]=[],expressions:Choice[]=[],token=0
let pending:Uint8Array|null=null,abort:AbortController|null=null,generation=0
let timer:ReturnType<typeof setTimeout>|null=null
let connection:ReturnType<typeof connectLiveSource>|null=null
const gate=createPortableReactionGate()
const send=(data:object,transfer:Transferable[]=[])=>frame.contentWindow?.postMessage(data,location.origin,transfer)
const show=(text:string)=>{status.textContent=text;document.body.dataset.status=text}
function reset(){
 if(timer!==null)clearTimeout(timer);timer=null
 if(loaded)send({type:'p2l:cue',motion:null,expression:null,mouth:0,gaze:[0,0]})
}
function react(kind:Reaction|null){
 if(!kind||!loaded||disposed||document.hidden)return
 reset()
 const cue=resolveReaction(kind,clips,expressions)
 if(!cue.motion&&!cue.expression)return
 send({type:'p2l:cue',...cue,motionToken:++token})
 gate.hold(cue.durationMs)
 timer=setTimeout(()=>{timer=null;reset()},cue.durationMs)
}
function transfer(){
 if(!ready||!pending)return
 reset();loaded=false
 const bytes=pending;pending=null
 send({type:'p2l:model',bytes:bytes.buffer},[bytes.buffer as ArrayBuffer])
}
async function load(read:(signal:AbortSignal)=>Promise<Uint8Array>){
 const id=++generation;abort?.abort();const controller=new AbortController();abort=controller
 pending=null
 try{
  const bytes=await read(controller.signal)
  if(disposed||id!==generation)return
  if(bytes.length<32||bytes.length>64*1024*1024||![80,50,76,82,84,0,0,0].every((v,i)=>bytes[i]===v))throw Error('Choose a valid local .p2lrt (64 MiB maximum)')
  pending=bytes;transfer()
 }catch(e){if(!disposed&&id===generation)show(String(e))}
}
function loadUrl(value:string){
 void load(async signal=>{
  const target=new URL(value,location.href)
  if(target.origin!==location.origin||!['http:','https:'].includes(target.protocol)||target.username||target.password||!target.pathname.toLowerCase().endsWith('.p2lrt'))throw Error('Use a same-origin .p2lrt URL')
  const response=await fetch(target,{signal,redirect:'error',credentials:'same-origin'})
  if(!response.ok||!response.body)throw Error('Model unavailable')
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let n=0
  try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>64*1024*1024)throw Error('Model exceeds 64 MiB');chunks.push(value)}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}return bytes
 })
}
const receive=(e:MessageEvent)=>{
 if(disposed||e.origin!==location.origin||e.source!==frame.contentWindow)return
 if(e.data?.type==='p2l:ready'){ready=true;transfer()}
 if(e.data?.type==='p2l:loaded'){loaded=true;clips=e.data.clips;expressions=e.data.expressions;show('Character ready')}
 if(e.data?.type==='p2l:status'&&!String(e.data.text).startsWith('Ready')){loaded=false;show(String(e.data.text))}
}
window.addEventListener('message',receive)
const visibility=()=>{if(document.hidden)reset();send({type:'p2l:visibility',visible:!document.hidden})}
document.addEventListener('visibilitychange',visibility)
file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)void load(async()=>{if(f.size>64*1024*1024)throw Error('Model exceeds 64 MiB');return new Uint8Array(await f.arrayBuffer())})}
document.querySelector<HTMLButtonElement>('#load')!.onclick=()=>loadUrl(url.value)
frame.src='./vendor/psd2live-player/player.html?embed=1&performance=1&clean=1'
if(params.has('model')){url.value=params.get('model')!;loadUrl(url.value)}
void getLiveCapability().then(cap=>{
 if(disposed)return
 if(cap?.mode!=='local'){document.body.dataset.relay='unavailable';relayStatus.textContent='Local relay unavailable; character playback remains local.';return}
 connection=connectLiveSource(e=>{
  if(e.type==='clear'){reset();return}
  if(loaded&&!document.hidden)react(gate.message(e))
 },s=>{document.body.dataset.relay=s.state;relayStatus.textContent='Local relay: '+s.state;if(!['connected','connecting'].includes(s.state))reset()},s=>{
  if(loaded&&!document.hidden)react(gate.signal(s))
 })
})
window.addEventListener('pagehide',()=>{
 disposed=true;generation++;abort?.abort();reset();connection?.dispose();connection=null
 window.removeEventListener('message',receive);document.removeEventListener('visibilitychange',visibility)
 frame.remove()
},{once:true})
