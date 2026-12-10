import {describe,expect,it,vi,afterEach} from 'vitest';
import {readChatterinoEndpoint,connectChatterinoSource,projectChatterinoEvent} from '../src/chatterino-source';
import {getPreferredLiveCapability,connectPreferredSource} from '../src/browser-live-client';
import {createEmoteArtwork} from '../src/renderers';

const endpoint='http://127.0.0.1:5220/events?token='+'a'.repeat(64);
const fragment='#chatterino='+encodeURIComponent(endpoint);
const selection={platform:'twitch' as const,channel:'room'};
const message={type:'message',platform:'twitch',channelName:'room',origin:'live',timestamp:1,id:'m1',
 message:{id:'m1',platform:'twitch',channelName:'room',timestamp:1,user:{platform:'twitch',username:'viewer',displayName:'Viewer'},
 text:'Hi Cat Hat',fragments:[{type:'text',text:'Hi '},{type:'emote',text:'Cat Hat',
 emote:{id:'cat',code:'Cat',url:'https://cdn.7tv.app/emote/cat/1x.webp',provider:'7tv',zeroWidth:false},
 overlays:[{id:'hat',code:'Hat',url:'https://cdn.7tv.app/emote/hat/1x.webp',provider:'7tv',zeroWidth:true}],modifiers:[]}]},
};
afterEach(()=>vi.unstubAllGlobals());
describe('native Chatterino source',()=>{
 it('accepts public native paid messages and exact moderation scopes',()=>{
  const yt={platform:'youtube' as const,channel:'AbcdEF12_34'};
  const event={type:'donation',...{platform:yt.platform,channelName:yt.channel},origin:'live',timestamp:1,id:'paid',data:{kind:'super-chat',formattedAmount:'$5.00'},user:{platform:'youtube',username:'viewer',id:'u'},message:{id:'paid',platform:'youtube',channelName:yt.channel,timestamp:1,user:{platform:'youtube',username:'viewer',id:'u'},text:':wave:!',fragments:[{type:'emote',text:':wave:',emote:{id:'wave',code:':wave:',url:'https://yt3.ggpht.com/emoji=s32',provider:'youtube',zeroWidth:false},overlays:[],modifiers:[]},{type:'text',text:'!'}]}};
  expect(projectChatterinoEvent(JSON.stringify(event),yt)?.event).toMatchObject({type:'message',message:{id:'youtube:AbcdEF12_34:paid',parts:[{type:'emote'},{type:'text',text:'!'}]}});
  expect(projectChatterinoEvent(JSON.stringify(event),{...yt,channel:'abcdef12_34'})).toBeNull();
  const control={platform:'tiktok',channelName:'room.name',origin:'live',timestamp:1,type:'system',data:{kind:'chat-clear-user',targetUserId:'u'}};
  expect(projectChatterinoEvent(JSON.stringify(control),{platform:'tiktok',channel:'room.name'})?.event).toEqual({type:'user-clear',sourceId:'tiktok:room.name',userId:'u'});
  expect(projectChatterinoEvent(JSON.stringify({...control,data:{kind:'chat-clear-user'}}),{platform:'tiktok',channel:'room.name'})).toBeNull();
 });
 it('preserves native gigantified emote markers and rejects invalid or cross-platform markers',()=>{
  const giant={...message.message.fragments[1],gigantified:true,
    emote:{id:'25',code:'Kappa',url:'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0',provider:'twitch',zeroWidth:false}};
  const fixture={...message,message:{...message.message,fragments:[message.message.fragments[0],giant]}};
  const project=(value:unknown)=>projectChatterinoEvent(JSON.stringify(value),selection);
  expect(project(fixture)?.event).toMatchObject({type:'message',message:{parts:[{type:'text'},{type:'emote',gigantified:true}]}});
  expect(project({...fixture,message:{...fixture.message,fragments:[{...giant,gigantified:400}]}})).toBeNull();
  expect(project({...fixture,message:{...fixture.message,fragments:[{...giant,emote:{...giant.emote,provider:'7tv',url:'https://cdn.7tv.app/emote/cat/1x.webp'}}]}})).toBeNull();
 });

 it('accepts native media and verified bits without allowing arbitrary CDN URLs',()=>{
  const cheer={id:'cheer',code:'Cheer10',provider:'twitch',zeroWidth:false,url:'https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/animated/1/1.gif'};
  const media={type:'media',mediaType:'gif',text:'GIF',id:'Abc123',url:'https://i.giphy.com/Abc123.webp'};
  const fragments=[media,{type:'text',text:' '},{type:'cheermote',text:'Cheer10',bits:10,emote:cheer}];
  const event={...message,type:'cheer',data:{bits:10},message:{...message.message,text:'GIF Cheer10',fragments}};
  const project=(value:unknown)=>projectChatterinoEvent(JSON.stringify(value),selection);
  expect(project(event)?.event).toMatchObject({type:'message',message:{parts:[{type:'media',url:media.url},{type:'text',text:' '},{type:'emote',bits:10,emote:{url:cheer.url}}]}});
  for(const bad of [{...media,url:'https://evil.example/a.webp'},{...media,url:'https://i.giphy.com/Abc123.webp?token=x'},{...media,url:'https://i.giphy.com/Other.webp'}])
   expect(project({...event,message:{...event.message,fragments:[bad,...fragments.slice(1)]}})).toBeNull();
  expect(project({...event,message:{...event.message,fragments:[media,fragments[1],{...fragments[2],bits:11}]}})).toBeNull();
 });
 it('projects paint-only identity changes, including explicit removal, without a social event',()=>{
  const base={type:'system',platform:'twitch',channelName:'room',origin:'live',timestamp:10};
  const paint={id:'p',provider:'7tv',function:'LINEAR_GRADIENT',stops:[{at:0,color:0xff0000ff},{at:1,color:0xffff0000}]};
  const event={...base,data:{kind:'identity-update',messageId:'m1',namePaint:paint}};
  expect(projectChatterinoEvent(JSON.stringify(event),selection)).toMatchObject({event:{type:'identity',messageId:'twitch:room:m1',namePaint:{id:'p'}},signal:null});
  expect(projectChatterinoEvent(JSON.stringify({...event,data:{...event.data,namePaint:null}}),selection)).toEqual({event:{type:'identity',messageId:'twitch:room:m1',namePaint:null},signal:null});
  expect(projectChatterinoEvent(JSON.stringify({...event,channelName:'other'}),selection)).toBeNull();
  expect(projectChatterinoEvent(JSON.stringify({...event,data:{...event.data,namePaint:{...paint,function:'URL',imageUrl:'https://evil.example/a'}}}),selection)).toBeNull();
 });
 it('only accepts explicit, tokenized loopback endpoints in the URL fragment',()=>{
  expect(readChatterinoEndpoint(fragment)).toEqual(endpoint);
  for(const url of [endpoint.replace('127.0.0.1','evil.test'),endpoint.replace('http:','https:'),
     endpoint+'#other',endpoint+'&extra=1',endpoint.replace('token=','key='),endpoint.replace('5220','80')])
    expect(readChatterinoEndpoint('#chatterino='+encodeURIComponent(url))).toBeNull();
  expect(readChatterinoEndpoint('')).toBeUndefined();
 });
 it('validates composite endpoints and refuses out-of-grant sources before opening a socket',()=>{
  const grant=endpoint+'&channels='+encodeURIComponent('kick:room,twitch:room');
  expect(readChatterinoEndpoint('#chatterino='+encodeURIComponent(grant))).toBe(grant);
  for(const bad of ['twitch:room','twitch:room,twitch:room','twitch:room,kick:','twitch:room,youtube:room',
    Array.from({length:9},(_,i)=>'twitch:room'+i).join(',')]){
   expect(readChatterinoEndpoint('#chatterino='+encodeURIComponent(endpoint+'&channels='+encodeURIComponent(bad)))).toBeNull();
  }
  expect(readChatterinoEndpoint('#chatterino='+encodeURIComponent(grant+'&token='+'b'.repeat(64)))).toBeNull();
  expect(readChatterinoEndpoint('#chatterino='+encodeURIComponent(grant+'&channel=twitch%3Aroom'))).toBeNull();
  class FakeStream{
   static urls:string[]=[];onopen=null;onmessage=null;onerror=null;
   addEventListener(){} removeEventListener(){} close(){}
   constructor(url:string){FakeStream.urls.push(url);}
  }
  vi.stubGlobal('EventSource',FakeStream);
  const report=vi.fn(),event=vi.fn();
  const denied=connectChatterinoSource(grant,{platform:'twitch',channel:'outside'},event,report);
  expect(report).toHaveBeenLastCalledWith(expect.objectContaining({state:'error'}));
  expect(FakeStream.urls).toEqual([]);denied.dispose();
  const twitch=connectChatterinoSource(grant,selection,event,report);
  const kick=connectChatterinoSource(grant,{platform:'kick',channel:'room'},event,report);
  expect(FakeStream.urls).toEqual([grant+'&channel=twitch%3Aroom',grant+'&channel=kick%3Aroom']);
  twitch.dispose();kick.dispose();
 });
 it('uses the existing presentation and social projection, with scoped moderation and identity',()=>{
  const result=projectChatterinoEvent(JSON.stringify(message),selection)!;
  expect(result.event).toMatchObject({type:'message',message:{id:'twitch:room:m1',sourceId:'twitch:room',
    parts:[{type:'text',text:'Hi '},{type:'emote',emote:{id:'cat',overlays:[{code:'Hat'}]}}]}});
  expect(result.signal).toMatchObject({schemaVersion:1,event:{type:'message'},source:{platform:'twitch',channelName:'room'}});
  expect(projectChatterinoEvent(JSON.stringify({...message,channelName:'other'}),selection)).toBeNull();
  const deletion={type:'message-delete',platform:'twitch',channelName:'room',timestamp:2,origin:'live',data:{messageId:'m1'}};
  expect(projectChatterinoEvent(JSON.stringify(deletion),selection)?.event).toEqual({type:'delete',messageId:'twitch:room:m1'});
  expect(projectChatterinoEvent(JSON.stringify({...deletion,type:'system',data:{kind:'chat-clear'}}),selection)?.event).toEqual({type:'clear',sourceId:'twitch:room'});
  expect(projectChatterinoEvent(JSON.stringify({...message,message:{...message.message,fragments:[null]}}),selection)).toBeNull();
  expect(projectChatterinoEvent(JSON.stringify({...message,origin:'replay'}),selection)).toBeNull();
 });
 it('projects structured native events without inventing chat rows or moderation',()=>{
  const base={platform:'kick',channelName:'room',channelId:'42',origin:'live',timestamp:1000};
  const source={platform:'kick' as const,channel:'room'};
  const user={platform:'kick',username:'viewer',id:'5'};
  const sub=projectChatterinoEvent(JSON.stringify({...base,type:'subscription',user,data:{source:'kick-native',subscriptionPhase:'resub',months:4}}),source);
  expect(sub?.event).toBeNull();
  expect(sub?.signal).toMatchObject({subscription:{phase:'resub',months:4},source:{channelId:'42',upstream:'kick-native'}});
  const gift=projectChatterinoEvent(JSON.stringify({...base,type:'gift-subscription',user,data:{subscriptionPhase:'gift',count:2}}),source);
  expect(gift?.signal).toMatchObject({event:{type:'gift-subscription'},measurements:{count:2}});
  const donation=projectChatterinoEvent(JSON.stringify({...base,type:'donation',user,data:{kickGift:{amount:500,name:'gift'}}}),source);
  expect(donation?.signal).toMatchObject({kickGift:{amount:500,name:'gift'}});
  const ban=projectChatterinoEvent(JSON.stringify({...base,type:'user-ban',user}),source);
  expect(ban?.event).toMatchObject({type:'user-clear',sourceId:'kick:room',userId:'5'});
  const clear=projectChatterinoEvent(JSON.stringify({...base,type:'system',data:{kind:'overlay-clear'}}),source);
  expect(clear?.event).toEqual({type:'clear',sourceId:'kick:room'});
  expect(clear?.signal).toBeNull();
  expect(projectChatterinoEvent(JSON.stringify({...base,type:'gift-subscription',data:{count:-2}}),source)).toBeNull();
 });
 it('preserves Twitch raid and stream lifecycle evidence without chat rows',()=>{
  const base={platform:'twitch',channelName:'room',channelId:'42',origin:'live',timestamp:1000};
  const raid=projectChatterinoEvent(JSON.stringify({...base,type:'raid',user:{platform:'twitch',username:'raider'},data:{count:25,source:'twitch-irc'}}),selection);
  expect(raid?.event).toBeNull();
  expect(raid?.signal).toMatchObject({event:{type:'raid'},measurements:{count:25}});
  const online=projectChatterinoEvent(JSON.stringify({...base,type:'stream-online',data:{streamId:'stream-1',title:'Live',startedAt:'2026-11-30T12:00:00Z'}}),selection);
  expect(online?.signal).toMatchObject({stream:{live:true,id:'stream-1',title:'Live'}});
  const offline=projectChatterinoEvent(JSON.stringify({...base,type:'stream-offline',data:{}}),selection);
  expect(offline?.signal).toMatchObject({stream:{live:false}});
  const anonymous=projectChatterinoEvent(JSON.stringify({...base,type:'gift-subscription',data:{subscriptionPhase:'gift',anonymous:true,count:3}}),selection);
  expect(anonymous?.signal).toMatchObject({subscription:{phase:'gift',anonymous:true},measurements:{count:3}});
  expect(projectChatterinoEvent(JSON.stringify({...base,type:'raid',data:{count:-1}}),selection)).toBeNull();
 });
 it('projects native Twitch redemptions and pin changes with validated evidence',()=>{
  const base={platform:'twitch',channelName:'room',channelId:'42',origin:'live',timestamp:1000};
  const user={platform:'twitch',username:'viewer',id:'5'};
  const redemption={...base,type:'reward-redemption',id:'redemption-1',user,data:{redemptionId:'redemption-1',reward:{id:'reward-1',title:'Change scene',cost:100},source:'twitch-native-redemption'}};
  expect(projectChatterinoEvent(JSON.stringify(redemption),selection)?.signal).toMatchObject({reward:{id:'reward-1',redemptionId:'redemption-1',cost:100}});
  expect(projectChatterinoEvent(JSON.stringify({...redemption,data:{...redemption.data,reward:{...redemption.data.reward,cost:-1}}}),selection)).toBeNull();
  const pin={...base,type:'message-pin',data:{messageId:'pin-1',username:'viewer',text:'Pinned chat',expiresAtMs:5000}};
  expect(projectChatterinoEvent(JSON.stringify(pin),selection)?.signal).toMatchObject({pin:{phase:'set',messageId:'pin-1',text:'Pinned chat',expiresAtMs:5000}});
  expect(projectChatterinoEvent(JSON.stringify({...pin,type:'message-unpin',data:{messageId:'pin-1'}}),selection)?.signal).toMatchObject({pin:{phase:'remove',messageId:'pin-1'}});
  expect(projectChatterinoEvent(JSON.stringify({...pin,data:{...pin.data,expiresAtMs:-1}}),selection)).toBeNull();
 });
 it('projects native paints and rejects untrusted paint and badge assets',()=>{
  const paint={id:'paint-1',provider:'7tv',function:'LINEAR_GRADIENT',angle:90,repeat:true,
   stops:[{at:0,color:0xffff0000},{at:1,color:0xff0000ff}],shadows:[{xOffset:1,yOffset:2,radius:3,color:0xff000000}]};
  const withPaint=(namePaint:unknown)=>({...message,message:{...message.message,user:{...message.message.user,namePaint}}});
  const result=projectChatterinoEvent(JSON.stringify(withPaint(paint)),selection);
  expect(result?.event).toMatchObject({type:'message',message:{user:{namePaint:{id:'paint-1',gradients:[{function:'LINEAR_GRADIENT',angle:90,stops:paint.stops}],shadows:paint.shadows}}}});
  for(const imageUrl of ['https://evil.example/paint.webp','https://cdn.7tv.app/paint.webp?token=secret','file:///tmp/paint.png']){
   expect(projectChatterinoEvent(JSON.stringify(withPaint({...paint,function:'URL',imageUrl})),selection)).toBeNull();
  }
  expect(projectChatterinoEvent(JSON.stringify(withPaint({...paint,stops:[null]})),selection)).toBeNull();
  const badge={id:'b',name:'badge',provider:'7tv',scope:'user',url:'https://cdn.7tv.app/badge.webp',images:[{url:'https://evil.example/badge.webp'}]};
  expect(projectChatterinoEvent(JSON.stringify({...message,message:{...message.message,user:{...message.message.user,badges:[badge]}}}),selection)).toBeNull();
 });
 it('projects native V4 paint layers without accepting unsafe nested assets',()=>{
  const paint={id:'v4-native',provider:'7tv',layers:[
   {kind:'solid',color:0xff0000ff,opacity:1},
   {kind:'linear',angle:90,repeating:false,opacity:.5,stops:[{at:0,color:0xffff0000},{at:1,color:0xff00ff00}]},
   {kind:'radial',shape:'ellipse',repeating:false,opacity:.2,stops:[{at:0,color:0xff000000},{at:1,color:0xffffffff}]},
   {kind:'image',url:'https://cdn.7tv.app/paint/example.webp',opacity:.3}]};
  const withPaint=(value:unknown)=>({...message,message:{...message.message,user:{...message.message.user,namePaint:value}}});
  expect(projectChatterinoEvent(JSON.stringify(withPaint(paint)),selection)?.event).toMatchObject({type:'message',message:{user:{namePaint:{id:'v4-native',layers:paint.layers}}}});
  for(const invalid of [{...paint,layers:[{kind:'image',opacity:1,url:'https://evil.example/image.png'}]},
   {...paint,layers:[{kind:'solid',opacity:2,color:0xffff0000}]},
   {...paint,layers:[{kind:'linear',opacity:1,angle:90,stops:[null]}]}])
   expect(projectChatterinoEvent(JSON.stringify(withPaint(invalid)),selection)).toBeNull();
 });
 it('preserves native FFZ modifier semantics through the actual renderer',()=>{
  const hidden={id:'flip',code:'Flip',url:'https://cdn.frankerfacez.com/emoticon/123/1',provider:'ffz',zeroWidth:false,modifier:'hidden',modifierFlags:3};
  const original=message.message.fragments[1]!;
  const event={...message,message:{...message.message,fragments:[{...original,modifiers:[hidden]}]}};
  const result=projectChatterinoEvent(JSON.stringify(event),selection);
  expect(result?.event).toMatchObject({type:'message',message:{parts:[{type:'emote',emote:{modifiers:[{code:'Flip',flags:3}]}}]}});
  if(result?.event?.type!=='message'||result.event.message.parts[0]?.type!=='emote')throw Error('missing artwork');
  const art=createEmoteArtwork(result.event.message.parts[0].emote);
  expect(art.querySelector('[data-ffz-effect="flip"]')?.getAttribute('data-flip')).toBe('x');
  expect(art.querySelectorAll('img')).toHaveLength(2);
  const invalid={...event,message:{...event.message,fragments:[{...original,modifiers:[{...hidden,modifierFlags:-1}]}]}};
  expect(projectChatterinoEvent(JSON.stringify(invalid),selection)).toBeNull();
 });
 it('does not connect directly to a provider or discover a relay when native transport is explicit',async()=>{
  const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);vi.stubGlobal('location',{hash:fragment});
  const cap=await getPreferredLiveCapability(false);
  expect(cap).toMatchObject({mode:'browser',nativeBridge:endpoint,platforms:['twitch','kick','youtube','tiktok']});
  expect(fetcher).not.toHaveBeenCalled();
  class FakeEventSource {
    onopen:(()=>void)|null=null;onerror:(()=>void)|null=null;onmessage:((event:{data:string})=>void)|null=null;
    static latest:FakeEventSource; close=vi.fn();
    listeners=new Map<string,(event:{data:string})=>void>();
    addEventListener(type:string,listener:(event:{data:string})=>void){this.listeners.set(type,listener);}
    removeEventListener(type:string,listener:(event:{data:string})=>void){if(this.listeners.get(type)===listener)this.listeners.delete(type);}
    dispatch(type:string,data:string){this.listeners.get(type)?.({data});}
    constructor(public url:string){FakeEventSource.latest=this;}
  }
  vi.stubGlobal('EventSource',FakeEventSource);
  const event=vi.fn(),status=vi.fn(),signal=vi.fn();
  const h=connectPreferredSource(cap!,selection,event,status,signal);
  expect(FakeEventSource.latest.url).toBe(endpoint+"&channel=twitch%3Aroom");
  FakeEventSource.latest.onopen?.();
  expect(status).toHaveBeenLastCalledWith(expect.objectContaining({state:'connected'}));
  FakeEventSource.latest.onmessage?.({data:JSON.stringify(message)});
  expect(event).toHaveBeenCalledOnce();expect(signal).toHaveBeenCalledOnce();
  expect(status).toHaveBeenLastCalledWith(expect.objectContaining({state:'connected'}));
  FakeEventSource.latest.dispatch('bridge-replay',JSON.stringify(message));
  expect(event).toHaveBeenLastCalledWith(expect.objectContaining({type:'message',replay:true}));
  expect(signal).toHaveBeenCalledOnce();
  FakeEventSource.latest.dispatch('bridge-replay',JSON.stringify({...message,channelName:'other'}));
  expect(event).toHaveBeenCalledTimes(2);
  FakeEventSource.latest.dispatch('bridge-gap','{}');
  expect(event).toHaveBeenLastCalledWith({type:'clear',sourceId:'twitch:room'});
  expect(signal).toHaveBeenCalledOnce();
  const observed={platform:'twitch',channelName:'room',origin:'live',timestamp:10};
  FakeEventSource.latest.dispatch('bridge-state',JSON.stringify({...observed,type:'stream-online',data:{streamId:'s',title:'Already live'}}));
  expect(signal).toHaveBeenLastCalledWith(expect.objectContaining({source:expect.objectContaining({origin:'replay'}),stream:{live:true,id:'s',title:'Already live'}}));
  FakeEventSource.latest.dispatch('bridge-state',JSON.stringify({...observed,type:'message-pin',data:{messageId:'pin',username:'viewer',text:'Pinned'}}));
  expect(signal).toHaveBeenLastCalledWith(expect.objectContaining({source:expect.objectContaining({origin:'replay'}),pin:expect.objectContaining({phase:'set',messageId:'pin'})}));
  FakeEventSource.latest.dispatch('bridge-state',JSON.stringify({...observed,type:'system',data:{kind:'state-invalidated'}}));
  expect(signal).toHaveBeenLastCalledWith(expect.objectContaining({source:expect.objectContaining({origin:'replay'}),event:expect.objectContaining({type:'broadcast-state-reset'})}));
  FakeEventSource.latest.dispatch('bridge-state',JSON.stringify({...observed,type:'stream-online',channelName:'other',data:{}}));
  FakeEventSource.latest.dispatch('bridge-state',JSON.stringify({...observed,type:'reward-redemption',user:{platform:'twitch',username:'viewer'},data:{reward:{title:'Reward'}}}));
  expect(signal).toHaveBeenCalledTimes(4);
  expect(event).toHaveBeenCalledTimes(3);
  h.dispose();expect(FakeEventSource.latest.close).toHaveBeenCalledOnce();
  expect(FakeEventSource.latest.listeners.size).toBe(0);
  expect(FakeEventSource.latest.onmessage).toBeNull();
  vi.stubGlobal('location',{hash:'#chatterino=invalid'});
  expect(await getPreferredLiveCapability(false)).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
 });
});
