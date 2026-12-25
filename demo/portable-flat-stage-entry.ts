import {createFlatStage} from './flat-stage';
import {readPortableStage,portableStageTransportQuery} from '../src/portable-stage';
import {bindProductionMorph} from '../src/production-morph';
import {bindSynapseLight} from '../src/synapse-browser';
import '../src/synapse-browser.css';
import type {BrowserCapability} from '../src/browser-live-client';
const root=document.getElementById('stage-root')!;
let stage:ReturnType<typeof createFlatStage>|undefined;
const disposeMorph=bindProductionMorph(root);
try{
 const manifest=readPortableStage(JSON.parse(document.getElementById('portable-stage')!.textContent!));
 const query=manifest&&portableStageTransportQuery(manifest);
 if(!manifest||query===null)throw Error('Invalid portable stage manifest or transport');
 const capability:BrowserCapability={mode:'browser',platform:'twitch',platforms:['twitch','kick','youtube','tiktok'],channel:null};
 stage=createFlatStage(root,{version:1,layers:manifest.layers},{capability,query});
 stage.reconcile();
 root.dataset.portableStage=manifest.format;root.dataset.compositor='flat';
}catch(error){stage?.dispose();root.replaceChildren();root.dataset.compositor='unavailable';console.error('Portable flat stage could not start',error);}
window.addEventListener('pagehide',()=>{stage?.dispose();disposeMorph();},{once:true});

if(window===window.top){const target=document.getElementById('stage-root');if(target)window.addEventListener('pagehide',bindSynapseLight(target),{once:true});}
