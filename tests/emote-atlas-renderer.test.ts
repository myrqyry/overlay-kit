// @vitest-environment jsdom
import {describe,it,expect,vi} from 'vitest';
import {createEmoteAtlasRenderer,parseEmoteAtlas} from '../src/emote-atlas-renderer';
import {createEmoteWall} from '../src/views';
import type {EmoteArtwork,DisplayMessage} from '../src/chatbus';

const manifest={version:1,sourceSha256:'a'.repeat(64),sourceFormat:'PNG',sourceFrames:3,halfFrames:false,loop:0,image:'atlas.png',width:36,height:12,frameWidth:10,frameHeight:10,durationMs:340,frames:[{x:1,y:1,durationMs:40},{x:13,y:1,durationMs:210},{x:25,y:1,durationMs:90}]};
const art:EmoteArtwork={id:'25',provider:'twitch',code:'Kappa',url:'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0',overlays:[],modifiers:[]};
function setup(raw:unknown=manifest){
 const image=document.createElement('img');image.src='/atlas.png';
 Object.defineProperties(image,{complete:{value:true},naturalWidth:{value:36},naturalHeight:{value:12}});
 let time=0,next=0;
 const pending=new Map<number,FrameRequestCallback>();
 const clock={now:()=>time,request:(fn:FrameRequestCallback)=>{pending.set(++next,fn);return next;},cancel:(id:number)=>{pending.delete(id);}};
 const renderer=createEmoteAtlasRenderer({document,assets:[{sourceUrl:art.url,manifest:raw,image}],clock});
 return {renderer,pending,tick(t:number){time=t;const callbacks=[...pending.values()];pending.clear();callbacks.forEach(fn=>fn(t));}};
}
const message=(id:string,emote=art):DisplayMessage=>({id,timestamp:1,user:{name:'test',badges:[]},parts:[{type:'emote',emote}]});
describe('prepared emote atlas rendering',()=>{
 it('validates geometry, timing, frame count and source metadata without trusting arbitrary CSS or URLs',()=>{
  expect(parseEmoteAtlas(manifest)?.durationMs).toBe(340);
  for(const bad of [{...manifest,width:4097},{...manifest,durationMs:339},{...manifest,sourceFrames:4},{...manifest,image:'https://remote.invalid/img.png'},{...manifest,frames:[...manifest.frames,{x:35,y:1,durationMs:10}]},{...manifest,frames:[manifest.frames[0],manifest.frames[0],manifest.frames[2]]}]){
   expect(parseEmoteAtlas(bad)).toBeUndefined();
  }
 });
 it('uses one clock, advances variable durations, and releases all wall-owned subscriptions on moderation',()=>{
  const {renderer,pending,tick}=setup();
  const root=document.createElement('div');
  const wall=createEmoteWall(root,{motion:'still',size:40,renderArtwork:renderer.renderArtwork});
  wall.receive(message('one'));wall.receive(message('two'));
  const sprites=()=>Array.from(root.querySelectorAll<HTMLElement>('[data-emote-atlas]'));
  expect(sprites()).toHaveLength(2);expect(pending.size).toBe(1);
  expect(sprites()[0]?.style.backgroundSize).toBe('144px 48px');
  expect(sprites()[0]?.style.backgroundPosition).toBe('-4px -4px');
  tick(39);expect(sprites()[0]?.dataset.atlasFrame).toBe('0');
  tick(40);expect(sprites().map(e=>e.dataset.atlasFrame)).toEqual(['1','1']);
  tick(250);expect(sprites()[0]?.dataset.atlasFrame).toBe('2');
  tick(340);expect(sprites()[0]?.dataset.atlasFrame).toBe('0');
  wall.removeMessage('one');expect(pending.size).toBe(1);
  wall.removeMessage('two');expect(pending.size).toBe(0);
  wall.dispose();renderer.dispose();
 });
 it('leaves unsupported, layered, missing and mismatched artwork on the ordinary renderer',()=>{
  const {renderer,pending}=setup();
  for(const item of [{...art,url:'https://example.com/different.gif'},{...art,overlays:[{code:'Hat',url:'/hat.png'}]},{...art,modifiers:[{code:'Flip',flags:2}]},{...art,animated:false},{...art,provider:'twitch-gif'}]){
   const r=renderer.renderArtwork(item,40);expect(r.element.querySelector('img')).not.toBeNull();expect(r.element.dataset.emoteAtlas).toBeUndefined();
  }
  expect(pending.size).toBe(0);renderer.dispose();
 });
 it('holds the last frame after a finite APNG animation, with no clock left running',()=>{
  const {renderer,pending,tick}=setup({...manifest,loop:2});
  const mounted=renderer.renderArtwork(art,40);
  tick(679);expect(mounted.element.dataset.atlasFrame).toBe('2');
  tick(680);expect(mounted.element.dataset.atlasFrame).toBe('2');expect(pending.size).toBe(0);
  mounted.dispose?.();renderer.dispose();
 });
});
