// Bounded, deterministic stage choreography; the trigger director owns lifetime.
import {particleUrls} from './trigger-artwork';
import {prefersReducedMotion} from './reduced-motion';
import {GOLDEN_ANGLE_DEG} from './golden-motion';

export const WALL_SPECTACLES=['fireworks','spiral','fountain','conga','pyramid','fling-stick','rain-bounce'] as const;
export type WallSpectacle=typeof WALL_SPECTACLES[number];
export const isWallSpectacle=(value:unknown):value is WallSpectacle=>WALL_SPECTACLES.some(effect=>effect===value);
export const supportsTriggerArtwork=(effect:unknown)=>effect==='confetti'||effect==='rain'||isWallSpectacle(effect);

type Point=readonly [number,number,number?,number?];
const palette=['#e6c896','#9bd6c5','#c2b5db','#ecaeb7','#a4c8da'];
const fract=(n:number)=>n-Math.floor(n);
const clamp=(n:number)=>Math.max(4,Math.min(96,n));

function trajectory(effect:WallSpectacle,i:number,count:number):Point[]{
 const phase=fract((i+1)*.61803398875), angle=i*GOLDEN_ANGLE_DEG*Math.PI/180;
 const dx=Math.cos(angle),dy=Math.sin(angle), x=8+phase*84;
 switch(effect){
  case 'fireworks':{
   const r=15+phase*23, cx=25+(i%3)*25,cy=30+(i%2)*15;
   return [[cx,90,0,.35],[cx,cy,0,.7],[clamp(cx+dx*r),clamp(cy+dy*r),120,1],[clamp(cx+dx*r*1.2),clamp(cy+dy*r*1.2+12),230,.8],[clamp(cx+dx*r*1.25),clamp(cy+dy*r*1.25+30),300,.4]];
  }
  case 'spiral':return Array.from({length:5},(_,k)=>{const a=angle+k*Math.PI*.8,r=4+k*8+phase*6;return [50+Math.cos(a)*r,50+Math.sin(a)*r, k*110,.6+k*.1];});
  case 'fountain':return [[50,94,0,.5],[50+dx*9,60,45,.9],[50+dx*(12+phase*22),18+phase*20,120,1],[50+dx*35,48,220,.95],[clamp(50+dx*45),94,300,.65]];
  case 'conga':{
   const row=i%3, lane=28+row*20, start=-38+(i/count)*26;
   return [[start,lane,0,.95],[start+42,lane+4,12,1],[start+86,lane-4,-12,1],[start+130,lane+4,12,1],[start+168,lane,0,.95]];
  }
  case 'pyramid':{
   const row=Math.floor((Math.sqrt(8*i+1)-1)/2),col=i-row*(row+1)/2;
   const targetX=50+(col-row/2)*9,targetY=23+row*9;
   return [[x,96,0,.5],[targetX,clamp(targetY-8),0,1.05],[targetX,targetY,0,1],[targetX,targetY,0,1],[targetX,clamp(targetY+9),0,.8]];
  }
  case 'fling-stick':{
   const side=i%2===0?5:95, hit=12+phase*52,dir=side===5?-1:1;
   return [[50,60,0,.7],[side,hit,dir*36,1.18],[side,hit,dir*14,.95],[side,hit+4,dir*8,.95],[side,clamp(hit+33),dir*20,.85]];
  }
  case 'rain-bounce':return [[x,-7,0,.9],[x,92,50,1.05],[clamp(x+dx*7),45+phase*16,120,.95],[clamp(x+dx*13),92,180,1],[clamp(x+dx*17),68+phase*15,240,.85]];
 }
}

export function mountWallSpectacle(scene:HTMLElement,effect:WallSpectacle,durationMs:number,artwork:readonly string[]){
 if(prefersReducedMotion(scene.ownerDocument.defaultView))return;
 scene.classList.add('overlay-spectacle-scene');
 const images=particleUrls(artwork),count=effect==='pyramid'?28:36;
 const doc=scene.ownerDocument,fragment=doc.createDocumentFragment();
 const duration=Math.max(2000,Math.min(12000,Number.isFinite(durationMs)?durationMs:6000));
 for(let i=0;i<count;i++){
  const path=doc.createElement('i');path.className='overlay-spectacle-path';
  const points=trajectory(effect,i,count);
  for(let k=0;k<points.length;k++){
   const [x,y,rotation=0,scale=1]=points[k]!;
   for(const [name,value] of Object.entries({x,y,r:rotation,s:scale}))path.style.setProperty('--sp-'+name+k,String(Math.round(value*1000)/1000));
  }
  const delay=effect==='pyramid'?i*duration*.006:effect==='conga'?i*duration*.008:fract(i*.618)*duration*.15;
  path.style.setProperty('--sp-delay',Math.round(delay)+'ms');
  path.style.setProperty('--sp-duration',Math.round(duration*.86-delay)+'ms');
  path.style.setProperty('--sp-color',palette[i%palette.length]!);
  const glyph=doc.createElement('span');glyph.className='overlay-spectacle-glyph';path.append(glyph);
  if(images.length){
   const img=doc.createElement('img');img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
   img.addEventListener('load',()=>{if(img.isConnected)path.dataset.artwork='ready';},{once:true});
   img.addEventListener('error',()=>{delete path.dataset.artwork;img.remove();},{once:true});
   img.src=images[i%images.length]!;glyph.append(img);
  }
  fragment.append(path);
 }
 scene.append(fragment);
}
