import {expect,it,vi} from 'vitest';
import {createFlatStage,flatStageEligible} from '../demo/flat-stage';
import {createStageSnapshot} from '../src/stage-source';
import {restoreStageLayout} from '../src/stage-layout';
import type {SharedPacket} from '../src/shared-browser-transport';
import {sampleMessage} from '../demo/sample';
const base='http://127.0.0.1:3000/stage.html';
const snapshot=createStageSnapshot(base,[{view:'wall',url:'wall.html?motion=still'},{view:'chat',url:'chat.html?font=20'},{view:'avatars',url:'avatars.html',enabled:false}]);
it('restricts the candidate to local relay sources',()=>{
 expect(flatStageEligible(new URL(base),snapshot)).toBe(true);
 expect(flatStageEligible(new URL('https://example.com/stage.html'),snapshot)).toBe(false);
 expect(flatStageEligible(new URL(base),{...snapshot,layers:[{...snapshot.layers[0]!,query:'live=0'}]})).toBe(false);
 expect(flatStageEligible(new URL(base+'?rehearsal=1'),snapshot)).toBe(false);
});
it('reconciles retained roots, independent surfaces, and closes the shared relay',async()=>{
 const root=document.createElement('div');document.body.append(root);
 let send:(packet:SharedPacket)=>void=()=>{};const close=vi.fn();
 const open=vi.fn((receive:(packet:SharedPacket)=>void)=>{send=receive;return {dispose:close};});
 const stage=createFlatStage(root,snapshot,open);
 try{
  stage.reconcile();
  expect(open).toHaveBeenCalledTimes(1);
  const chat=root.querySelector<HTMLElement>('[data-view=chat] .stage-layer-root')!;
  const msg={...sampleMessage(0),id:'flat',sourceId:'twitch:garden'};
  send({type:'event',value:{type:'message',message:msg}});
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const row=chat.querySelector('.overlay-chat-message');expect(row).toBeTruthy();
  const geometry=restoreStageLayout(null);
  stage.reconcile({name:'main',format:'landscape',revision:'1',geometry,presentation:{enabled:['chat'],appearance:{chat:'font=36&chatCrispKey=1',wall:'',avatars:'',events:''}}},true);
  expect(root.querySelectorAll('.stage-layer-surface')).toHaveLength(1);
  expect(root.querySelector('[data-view=chat] .stage-layer-root')).toBe(chat);
  expect(chat.querySelector('.overlay-chat-message')).toBe(row);
  expect(chat.parentElement?.dataset.crispKey).toBe('true');
  expect(document.body.dataset.crispKey).toBeUndefined();
  expect(close).not.toHaveBeenCalled();
  stage.dispose();stage.dispose();expect(close).toHaveBeenCalledTimes(1);
  expect(root.children).toHaveLength(0);
 }finally{stage.dispose();root.remove();}
});
