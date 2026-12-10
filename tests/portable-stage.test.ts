import {expect,it} from 'vitest';
import {createPortableStage,renderPortableStage,portableStageTransportQuery} from '../src/portable-stage';
import {restoreStageLayout,updateStageRegion,switchStageFormat} from '../src/stage-layout';
import {DEFAULT_OPTIONS} from '../src/options';
const settings={wall:DEFAULT_OPTIONS,avatars:DEFAULT_OPTIONS,events:DEFAULT_OPTIONS,chat:{...DEFAULT_OPTIONS,font:32,chatCueGroup:7}};
const layout=updateStageRegion(switchStageFormat(restoreStageLayout(null),'portrait'),'chat',{x:20,y:10,width:70,height:40});
it('snapshots only enabled layers in stack order with canonical independent settings',()=>{
 const stage=createPortableStage(settings,layout,['chat','wall'],[{platform:'twitch',channel:'ROOM'}]);
 expect(stage).toMatchObject({version:1,format:'portrait',layers:[{view:'wall'},{view:'chat',region:{x:20,y:10,width:70,height:40}}]});
 const q=new URLSearchParams(stage.layers[1]!.query);
 expect(q.get('font')).toBe('32');expect(q.get('chatCueGroup')).toBe('7');expect(q.get('source')).toBe('twitch:room');
 expect(q.get('stageCues')).toBe('1');expect(q.has('nativeLocal')).toBe(false);
});
it('rejects empty stage and unsupported provider, never defaults to a channel',()=>{
 expect(()=>createPortableStage(settings,layout,[],[])).toThrow();
 expect(()=>createPortableStage(settings,layout,['chat'],[{platform:'youtube',channel:'jfKfPfyJRdk'}])).toThrow(/youtube/i);
 expect(new URLSearchParams(createPortableStage(settings,layout,['chat'],[]).layers[0]!.query).get('live')).toBe('0');
});
it('escapes manifest JSON and rejects invalid template markers',()=>{
 const stage=createPortableStage(settings,layout,['chat'],[]);
 stage.layers[0]!.query='font=32&text=</script><script>bad</script>';
 const html=renderPortableStage('<script type="application/json" id="portable-stage">__OVERLAY_STAGE__</script>',stage);
 const doc=new DOMParser().parseFromString(html,'text/html');
 expect(doc.querySelectorAll('script')).toHaveLength(1);
 expect(JSON.parse(doc.getElementById('portable-stage')!.textContent!)).toEqual(stage);
 expect(()=>renderPortableStage('invalid',stage)).toThrow();
});

it('validates one shared portable transport including scoped native grants and empty selections',()=>{
 const stage=createPortableStage(settings,layout,['wall','chat'],[{platform:'twitch',channel:'room'}],{provider:'chatterino',grants:[{channel:'twitch:room',endpoint:'http://127.0.0.1:5220/events?token='+ 'a'.repeat(64)}]});
 const query=portableStageTransportQuery(stage);
 expect(new URLSearchParams(query!).get('chatProvider')).toBe('chatterino');
 expect(new URLSearchParams(query!).get('nativeLocal')).toContain('twitch:room');
 expect(portableStageTransportQuery({...stage,layers:[stage.layers[0]!,{...stage.layers[1]!,query:'source=twitch:other'}]})).toBeNull();
 expect(portableStageTransportQuery({...stage,layers:stage.layers.map(l=>({...l,query:l.query+'&preview=1'}))})).toBeNull();
 const empty=createPortableStage(settings,layout,['chat'],[]);
 expect(new URLSearchParams(portableStageTransportQuery(empty)!).get('live')).toBe('0');
 expect(portableStageTransportQuery({...empty,layers:[{...empty.layers[0]!,query:'font=32'}]})).toBeNull();
});
