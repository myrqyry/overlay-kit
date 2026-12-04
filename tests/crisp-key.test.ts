import {expect,it,vi} from 'vitest';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {crispChatOptions,crispEventVisual,applyCrispKey} from '../src/crisp-key';
import {EVENT_VISUAL_DEFAULT} from '../src/event-overrides';
import {createEventOverlay} from '../src/events';
import {sampleSocialSignal} from '../demo/sample-events';
it('preserves saved styling while projecting hard-edged chat settings',()=>{
 const saved={...normalizeOptions({chatCrispKey:true,backgroundAlpha:50,messageBackground:'name-paint',messagePaintBlur:12,messageOutline:6,radius:15,edgeFadeUnit:'pixels',edgeFadePixels:80,enter:'rise',exit:'fade',letterEnter:'blur-focus',shadow:'strong'}),chatStyle:'paper' as const};
 const crisp=crispChatOptions(saved);
 expect(crisp).toMatchObject({chatStyle:'plain',backgroundAlpha:100,messageBackground:'theme',messagePaintBlur:0,messageOutline:0,radius:0,edgeFadeUnit:'percent',edgeFade:0,enter:'none',exit:'none',letterEnter:'none',shadow:'none'});
 expect(saved).toMatchObject({chatStyle:'paper',backgroundAlpha:50,messagePaintBlur:12,radius:15,edgeFadePixels:80});
 expect(crispChatOptions({...saved,chatCrispKey:false})).toMatchObject({chatStyle:'paper',backgroundAlpha:50});
 expect(crispChatOptions({...saved,backgroundAlpha:0}).backgroundAlpha).toBe(0);
});
it('uses a plain event visual while preserving sound, duration, font and accent',()=>{
 const original={...EVENT_VISUAL_DEFAULT,style:'ink-wash' as const,motion:'blur-focus' as const,exit:'dissolve' as const,durationMs:3500,accent:'rose' as const};
 expect(crispEventVisual(original,true)).toMatchObject({...original,style:'soft',motion:'none',exit:'none'});
 expect(crispEventVisual(original,false)).toBe(original);
});
it('overrides alert-specific visual effects without overriding threshold dwell',()=>{
 vi.useFakeTimers();
 const root=document.createElement('div'),e=createEventOverlay(root,{crispKey:true,audioEnabled:false,durationMs:1000,overrides:[{kind:'raid',settings:{style:'ink-wash',motion:'blur-focus',exit:'dissolve',durationMs:3000,accent:'rose'}}]});
 try{
  e.receive(sampleSocialSignal(1,'raid'));const surface=root.querySelector<HTMLElement>('.overlay-events')!;
  expect(surface.dataset).toMatchObject({style:'soft',motion:'none',exit:'none',accent:'rose'});
  vi.advanceTimersByTime(2999);expect(e.snapshot()).not.toBeNull();
  vi.advanceTimersByTime(1);expect(e.snapshot()).toBeNull();
 }finally{e.dispose();vi.useRealTimers();}
});
it('scopes options and source marker independently, with default off',()=>{
 const o=normalizeOptions({chatCrispKey:true,eventCrispKey:true});
 expect(readOptions(writeOptions(o,'chat'),'chat')).toMatchObject({chatCrispKey:true,eventCrispKey:false});
 expect(readOptions(writeOptions(o,'events'),'events')).toMatchObject({chatCrispKey:false,eventCrispKey:true});
 const body=document.createElement('div');applyCrispKey(body,true);expect(body.dataset.crispKey).toBe('true');
 applyCrispKey(body,false);expect(body.dataset.crispKey).toBeUndefined();
});
