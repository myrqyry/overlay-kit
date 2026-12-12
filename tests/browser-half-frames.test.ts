import {expect,it} from 'vitest';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {halfFrameDurations,animatedImageHeader} from '../src/browser-half-frames';
it('exposes browser half-frame playback without a local cache requirement',()=>{
 const options=normalizeOptions({wallAnimationQuality:'auto-half'});
 expect(readOptions('?'+writeOptions(options,'wall'),'wall').wallAnimationQuality).toBe('auto-half');
});
it('preserves total time, including odd final frames',()=>{
 expect(halfFrameDurations([40,70,110,30,90])).toEqual([110,140,90]);
 expect(halfFrameDurations([40,70])).toEqual([110]);
 expect(halfFrameDurations([0,70])).toBeUndefined();
 expect(halfFrameDurations([NaN,70])).toBeUndefined();
});

it('checks encoded dimensions and animation header before decode',()=>{
 const gif=new Uint8Array([71,73,70,56,57,97,64,0,32,0,0,0,0]);
 expect(animatedImageHeader(gif)).toEqual({width:64,height:32,type:'image/gif',format:'GIF'});
 gif[7]=3;expect(animatedImageHeader(gif)).toBeUndefined();
 expect(animatedImageHeader(new Uint8Array([1,2,3]))).toBeUndefined();
 const webp=new Uint8Array(30);
 webp.set(new TextEncoder().encode('RIFF'),0);webp.set(new TextEncoder().encode('WEBPVP8X'),8);
 webp[20]=2;webp[24]=63;webp[27]=31;
 expect(animatedImageHeader(webp)).toEqual({width:64,height:32,type:'image/webp',format:'WEBP'});
 webp[20]=0;expect(animatedImageHeader(webp)).toBeUndefined();
});
