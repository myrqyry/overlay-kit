import {createFlatStage,flatStageEligible} from './flat-stage';
import {readStageSnapshot,browserFlatStageQuery} from '../src/stage-source';
import {stageSyncTarget,subscribeStageLayout} from '../src/stage-live-layout';
import {connectLiveSource} from '../src/live-client';
import {getPreferredLiveCapability} from '../src/browser-live-client';
import {bindProductionMorph} from '../src/production-morph';
import {bindSynapseLight} from '../src/synapse-browser';
import '../src/synapse-browser.css';
const root=document.getElementById('stage-root')!;
let epoch=0,stage:ReturnType<typeof createFlatStage>|undefined,subscription:{dispose():void}|undefined;
function clear(){epoch++;subscription?.dispose();subscription=undefined;stage?.dispose();stage=undefined;root.replaceChildren();}
async function mount(){
 clear();const token=epoch,url=new URL(location.href),snapshot=readStageSnapshot(url.hash);
 root.dataset.compositor='unavailable';
 if(!snapshot)return;
 const capability=await getPreferredLiveCapability();
 if(token!==epoch||!capability)return;
 const query=capability.mode==='browser'&&!capability.nativeBridge?browserFlatStageQuery(url,snapshot):null;
 if(capability.mode==='browser'?query===null:capability.mode!=='local'||!flatStageEligible(url,snapshot))return;
 const target=stageSyncTarget(url),content=!!target&&url.searchParams.get('layoutContent')==='1';
 stage=createFlatStage(root,snapshot,capability.mode==='browser'?{capability,query:query!}:receive=>connectLiveSource(value=>receive({type:'event',value}),value=>receive({type:'status',value}),value=>receive({type:'signal',value}),{endpoint:capability.websocketPath}));
 try{stage.reconcile();root.dataset.compositor='flat';}
 catch(error){clear();console.error('Flat stage mount failed',error);return;}
 let revision:string|undefined;
 if(target)subscription=subscribeStageLayout(target,saved=>{
  if(token!==epoch)return;
  const animate=revision!==undefined&&revision!==saved.revision;revision=saved.revision;
  try{stage?.reconcile(saved,content,animate);}catch(error){clear();root.dataset.compositor='unavailable';console.error('Flat stage reconciliation failed',error);}
 });
}
window.addEventListener('hashchange',()=>void mount());
const disposeMorph=bindProductionMorph(root);
window.addEventListener('pagehide',()=>{clear();disposeMorph();},{once:true});
void mount();

if(window===window.top){const target=document.getElementById('stage-root');if(target)window.addEventListener('pagehide',bindSynapseLight(target),{once:true});}
