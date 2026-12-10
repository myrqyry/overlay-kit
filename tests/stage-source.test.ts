import {expect,it} from 'vitest';
import {createStageSnapshot,readStageSnapshot,stageLayerURL,stageSnapshotURL,fastStageURL,normalizeStageRegion} from '../src/stage-source';

it('round-trips independent snapshots, order and normalized geometry without sending settings to the server',()=>{
 const base='https://example.test/kit/';
 const snapshot=createStageSnapshot(base,[
  {view:'chat',url:'chat.html?font=32&source=twitch%3Aroom&live=0',region:{x:70,y:10,width:30,height:90}},
  {view:'wall',url:'wall.html?wallSize=80&source=twitch%3Aroom'},
 ]);
 const link=new URL(stageSnapshotURL(base,snapshot));
 expect(link.pathname).toBe('/kit/stage.html');
 expect(link.search).toBe('');
 const restored=readStageSnapshot(link.hash)!;
 expect(restored.layers.map(l=>l.view)).toEqual(['chat','wall']);
 expect(restored.layers[0].region).toEqual({x:70,y:10,width:30,height:90});
 const child=new URL(stageLayerURL(link.href,restored.layers[0]));
 expect(child.pathname).toBe('/kit/chat.html');
 expect(child.searchParams.get('font')).toBe('32');
 expect(child.searchParams.get('source')).toBe('twitch:room');
 expect(child.searchParams.get('live')).toBe('0');
});
it('rejects external, duplicate, wrong-view and malformed sources rather than opening a default room',()=>{
 const base='https://example.test/kit/';
 expect(()=>createStageSnapshot(base,[{view:'chat',url:'https://evil.test/chat.html'}])).toThrow();
 expect(()=>createStageSnapshot(base,[{view:'chat',url:'wall.html'}])).toThrow();
 expect(()=>createStageSnapshot(base,[{view:'chat',url:'chat.html'},{view:'chat',url:'chat.html'}])).toThrow();
 expect(readStageSnapshot('')).toBeNull();
 expect(readStageSnapshot('#stage=bad')).toBeNull();
 expect(readStageSnapshot('#stage='+encodeURIComponent(JSON.stringify({version:1,layers:[{view:'evil',query:'',region:{}}]})))).toBeNull();
});
it('clamps bounded geometry and rejects nonfinite input',()=>{
 expect(normalizeStageRegion({x:90,y:-5,width:50,height:110})).toEqual({x:90,y:0,width:10,height:100});
 expect(normalizeStageRegion({x:NaN,y:0,width:20,height:20})).toBeNull();
});
it('preserves only supported source parameters and never preview, control or arbitrary fragments',()=>{
 const snapshot=createStageSnapshot('https://example.test/kit/',[{view:'chat',url:'chat.html?font=36&preview=1&control=main&profile=base&unknown=1#random=secret'}]);
 const child=new URL(stageLayerURL('https://example.test/kit/stage.html',snapshot.layers[0]));
 expect(child.searchParams.get('font')).toBe('36');
 for(const key of ['preview','control','profile','unknown'])expect(child.searchParams.has(key)).toBe(false);
 expect(child.hash).toBe('');
});

it('offers fast URLs only for compatible known local relay stages without changing their payload',()=>{
 const base='http://127.0.0.1:3000/kit/';
 const snapshot=createStageSnapshot(base,[{view:'chat',url:'chat.html?font=36'}]);
 const standard=stageSnapshotURL(base,snapshot),live=new URL(standard);
 live.searchParams.set('layoutSync','main');live.searchParams.set('layoutFormat','portrait');live.searchParams.set('layoutContent','1');
 const fast=fastStageURL(live.href,true);
 expect(fast).toBe(live.href.replace('/stage.html?','/flat-stage.html?'));
 expect(readStageSnapshot(new URL(fast!).hash)).toEqual(snapshot);
 expect(fastStageURL(live.href,false)).toBeNull();
 expect(fastStageURL(live.href.replace('127.0.0.1','example.test'),true)).toBeNull();
 expect(fastStageURL(live.href.replace('stage.html','chat.html'),true)).toBeNull();
 for(const query of ['live=0','source=twitch:room','chatProvider=chatterino','debug=1','recentChat=1','sharedChat=1','sharedYouTube=1']){
  const incompatible=createStageSnapshot(base,[{view:'wall',url:'wall.html?'+query,enabled:false},{view:'chat',url:'chat.html'}]);
  expect(fastStageURL(stageSnapshotURL(base,incompatible),true)).toBeNull();
 }
 expect(fastStageURL(standard.replace('#','?rehearsal=1#'),true)).toBeNull();
 expect(fastStageURL(standard.replace(/#.*$/,'#invalid'),true)).toBeNull();
});

it('supports a browser-direct stage with the same explicit public room set and transport policy',()=>{
 const base='https://example.test/kit/';
 const snapshot=createStageSnapshot(base,[{view:'wall',url:'wall.html?source=twitch:one&source=kick:two'},{view:'chat',url:'chat.html?source=kick:two&source=twitch:one'}]);
 const url=stageSnapshotURL(base,snapshot);
 expect(fastStageURL(url,'browser')).toBe(url.replace('/stage.html','/flat-stage.html'));
 expect(fastStageURL(url,true)).toBeNull();
 for(const query of ['source=twitch:other','source=twitch:one&source=kick:two&chatProvider=chatterino','source=twitch:one&source=kick:two&recentChat=1','source=twitch:one&source=kick:two&sharedChat=0','live=0']){
  const bad=createStageSnapshot(base,[{view:'wall',url:'wall.html?source=twitch:one&source=kick:two'},{view:'chat',url:'chat.html?'+query}]);
  expect(fastStageURL(stageSnapshotURL(base,bad),'browser')).toBeNull();
 }
 expect(fastStageURL(url.replace('#','?layoutSync=main#'),'browser')).toBeNull();
});
