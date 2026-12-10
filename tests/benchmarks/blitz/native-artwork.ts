/** Opt-in bounded static PNG/WebP subset. No general URL proxy or disk persistence. */
import {crc32,inflateSync} from 'node:zlib';
export const MAX_ART_BYTES=3072;
const MAX_ENTRIES=64, MAX_ACTIVE=2, MAX_SIDE=128;
export function allowedArtworkUrl(raw:string):string|undefined{
 try{
  const u=new URL(raw);
  if(raw.length>2048||u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)return;
  const p=u.pathname;
  // Native emotes/badges occupy 28/32 px. Select the provider's existing
  // smallest variant rather than downloading the browser's large primary.
  // Preserve animation/style semantics; no guessed hosts or extensions.
  if(u.hostname==='static-cdn.jtvnw.net'&&/^\/emoticons\/v2\/[A-Za-z0-9_-]+\/(?:static|default)\/(?:dark|light)\/[123]\.0$/.test(p))u.pathname=p.replace(/\/[123]\.0$/,'/1.0');
  else if(u.hostname==='static-cdn.jtvnw.net'&&/^\/badges\/v1\/[A-Za-z0-9_-]+\/[123]$/.test(p))u.pathname=p.replace(/\/[123]$/,'/1');
  else if(u.hostname==='cdn.betterttv.net'&&/^\/emote\/[a-fA-F0-9]+\/[123]x$/.test(p))u.pathname=p.replace(/\/[123]x$/,'/1x');
  else if(u.hostname==='cdn.frankerfacez.com'&&/^\/emote\/[0-9]+\/[124]$/.test(p))u.pathname=p.replace(/\/[124]$/,'/1');
  else if(u.hostname==='cdn.7tv.app'&&/^\/emote\/[A-Za-z0-9_-]+\/[1234]x\.webp$/.test(p))u.pathname=p.replace(/\/[1234]x\.webp$/,'/1x.webp');
  else return;
  return u.href;
 }catch{/* invalid */}
}
const sig=Buffer.from([137,80,78,71,13,10,26,10]);
export function normalizePng(b:Buffer):Buffer|undefined{
 if(b.length>MAX_ART_BYTES||b.length<45||!b.subarray(0,8).equals(sig))return undefined;
 let offset=8,header=false,idat=false,palette=false,transparency=false,width=0,height=0,channels=0,color=0,paletteSize=0,depth=0,idatClosed=false;
 const canonical:Buffer[]=[sig];
 const compressed:Buffer[]=[];
 while(offset+12<=b.length){
  const n=b.readUInt32BE(offset),end=offset+12+n;
  if(end>b.length)return undefined;
  const kind=b.toString('ascii',offset+4,offset+8),data=b.subarray(offset+8,end-4);
  if(crc32(b.subarray(offset+4,end-4))!==b.readUInt32BE(end-4))return undefined;
  if(idat&&kind!=='IDAT')idatClosed=true;
  if(!header){
   if(kind!=='IHDR'||n!==13)return undefined;
   const w=data.readUInt32BE(0),h=data.readUInt32BE(4);
   if(!w||!h||w>MAX_SIDE||h>MAX_SIDE||!([0,3].includes(data[9])?[1,2,4,8].includes(data[8]):[2,4,6].includes(data[9])&&data[8]===8)||data[10]||data[11]||data[12])return undefined;
   width=w;height=h;color=data[9];depth=data[8];channels=({0:1,2:3,3:1,4:2,6:4} as Record<number,number>)[data[9]];header=true;
  }else if(kind==='PLTE'){
   if(idat||palette||!n||n>768||n%3||color===0||color===4)return undefined;palette=true;paletteSize=n/3;if(color===3&&paletteSize>2**depth)return undefined;
  }else if(kind==='tRNS'){
   if(idat||transparency||!(color===0?n===2:color===2?n===6:color===3&&palette&&n>0&&n<=paletteSize))return undefined;transparency=true;
  }else if(kind==='IDAT'){if(idatClosed||(color===3&&!palette))return undefined;idat=true;compressed.push(data);}
  else if(kind==='IEND'){
   if(!idat||n!==0||end!==b.length)return undefined;
   const stride=Math.ceil(width*channels*depth/8)+1,expected=stride*height;
   try{
    const decoded=inflateSync(Buffer.concat(compressed),{maxOutputLength:expected});
    if(decoded.length!==expected)return undefined;
    for(let i=0;i<expected;i+=stride)if(decoded[i]>4)return undefined;
    canonical.push(b.subarray(offset,end));return Buffer.concat(canonical);
   }catch{return undefined;}
  }
  // Accept and strip common inert metadata; reject animation and compressed
  // metadata/profiles, which are not needed for the bounded raster subset.
  else if(['bKGD','pHYs','cHRM','gAMA','sRGB','sBIT','tEXt','tIME'].includes(kind)){offset=end;continue;}
  else return undefined;
  canonical.push(b.subarray(offset,end));offset=end;
 }
 return undefined;
}
export function validPng(b:Buffer):boolean{return normalizePng(b)!==undefined;}
/** Strict static WebP container subset. The Rust worker independently
 * decodes the actual bitstream with a bounded allocation before Blitz. */
export function normalizeWebp(b:Buffer):Buffer|undefined{
 if(b.length<20||b.length>MAX_ART_BYTES||b.toString('ascii',0,4)!=='RIFF'||b.readUInt32LE(4)!==b.length-8||b.toString('ascii',8,12)!=='WEBP')return;
 let offset=12,extended=false,alpha=false,hasImage=false,canvasW=0,canvasH=0;
 const dimensions=(w:number,h:number)=>w>0&&h>0&&w<=MAX_SIDE&&h<=MAX_SIDE&&(!extended||(canvasW===w&&canvasH===h));
 while(offset+8<=b.length){
  const tag=b.toString('ascii',offset,offset+4),size=b.readUInt32LE(offset+4),end=offset+8+size,next=end+(size&1);
  if(next>b.length||(size&1&&b[end]!==0)||hasImage)return;
  const data=b.subarray(offset+8,end);
  if(tag==='VP8X'){
   if(offset!==12||size!==10||data[0]!==16||data[1]||data[2]||data[3])return;
   canvasW=data.readUIntLE(4,3)+1;canvasH=data.readUIntLE(7,3)+1;
   if(!dimensions(canvasW,canvasH))return;
   extended=true;
  }else if(tag==='ALPH'){
   if(!extended||alpha||size<2)return;
   alpha=true;
  }else if(tag==='VP8 '){
   if(size<10||(data[0]&1)||data[3]!==0x9d||data[4]!==1||data[5]!==0x2a||
      !dimensions(data.readUInt16LE(6)&0x3fff,data.readUInt16LE(8)&0x3fff)||(extended&&!alpha))return;
   hasImage=true;
  }else if(tag==='VP8L'){
   if(extended||alpha||size<5||data[0]!==0x2f)return;
   const bits=data.readUInt32LE(1);
   if(bits>>>29||!dimensions((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1))return;
   hasImage=true;
  }else return; // Reject animation, ICC/EXIF/XMP and unknown chunks.
  offset=next;
 }
 return hasImage&&offset===b.length?b:undefined;
}
type Entry={data?:string;until:number};
export function createArtworkCache(changed:()=>void,fetcher:typeof fetch=fetch){
 const entries=new Map<string,Entry>(),pending=new Map<string,AbortController>();
 let disposed=false,windowStart=Date.now(),attempts=0;
 function get(raw:string|undefined):string|undefined{
  if(!raw||disposed)return;
  const url=allowedArtworkUrl(raw);if(!url)return;
  const hit=entries.get(url);
  if(hit&&hit.until>Date.now()){entries.delete(url);entries.set(url,hit);return hit.data;}
  if(hit)entries.delete(url);
  if(pending.has(url)||pending.size>=MAX_ACTIVE)return;
  if(Date.now()-windowStart>=60000){windowStart=Date.now();attempts=0;}
  if(attempts>=32)return;attempts++;
  const controller=new AbortController();pending.set(url,controller);
  const timer=setTimeout(()=>controller.abort(),2500);
  void (async()=>{
   let data:string|undefined;
   try{
    const response=await fetcher(url,{signal:controller.signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'image/png, image/webp'}});
    const mime=response.headers.get('content-type')?.split(';')[0].trim();
    if(!response.ok||response.redirected||(mime!=='image/png'&&mime!=='image/webp')||!response.body){await response.body?.cancel();return;}
    const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
    try{
     for(;;){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>MAX_ART_BYTES){await reader.cancel();return;}chunks.push(next.value);}
    }finally{reader.releaseLock();}
    const bytes=Buffer.concat(chunks,size);
    const canonical=mime==='image/png'?normalizePng(bytes):normalizeWebp(bytes);
    if(canonical)data='data:'+mime+';base64,'+canonical.toString('base64');
   }catch{/* keep escaped label */}
   finally{
    clearTimeout(timer);pending.delete(url);
    if(!disposed){
     entries.set(url,{data,until:Date.now()+(data?300000:60000)});
     while(entries.size>MAX_ENTRIES)entries.delete(entries.keys().next().value!);
     changed();
    }
   }
  })();
 }
 return {get,dispose(){disposed=true;for(const controller of pending.values())controller.abort();entries.clear();}};
}
