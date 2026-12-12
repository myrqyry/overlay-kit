export interface EmoteAtlasFrame {x:number;y:number;durationMs:number}
export interface EmoteAtlas {
  version:1;sourceSha256:string;sourceFormat:'GIF'|'PNG'|'WEBP';sourceFrames:number;
  halfFrames:boolean;loop:number|null;image:'atlas.png';width:number;height:number;
  frameWidth:number;frameHeight:number;durationMs:number;frames:readonly EmoteAtlasFrame[];
}
const record=(v:unknown):Record<string,unknown>|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:undefined;
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;

/** Accept the versioned offline tool output, never remote CSS or arbitrary geometry. */
export function parseEmoteAtlas(value:unknown):EmoteAtlas|undefined {
  const v=record(value);
  if(!v||v.version!==1||typeof v.sourceSha256!=='string'||! /^[a-f0-9]{64}$/.test(v.sourceSha256)||
    (v.sourceFormat!=='GIF'&&v.sourceFormat!=='PNG'&&v.sourceFormat!=='WEBP')||
    !integer(v.sourceFrames,1,512)||typeof v.halfFrames!=='boolean'||
    (v.loop!==null&&!integer(v.loop,0,65535))||v.image!=='atlas.png'||
    !integer(v.width,1,4096)||!integer(v.height,1,4096)||
    !integer(v.frameWidth,1,512)||!integer(v.frameHeight,1,512)||
    !integer(v.durationMs,1,512*600000)||!Array.isArray(v.frames)||
    v.frames.length!==(v.halfFrames?Math.ceil(v.sourceFrames/2):v.sourceFrames))return;
  const frames:EmoteAtlasFrame[]=[];
  let duration=0;
  for(const raw of v.frames){
    const f=record(raw);
    if(!f||!integer(f.x,1,v.width-v.frameWidth-1)||!integer(f.y,1,v.height-v.frameHeight-1)||
      !integer(f.durationMs,1,v.halfFrames?1200000:600000))return;
    const {x,y,durationMs}=f;
    // The preparer leaves one transparent gutter on every edge.
    if(frames.some(p=>Math.abs(p.x-x)<(v.frameWidth as number)+2&&Math.abs(p.y-y)<(v.frameHeight as number)+2))return;
    frames.push({x,y,durationMs});duration+=durationMs;
  }
  if(duration!==v.durationMs)return;
  return {version:1,sourceSha256:v.sourceSha256,sourceFormat:v.sourceFormat,sourceFrames:v.sourceFrames,
    halfFrames:v.halfFrames,loop:v.loop,image:'atlas.png',width:v.width,height:v.height,
    frameWidth:v.frameWidth,frameHeight:v.frameHeight,durationMs:duration,frames};
}
