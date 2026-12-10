import {describe,it,expect,vi} from 'vitest';
import {createArtworkCache,allowedArtworkUrl,validPng,normalizePng,normalizeWebp} from './native-artwork';
import {createNativeEventAdapter} from './event-adapter';
import {crc32} from 'node:zlib';
import {fromChatbus} from '../../../src/chatbus';
const url='https://static-cdn.jtvnw.net/emoticons/v2/25/static/dark/1.0';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Wl0sAAAAASUVORK5CYII=','base64');
const row=(id:string)=>({...fromChatbus({id:'twitch:room:'+id,timestamp:1,user:{username:'viewer'},fragments:[{type:'emote',text:'Kappa',emote:{id:'25',code:'Kappa',url}}]}),sourceId:'twitch:room'});
describe('bounded native artwork',()=>{
 it('allows only exact provider CDN routes, not arbitrary hosts or redirects',()=>{
  expect(allowedArtworkUrl(url)).toBe(url);
  for(const value of ['http://static-cdn.jtvnw.net/emoticons/v2/25/static/dark/1.0','https://static-cdn.jtvnw.net.evil.test/emoticons/v2/25/static/dark/1.0','https://static-cdn.jtvnw.net:444/emoticons/v2/25/static/dark/1.0','https://static-cdn.jtvnw.net/emoticons/v2/25/static/dark/1.0?token=secret','https://user@static-cdn.jtvnw.net/emoticons/v2/25/static/dark/1.0','https://127.0.0.1/a','https://static-cdn.jtvnw.net/anything'])expect(allowedArtworkUrl(value)).toBeUndefined();
 });
 it('rejects malformed or oversized PNGs and unsupported content',()=>{
  expect(validPng(Buffer.alloc(8193))).toBe(false);
  expect(validPng(png.subarray(0,20))).toBe(false);
  expect(validPng(Buffer.from('<svg/>'))).toBe(false);
 });
 it('deduplicates, refreshes only current rows and never resurrects deleted messages',async()=>{
  const good=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAHUlEQVR4nGP8oLHlPwMFgIkSzaMGjBowasBgMgAAlw0C6zeqU5AAAAAASUVORK5CYII=','base64');
  expect(validPng(good)).toBe(true);
  const chunk=(kind:string,data:Buffer)=>{
   const content=Buffer.concat([Buffer.from(kind),data]);
   const frame=Buffer.alloc(12+data.length);frame.writeUInt32BE(data.length);content.copy(frame,4);frame.writeUInt32BE(crc32(content),frame.length-4);return frame;
  };
  const beforeEnd=(c:Buffer)=>Buffer.concat([good.subarray(0,-12),c,good.subarray(-12)]);
  expect(normalizePng(beforeEnd(chunk('tEXt',Buffer.from('comment\0discard me'))))).toEqual(good);
  expect(normalizePng(beforeEnd(chunk('zTXt',Buffer.alloc(5))))).toBeUndefined();
  expect(normalizePng(beforeEnd(chunk('acTL',Buffer.alloc(8))))).toBeUndefined();
  let finish!:(r:Response)=>void;
  const fetcher=vi.fn((_url:RequestInfo|URL,_init?:RequestInit)=>new Promise<Response>(r=>finish=r));
  const frames:string[]=[];
  let adapter:ReturnType<typeof createNativeEventAdapter>;
  const cache=createArtworkCache(()=>adapter.refresh(),fetcher);
  adapter=createNativeEventAdapter(['twitch:room'],f=>frames.push(f.html),cache.get);
  const stream=adapter.open();
  stream({type:'message',message:row('a')});stream({type:'message',message:row('b')});
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][1]).toMatchObject({redirect:'error',credentials:'omit'});
  stream({type:'delete',messageId:'twitch:room:a'});
  finish(new Response(good,{headers:{'content-type':'image/png'}}));
  await vi.waitFor(()=>expect(frames.at(-1)).toContain('data:image/png;base64,'));
  expect(frames.at(-1)).not.toContain('twitch:room:a');
  expect(frames.at(-1)).toContain('twitch:room:b');
  stream({type:'clear'});cache.dispose();adapter.dispose();
  expect(frames.at(-1)).not.toContain('data:image/png');
 });
});

describe('small native CDN variants and packed PNG',()=>{
 it('selects only known smaller variants for fixed 28/32px native artwork',()=>{
  expect(allowedArtworkUrl('https://static-cdn.jtvnw.net/emoticons/v2/25/static/dark/3.0')).toBe(url);
  expect(allowedArtworkUrl('https://static-cdn.jtvnw.net/badges/v1/abc/3')).toBe('https://static-cdn.jtvnw.net/badges/v1/abc/1');
  expect(allowedArtworkUrl('https://cdn.betterttv.net/emote/abc123/3x')).toBe('https://cdn.betterttv.net/emote/abc123/1x');
  expect(allowedArtworkUrl('https://cdn.frankerfacez.com/emote/123/4')).toBe('https://cdn.frankerfacez.com/emote/123/1');
  expect(allowedArtworkUrl('https://cdn.7tv.app/emote/abc/4x.webp')).toBe('https://cdn.7tv.app/emote/abc/1x.webp');
  expect(allowedArtworkUrl('https://cdn.7tv.app/paint/abc/4x.webp')).toBeUndefined();
 });
 it('validates legal packed palette and grayscale rows, including odd widths and transparency',()=>{
  for(const data of ['iVBORw0KGgoAAAANSUhEUgAAABEAAAAJAQMAAADuJlVPAAAABlBMVEUAAADwKLSB8hMgAAAAAXRSTlMAQObYZgAAABBJREFUeJxjqP/fwPAfPwYAhuYV71u8PlMAAAAASUVORK5CYII=','iVBORw0KGgoAAAANSUhEUgAAABEAAAAJAQAAAAD8k/qhAAAAEklEQVR4nGP8z9DIxMDAgA8DADTmAZJ6N6cdAAAAAElFTkSuQmCC'])expect(normalizePng(Buffer.from(data,'base64'))).toBeDefined();
 });
 it('rejects illegal bit-depth/color combinations and nonconsecutive IDAT',()=>{
  const good=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABEAAAAJAQMAAADuJlVPAAAABlBMVEUAAADwKLSB8hMgAAAAAXRSTlMAQObYZgAAABBJREFUeJxjqP/fwPAfPwYAhuYV71u8PlMAAAAASUVORK5CYII=','base64');
  const bad=Buffer.from(good);bad[25]=6;bad.writeUInt32BE(crc32(bad.subarray(12,29)),29);
  expect(normalizePng(bad)).toBeUndefined();
  const make=(kind:string,data:Buffer)=>{
   const content=Buffer.concat([Buffer.from(kind),data]),frame=Buffer.alloc(content.length+8);
   frame.writeUInt32BE(data.length);content.copy(frame,4);frame.writeUInt32BE(crc32(content),frame.length-4);return frame;
  };
  const pos=good.indexOf('IDAT')-4,n=good.readUInt32BE(pos);
  const body=good.subarray(pos+8,pos+8+n);
  const broken=Buffer.concat([good.subarray(0,pos),make('IDAT',body.subarray(0,2)),make('tEXt',Buffer.from('x\0y')),make('IDAT',body.subarray(2)),good.subarray(pos+12+n)]);
  expect(normalizePng(broken)).toBeUndefined();
 });
});

describe('bounded static WebP',()=>{
 const fixtures=['UklGRigAAABXRUJQVlA4TBsAAAAvEAACEA8wKAM/tPMf8BDTENO/M68IEf0Pow0A','UklGRkYAAABXRUJQVlA4IDoAAADwAgCdASoRAAkAPpE6l0eloyIhMAgAsBIJQA7AACBsAAD+15X/9qYJIzC3//6TZ/xNn/E2fJBVyAAA','UklGRnQAAABXRUJQVlA4WAoAAAAQAAAAEAAACAAAQUxQSBMAAAABDzD/ERFCTENM/868IkT0P4w2AFZQOCA6AAAA8AIAnQEqEQAJAD6ROpdHpaMiITAIALASCUAOwAAgbAAA/teV//amCSMwt//+k2f8TZ/xNnyQVcgAAA=='].map(s=>Buffer.from(s,'base64'));
 it('accepts static VP8L, VP8 and alpha VP8X, rejects animation and malformed RIFF',()=>{
  for(const data of fixtures)expect(normalizeWebp(data)).toEqual(data);
  expect(normalizeWebp(Buffer.from('UklGRtYAAABXRUJQVlA4WAoAAAACAAAAEAAACAAAQU5JTQYAAAAAAAAAAABBTk1GVAAAAAAAAAAAABAAAAgAAGQAAAJWUDggPAAAABADAJ0BKhEACQA+bSySRaQioZgEAEAGxKAHYA/AABC+AAD+4Ll//+B+XThjw//+2h/Wh/Wh/1HfypAAAEFOTUZOAAAAAAAAAAAAEAAACAAAZAAAAFZQOCA2AAAAtAIAnQEqEQAJAD5tLJJFgwCAAADYlAE6XQABKVwAAP73M8fq7E+FEEv1qEYczm/9aFjtrAAA','base64'))).toBeUndefined();
  const truncated=fixtures[0].subarray(0,-1);expect(normalizeWebp(truncated)).toBeUndefined();
  const huge=Buffer.from(fixtures[0]);huge[21]=255;huge[22]=255;
  expect(normalizeWebp(huge)).toBeUndefined();
  expect(normalizeWebp(Buffer.alloc(3073))).toBeUndefined();
 });
 it('passes only accepted bounded WebP through the current snapshot serializer',async()=>{
  const uri='https://cdn.7tv.app/emote/abc/4x.webp';
  const fetcher=vi.fn(async(_url:RequestInfo|URL,_init?:RequestInit)=>new Response(fixtures[0],{headers:{'content-type':'image/webp'}}));
  const frames:string[]=[];
  const cache=createArtworkCache(()=>adapter.refresh(),fetcher);
  const adapter=createNativeEventAdapter(['twitch:room'],f=>frames.push(f.html),cache.get);
  const msg=row('webp');if(msg.parts[0].type!=='emote')throw Error('fixture');msg.parts[0].emote.url=uri;
  adapter.open()({type:'message',message:msg});
  await vi.waitFor(()=>expect(frames.at(-1)).toContain('data:image/webp;base64,'));
  expect(fetcher.mock.calls[0][0]).toBe('https://cdn.7tv.app/emote/abc/1x.webp');
  cache.dispose();adapter.dispose();
 });
});
