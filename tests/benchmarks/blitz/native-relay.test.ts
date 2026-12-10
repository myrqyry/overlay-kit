import {describe,it,expect} from 'vitest';
import {decodeRelayPacket,parseRelayScopes} from './native-relay';
describe('native relay trust boundary',()=>{
 const packet=(event:unknown)=>JSON.stringify({type:'event',event});
 const message={id:'twitch:room:id',sourceId:'twitch:room',timestamp:1,user:{name:'<x>',badges:[]},parts:[{type:'text',text:'<script>'}]};
 it('accepts only canonical bounded source selection',()=>{
  expect(parseRelayScopes('twitch:room, kick:room')).toEqual(['twitch:room','kick:room']);
  for(const input of ['', 'http://host', 'twitch:Room','twitch:room,twitch:room','unknown:room','youtube:a','twitch:room:extra'])expect(()=>parseRelayScopes(input)).toThrow();
 });
 it('projects a bounded display subset without arbitrary HTML, paint or media',()=>{
  const result=decodeRelayPacket(packet({type:'message',message:{...message,html:'<iframe>',user:{...message.user,namePaint:{id:'bad'}}}}));
  expect(result).toEqual({kind:'event',event:{type:'message',message}});
  expect(decodeRelayPacket(packet({type:'message',message:{...message,parts:[{type:'emote',emote:{id:'e',code:'E',url:'https://example.invalid/e',overlays:[{}]}}]}}))).toMatchObject({kind:'event',event:{message:{parts:[{type:'emote',emote:{overlays:[],modifiers:[]}}]}}});
 });
 it('rejects malformed moderation and malformed message payloads rather than silently skipping',()=>{
  for(const event of [{type:'delete',messageId:1},{type:'user-clear',sourceId:'twitch:room'},{type:'clear',sourceId:null},{type:'identity',messageId:'x',badges:[null]},{type:'message',message:{...message,user:null}},{type:'message',message:{...message,parts:[{type:'unknown'}]}}]){
   expect(()=>decodeRelayPacket(packet(event))).toThrow();
  }
  expect(()=>decodeRelayPacket('x'.repeat(1024*1024+1))).toThrow();
  expect(decodeRelayPacket(JSON.stringify({type:'heartbeat',version:1}))).toEqual({kind:'heartbeat'});
  expect(decodeRelayPacket(packet({type:'clear',sourceId:'kick:room'}))).toEqual({kind:'event',event:{type:'clear',sourceId:'kick:room'}});
 });
});

describe('native relay shared artwork filter',()=>{
 const packet=(emote:object,bits?:number)=>JSON.stringify({type:'event',event:{type:'message',message:{id:'twitch:room:a',sourceId:'twitch:room',timestamp:1,user:{name:'viewer',badges:[]},parts:[{type:'emote',emote:{id:'e',code:'E',url:'https://static-cdn.jtvnw.net/emoticons/v2/25/static/dark/1.0',overlays:[],modifiers:[],...emote},...(bits===undefined?{}:{bits})}]}}});
 const part=(emote:object,mode:'off'|'flagged'|'static-only',bits?:number)=>{
  const result=decodeRelayPacket(packet(emote,bits),mode);
  if(result.kind!=='event'||result.event.type!=='message')throw Error('expected message');
  return result.event.message.parts[0];
 };
 it('filters composition before discarding unsupported overlay and modifier layers',()=>{
  expect(part({content:{sexual:true}},'flagged')).toEqual({type:'text',text:'[emote hidden]'});
  expect(part({overlays:[{content:{epilepsy:true}}]},'flagged',25)).toEqual({type:'text',text:'[25 bits]'});
  expect(part({modifiers:[{content:{edgy:true}}]},'flagged')).toEqual({type:'text',text:'[emote hidden]'});
  expect(part({content:{sexual:true}},'off')).toMatchObject({type:'emote'});
 });
 it('does not mistake missing animation metadata for known static, including unsupported layers',()=>{
  expect(part({},'static-only')).toEqual({type:'text',text:'[emote hidden]'});
  expect(part({animated:true},'static-only')).toEqual({type:'text',text:'[emote hidden]'});
  expect(part({animated:false,overlays:[{}]},'static-only')).toEqual({type:'text',text:'[emote hidden]'});
  expect(part({animated:false,modifiers:[{flags:2048}]},'static-only')).toEqual({type:'text',text:'[emote hidden]'});
  expect(part({animated:false,overlays:[{animated:false}],modifiers:[{flags:0}]},'static-only')).toMatchObject({type:'emote',emote:{overlays:[],modifiers:[]}});
  expect(part({},'flagged')).toMatchObject({type:'emote'});
 });
 it('rejects malformed layer lists instead of silently ignoring the policy evidence',()=>{
  expect(()=>part({overlays:'bad'},'flagged')).toThrow();
  expect(()=>part({modifiers:[null]},'static-only')).toThrow();
  expect(()=>part({animated:false,modifiers:[{flags:'2048'}]},'static-only')).toThrow();
 });
});
