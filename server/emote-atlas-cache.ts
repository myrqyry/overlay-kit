/** Immutable startup snapshot of explicitly prepared local artwork. No upstream fetch. */
import {openSync,closeSync,fstatSync,readSync,constants,opendirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {parseApprovedEmoteSource} from '@myrqyry/chatbus/browser';
import {parseEmoteAtlas,type EmoteAtlas} from '../src/emote-atlas';

const MAX_BYTES=32*1024*1024,MAX_PIXELS=32*1024*1024;
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function readBounded(path:string,max:number):Buffer{
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const st=fstatSync(fd);
  if(!st.isFile()||st.size<1||st.size>max)throw Error('Invalid cache file');
  const bytes=Buffer.alloc(st.size);
  let offset=0;
  while(offset<bytes.length){const n=readSync(fd,bytes,offset,bytes.length-offset,null);if(!n)throw Error('Short read');offset+=n;}
  return bytes;
 }finally{closeSync(fd);}
}
export function createEmoteAtlasCache(root:string){
 const assets:{sourceUrl:string;manifest:EmoteAtlas;imagePath:string}[]=[];
 const files=new Map<string,Buffer>();
 let bytes=0,pixels=0;
 const dir=opendirSync(resolve(root));
 try{
  for(let scanned=0;scanned<256&&assets.length<128;scanned++){
   const entry=dir.readSync();if(!entry)break;
   if(!entry.isDirectory()||!/^[a-f0-9]{64}-(full|half)$/.test(entry.name))continue;
   try{
    const base=join(root,entry.name);
    const raw=JSON.parse(readBounded(join(base,'atlas.json'),128*1024).toString('utf8'));
    const manifest=parseEmoteAtlas(raw),sourceUrl=raw?.sourceUrl;
    if(!manifest||typeof sourceUrl!=='string'||(!parseApprovedEmoteSource(sourceUrl)||new URL(sourceUrl).search))continue;
    if(entry.name!==createHash('sha256').update(sourceUrl).digest('hex')+(manifest.halfFrames?'-half':'-full'))continue;
    if(pixels+manifest.width*manifest.height>MAX_PIXELS||bytes>=MAX_BYTES)continue;
    const png=readBounded(join(base,'atlas.png'),Math.min(16*1024*1024,MAX_BYTES-bytes));
    if(png.length<33||!png.subarray(0,8).equals(signature)||png.toString('ascii',12,16)!=='IHDR'||png.readUInt32BE(16)!==manifest.width||png.readUInt32BE(20)!==manifest.height)continue;
    const id=createHash('sha256').update(png).digest('hex');
    files.set(id,png);bytes+=png.length;pixels+=manifest.width*manifest.height;
    assets.push({sourceUrl,manifest,imagePath:'/api/emote-atlases/'+id});
   }catch{/* Invalid local entry is unavailable, never substitutes unrelated art. */}
  }
 }finally{dir.closeSync();}
 return {catalog:{version:1,assets},get:(id:string)=>files.get(id)};
}
