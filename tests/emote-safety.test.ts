import {expect,it} from 'vitest';
import {fromChatbus,type DisplayMessage} from '../src/chatbus';
import {filterEmoteArtwork} from '../src/emote-safety';
import {normalizeOptions,readOptions,writeOptions,optionsForEditor} from '../src/options';
import {createPreviewAssetLibrary} from '../src/preview-asset-cache';

const emote=(id:string,extra:Record<string,unknown>={})=>({id,code:id,url:'https://example.test/'+id+'.webp',animated:false,...extra});
const fixture=()=>fromChatbus({id:'m',timestamp:1,user:{username:'viewer'},fragments:[
 {type:'text',text:'hello '},
 {type:'emote',text:'safe',emote:emote('safe',{content:{listed:true,twitchDisallowed:false}})},
 {type:'emote',text:'flagged',emote:emote('flagged',{content:{sexual:true}})},
 {type:'emote',text:'composite',emote:emote('composite'),overlays:[emote('flash',{content:{epilepsy:true}})]},
 {type:'emote',text:'modified',emote:emote('modified'),modifiers:[emote('edgy',{content:{edgy:true},modifierFlags:2})]},
 {type:'emote',text:'motion',emote:emote('motion'),modifiers:[emote('shake',{modifierFlags:8192})]},
 {type:'emote',text:'unknown',emote:emote('unknown',{animated:undefined})},
 {type:'cheermote',text:'cheer',bits:100,emote:emote('cheer',{animated:true})},
 {type:'media',text:'gif',url:'https://media.giphy.com/test.gif',mediaType:'gif'},
]});
const ids=(m:DisplayMessage)=>m.parts.flatMap(p=>p.type==='emote'?[p.emote.id]:[]);
it('preserves typed metadata for the full composed artwork and leaves defaults unchanged',()=>{
 const m=fixture();
 const composite=m.parts[3];
 expect(m.parts[1]).toMatchObject({type:'emote',emote:{content:{listed:true,twitchDisallowed:false}}});
 expect(composite).toMatchObject({type:'emote',emote:{overlays:[{content:{epilepsy:true},animated:false}]}});
 expect(m.parts[4]).toMatchObject({type:'emote',emote:{modifiers:[{content:{edgy:true}}]}});
 expect(filterEmoteArtwork(m,'off')).toBe(m);
 const filtered=filterEmoteArtwork(m,'flagged');
 expect(ids(filtered)).toEqual(['safe','motion','unknown','cheer']);
 expect(ids(m)).toHaveLength(7);
 expect(filtered.id).toBe(m.id);
 expect(filtered.parts.filter(p=>p.type==='text').map(p=>p.text)).toEqual(['hello ','[emote hidden]','[emote hidden]','[emote hidden]']);
});
it('known-static mode rejects unknown and animated art, media and animated modifiers, retaining paid value as text',()=>{
 const m=filterEmoteArtwork(fixture(),'static-only');
 expect(ids(m)).toEqual(['safe']);
 expect(m.parts).toContainEqual({type:'text',text:'[100 bits]'});
 expect(m.parts).toContainEqual({type:'text',text:'[media hidden]'});
});
it('round trips independently for each view without changing legacy defaults',()=>{
 const value=normalizeOptions({chatEmoteSafety:'flagged',wallEmoteSafety:'static-only',avatarEmoteSafety:'flagged'});
 for(const [view,key,mode] of [['chat','chatEmoteSafety','flagged'],['wall','wallEmoteSafety','static-only'],['avatars','avatarEmoteSafety','flagged']] as const){
  expect(readOptions(writeOptions(value,view),view)[key]).toBe(mode);
  expect(optionsForEditor(view,false).some(def=>def.key===key)).toBe(true);
  expect(readOptions('',view)[key]).toBe('off');
 }
 expect(readOptions(writeOptions(value,'chat'),'wall').wallEmoteSafety).toBe('off');
});
it('never caches flagged composite art and retains explicit static metadata through preview storage',()=>{
 const storage=localStorage;storage.clear();
 try{
  const lib=createPreviewAssetLibrary({storage});
  lib.observe({type:'message',message:{...fixture(),parts:[fixture().parts[3]!,fixture().parts[1]!]}});
  const art=createPreviewAssetLibrary({storage}).profiles().flatMap(p=>p.emotes);
  expect(art.map(e=>e.id)).toEqual(['safe']);
  expect(art[0]?.animated).toBe(false);
 }finally{storage.clear();}
});
