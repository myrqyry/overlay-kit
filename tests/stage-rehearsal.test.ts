import {expect,it} from 'vitest';
import {normalizeRehearsalAction,rehearsalStageURL} from '../src/stage-rehearsal';
import {readStageSnapshot} from '../src/stage-source';
import {DEFAULT_OPTIONS} from '../src/options';
it('bounds and validates synthetic scenarios without accepting arbitrary packets',()=>{
 expect(normalizeRehearsalAction({kind:'event',key:'raid',count:23,source:'private'})).toEqual({kind:'event',key:'raid',count:23});
 expect(normalizeRehearsalAction({kind:'command',key:'!hype',role:'viewer'})).toEqual({kind:'command',key:'!hype',role:'viewer'});
 expect(normalizeRehearsalAction({kind:'command',key:'!hype',role:'owner'})).toBeNull();
 expect(normalizeRehearsalAction({kind:'event',key:'raid',count:1e20})).toBeNull();
 expect(normalizeRehearsalAction({kind:'chorus',count:21})).toBeNull();
 expect(normalizeRehearsalAction({kind:'event',key:'arbitrary',count:1})).toBeNull();
});
it('builds appearance-only rehearsal snapshots with no live target or native grant',()=>{
 const url=new URL(rehearsalStageURL('http://127.0.0.1:8080/index.html?layoutSync=live',{wall:DEFAULT_OPTIONS,chat:DEFAULT_OPTIONS,avatars:DEFAULT_OPTIONS,events:DEFAULT_OPTIONS},{version:1,format:'landscape',order:['wall','avatars','chat','events'],regions:Object.fromEntries(['wall','avatars','chat','events'].map(v=>[v,{x:0,y:0,width:100,height:100}])) as any},['wall','chat']));
 expect(url.search).toBe('?rehearsal=1');
 const stage=readStageSnapshot(url.hash)!;
 expect(stage.layers.map(l=>l.view)).toEqual(['wall','chat']);
 expect(stage.layers.every(l=>new URLSearchParams(l.query).get('live')==='0'&&!l.native)).toBe(true);
});
