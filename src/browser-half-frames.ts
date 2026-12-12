import {parseApprovedEmoteSource} from '@myrqyry/chatbus/browser';
import type {EmoteAtlas,EmoteAtlasFrame} from './emote-atlas';
import type {EmoteAtlasAsset} from './emote-atlas-renderer';

const MAX_BYTES=2*1024*1024,MAX_FRAMES=120,MAX_PIXELS=16*1024*1024;
export function halfFrameDurations(durations:readonly number[]):number[]|undefined{
 if(!durations.length||durations.length>MAX_FRAMES||durations.some(d=>!Number.isSafeInteger(d)||d<1||d>600000))return;
 const result:number[]=[];
 durations.forEach((duration,i)=>{if(i%2)result[result.length-1]!+=duration;else result.push(duration);});
 return result;
}

/** Read the canvas dimensions before passing encoded bytes to a native decoder. */
export function animatedImageHeader(bytes:Uint8Array){
 const b=bytes,v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const ascii=(offset:number,length:number)=>String.fromCharCode(...b.subarray(offset,offset+length));
 let width:number,height:number,type:string,format:EmoteAtlas['sourceFormat'];
 if(b.length>=13&&['GIF87a','GIF89a'].includes(ascii(0,6))){
  width=v.getUint16(6,true);height=v.getUint16(8,true);type='image/gif';format='GIF';
 }else if(b.length>=33&&b[0]===137&&ascii(1,3)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10&&v.getUint32(8)===13&&ascii(12,4)==='IHDR'){
  width=v.getUint32(16);height=v.getUint32(20);type='image/png';format='PNG';
 }else if(b.length>=30&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'&&ascii(12,4)==='VP8X'&&(b[20]!&2)!==0){
  width=1+b[24]!+256*b[25]!+65536*b[26]!;height=1+b[27]!+256*b[28]!+65536*b[29]!;type='image/webp';format='WEBP';
 }else return;
 if(width<1||height<1||width>512||height>512)return;
 return {width,height,type,format};
}
async function readArtwork(sourceUrl:string,signal:AbortSignal){
 const url=parseApprovedEmoteSource(sourceUrl);
 if(!url||url.search)throw Error('Unsupported emote URL');
 const response=await fetch(url.href,{signal,mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok||!response.body)throw Error('Emote download unavailable');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;
   size+=value.length;if(size>MAX_BYTES){await reader.cancel();throw Error('Emote exceeds byte budget');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
 return data;
}
export interface BrowserHalfAtlas {asset:EmoteAtlasAsset;dispose:()=>void}
/** Prepare a small local atlas, without sending artwork to a server. */
export async function prepareBrowserHalfAtlas(doc:Document,sourceUrl:string,signal:AbortSignal):Promise<BrowserHalfAtlas>{
 if(typeof ImageDecoder==='undefined'||!globalThis.crypto?.subtle)throw Error('ImageDecoder unavailable');
 const data=await readArtwork(sourceUrl,signal);
 const info=animatedImageHeader(data);
 if(!info||!await ImageDecoder.isTypeSupported(info.type)||signal.aborted)throw Error('Unsupported image');
 const decoder=new ImageDecoder({data,type:info.type,preferAnimation:true});
 let closed=false;const stop=()=>{if(!closed){closed=true;decoder.close();}};
 signal.addEventListener('abort',stop,{once:true});
 try{
  if(signal.aborted)throw Error('Canceled');
  await decoder.tracks.ready;await decoder.completed;
  const track=decoder.tracks.selectedTrack,count=track?.frameCount??0;
  if(!track?.animated||count<2||count>MAX_FRAMES||info.width*info.height*count>MAX_PIXELS)throw Error('Animation outside decode budget');
  const repeats=track.repetitionCount;
  if(repeats!==Infinity&&(!Number.isSafeInteger(repeats)||repeats<0||repeats>65534))throw Error('Unknown animation repetition');
  const loop=repeats===Infinity?0:info.format==='GIF'?(repeats===0?null:repeats):repeats+1;
  const scale=Math.min(1,64/Math.max(info.width,info.height));
  const w=Math.max(1,Math.round(info.width*scale)),h=Math.max(1,Math.round(info.height*scale));
  const kept=Math.ceil(count/2),cols=Math.ceil(Math.sqrt(kept)),rows=Math.ceil(kept/cols);
  const canvas=doc.createElement('canvas');canvas.width=cols*(w+2);canvas.height=rows*(h+2);
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
  const frames:EmoteAtlasFrame[]=[],durations:number[]=[];
  for(let i=0;i<count;i++){
   if(signal.aborted)throw Error('Canceled');
   const {image}=await decoder.decode({frameIndex:i,completeFramesOnly:true});
   try{
    if(image.displayWidth!==info.width||image.displayHeight!==info.height)throw Error('Frame dimensions changed');
    const duration=Math.max(1,Math.round((image.duration??100000)/1000));
    if(!Number.isSafeInteger(duration)||duration>600000)throw Error('Frame duration outside budget');
    durations.push(duration);
    if(i%2===0){
     const n=frames.length,x=n%cols*(w+2)+1,y=Math.floor(n/cols)*(h+2)+1;
     ctx.drawImage(image,x,y,w,h);frames.push({x,y,durationMs:duration});
    }
   }finally{image.close();}
  }
  const merged=halfFrameDurations(durations);if(!merged)throw Error('Invalid animation timing');
  frames.forEach((f,i)=>f.durationMs=merged[i]!);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Canvas encoding failed')),'image/png'));
  if(signal.aborted)throw Error('Canceled');
  const url=URL.createObjectURL(blob);
  try{
   const image=doc.createElement('img');image.src=url;await image.decode();
   if(signal.aborted)throw Error('Canceled');
   const manifest:EmoteAtlas={version:1,sourceSha256:hash,sourceFormat:info.format,sourceFrames:count,halfFrames:true,loop,image:'atlas.png',
    width:canvas.width,height:canvas.height,frameWidth:w,frameHeight:h,durationMs:merged.reduce((a,b)=>a+b,0),frames};
   return {asset:{sourceUrl,manifest,image},dispose:()=>URL.revokeObjectURL(url)};
  }catch(error){URL.revokeObjectURL(url);throw error;}
 }finally{signal.removeEventListener('abort',stop);stop();}
}
