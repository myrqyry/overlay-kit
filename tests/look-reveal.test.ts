import {expect,it,vi} from 'vitest';
import {normalizeLookReveal,lookRevealTiming,createLookReveal} from '../src/look-reveal';
import {normalizeStagePresentation} from '../src/stage-live-layout';
it('validates bounded motion and orders stagger by layer order',()=>{
 expect(normalizeLookReveal({mode:'soft',duration:600})).toEqual({mode:'soft',duration:600});
 expect(normalizeLookReveal({mode:'stagger',duration:10000})).toBeNull();
 expect(normalizeLookReveal({mode:'cut',duration:600})).toBeNull();
 expect(lookRevealTiming({mode:'stagger',duration:600},3)).toMatchObject({duration:420,delay:180});
 expect(lookRevealTiming({mode:'soft',duration:600},3)).toMatchObject({duration:600,delay:0});
 const presentation={enabled:['chat'],appearance:{wall:'',avatars:'',chat:'font=32',events:''}};
 expect(normalizeStagePresentation({...presentation,reveal:{mode:'soft',duration:600}})?.reveal).toEqual({mode:'soft',duration:600});
 expect(normalizeStagePresentation({...presentation,reveal:{mode:'bad',duration:600}})).toBeNull();
});
it('cancels superseded reveal and never animates crisp key or reduced motion',()=>{
 const cancel=vi.fn(),animate=vi.fn(()=>({cancel,finished:new Promise(()=>{})} as unknown as Animation));
 const root={animate} as unknown as HTMLElement;
 const reveal=createLookReveal(root,()=>false);
 reveal.play({mode:'soft',duration:600},0,false);
 expect(animate).toHaveBeenCalledTimes(1);
 reveal.play({mode:'stagger',duration:600},1,true);
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(animate).toHaveBeenCalledTimes(1);
 createLookReveal(root,()=>true).play({mode:'soft',duration:600},0,false);
 expect(animate).toHaveBeenCalledTimes(1);
});
