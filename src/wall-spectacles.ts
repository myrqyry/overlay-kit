// Bounded, deterministic stage choreography; the trigger director owns lifetime.
import {FORMATION_COUNTS,isFormationAction,formationPose,textFormation} from './wall-spectacle-formations';
import {particleUrls} from './trigger-artwork';
import {prefersReducedMotion} from './reduced-motion';
import {GOLDEN_ANGLE_DEG} from './golden-motion';

export const WALL_SPECTACLES=['fireworks','spiral','fountain','conga','pyramid','fling-stick','rain-bounce','small-pyramid','wave','heart','code-lines','coaster','stampede','cube','gg','domino','march','pyramid-collapse','pinball','dance','orbit','text'] as const;
export type WallSpectacle=typeof WALL_SPECTACLES[number];
export const isWallSpectacle=(value:unknown):value is WallSpectacle=>WALL_SPECTACLES.some(effect=>effect===value);
export const supportsTriggerArtwork=(effect:unknown)=>effect==='confetti'||effect==='rain'||isWallSpectacle(effect);

type Point=readonly [number,number,number?,number?];
const palette=['#e6c896','#9bd6c5','#c2b5db','#ecaeb7','#a4c8da'];
const FIREWORKS=[
 {x:28,y:40,start:0,launch:.22,color:'#ffc878'},
 {x:52,y:34,start:.15,launch:.18,color:'#a2f7d6'},
 {x:73,y:43,start:.30,launch:.22,color:'#d6b4ff'},
] as const;
const FIREWORK_GROUP_SIZE=19; // One rocket, six inner sparks, twelve outer sparks.
const fract=(n:number)=>n-Math.floor(n);
const clamp=(n:number)=>Math.max(4,Math.min(96,n));

export function pyramidSlot(i:number,rows:number){
 const row=Math.floor((Math.sqrt(8*i+1)-1)/2),col=i-row*(row+1)/2;
 return {row,x:col-row/2,y:(row-(rows-1)/2)*Math.sqrt(3)/2};
}

// A hollow 3×3×3 cube, with a tilted perspective projection. All coordinates
// are in short-axis percentage units, so its shape survives portrait layouts.
const CUBE_SLOTS:readonly (readonly [number,number,number])[]=
 [-1,0,1].flatMap(x=>[-1,0,1].flatMap(y=>[-1,0,1].filter(z=>x||y||z).map(z=>[x,y,z] as const)));
export function cubeSlot(i:number){return CUBE_SLOTS[i]!;}
export function cubeProjection(i:number,angle:number):Point{
 const [x,y,z]=cubeSlot(i),c=Math.cos(angle),s=Math.sin(angle);
 const rx=x*c+z*s,rz=-x*s+z*c,tilt=.42;
 const ry=y*Math.cos(tilt)-rz*Math.sin(tilt),depth=y*Math.sin(tilt)+rz*Math.cos(tilt);
 const perspective=1/(1-depth*.12);
 return [50+rx*19*perspective,50+ry*19*perspective,0,.8*perspective];
}
const G=['11111','10000','10111','10001','11111'];
export const GG_SLOTS:readonly (readonly [number,number])[]=G.flatMap((row,y)=>
 Array.from(row).flatMap((bit,x)=>bit==='1'?[[x-5,y-2] as const,[x+1,y-2] as const]:[]));

function trajectory(effect:WallSpectacle,i:number,count:number):Point[]{
 const phase=fract((i+1)*.61803398875), angle=i*GOLDEN_ANGLE_DEG*Math.PI/180;
 const dx=Math.cos(angle),dy=Math.sin(angle), x=8+phase*84;
 switch(effect){
  case 'fireworks':return []; // Dedicated, synchronized launch and burst timelines below.
  case 'spiral':return []; // Polar CSS transforms trace continuous arcs rather than straight chords.
  case 'fountain':return []; // Ballistic fan with a shared nozzle and staggered emissions.
  case 'conga':{
   const row=i%3, lane=28+row*20, start=-38+(i/count)*26;
   return [[start,lane,0,.95],[start+42,lane+4,12,1],[start+86,lane-4,-12,1],[start+130,lane+4,12,1],[start+168,lane,0,.95]];
  }
  case 'pyramid':case 'small-pyramid':case 'pyramid-collapse':return [[x,94],[50,50],[50,50],[50,50],[50,94]];
  case 'cube':return Array.from({length:9},(_,k)=>cubeProjection(i,k*Math.PI/4));
  case 'pinball':case 'dance':case 'orbit':return Array.from({length:17},(_,k)=>formationPose(effect,i,k/16));
  case 'text':case 'gg':return [[x,94],[50,50],[50,50],[50,50],[x,94]];
  case 'domino':{
   const col=i%12,row=Math.floor(i/12),lane=10+(row===0?col:11-col)*80/11;
   return [[lane,38+row*22],[lane,38+row*22],[lane,38+row*22],[lane,38+row*22],[lane,38+row*22]];
  }
  case 'march':{
   const col=i%6,row=Math.floor(i/6),start=-42+col*8;
   return Array.from({length:9},(_,k)=>[start+k*21,28+row*12+(k%2===col%2?-2:2),k%2?7:-7,1]);
  }
  case 'wave':{
   const lane=8+84*i/(count-1);
   return Array.from({length:5},(_,k)=>[lane,56+19*Math.sin(i/count*Math.PI*4-k*Math.PI/2),0,.9]);
  }
  case 'heart':{
   const a=i/count*Math.PI*2;
   const tx=50+1.8*16*Math.sin(a)**3,ty=49-1.8*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a));
   return [[x,92,0,.6],[tx,ty,0,1],[50+(tx-50)*1.08,49+(ty-49)*1.08,0,1.08],[tx,ty,0,1],[tx,clamp(ty+24),0,.5]];
  }
  case 'code-lines':{
   const col=i%9,row=Math.floor(i/9),lane=10+col*10,start=-24-row*17;
   return Array.from({length:5},(_,k)=>[lane,start+k*41,0,.85]);
  }
  case 'coaster':{
   const start=-22-i/count*60;
   return Array.from({length:5},(_,k)=>{const x=start+k*45,y=50+25*Math.sin(x*.065);return [x,y,Math.atan(1.625*Math.cos(x*.065))*180/Math.PI,.9];});
  }
  case 'stampede':{
   const lane=18+(i%5)*15,start=-30-i/count*50;
   return Array.from({length:5},(_,k)=>[start+48*k,lane+(k%2?4:-4),k%2?10:-10,.9+(i%3)*.15]);
  }
  case 'fling-stick':{
   const side=i%2===0?5:95, hit=12+phase*52,dir=side===5?-1:1;
   return [[50,60,0,.7],[side,hit,dir*36,1.18],[side,hit,dir*14,.95],[side,hit+4,dir*8,.95],[side,clamp(hit+33),dir*20,.85]];
  }
  case 'rain-bounce':return [[x,-7,0,.9],[x,92,50,1.05],[clamp(x+dx*7),45+phase*16,120,.95],[clamp(x+dx*13),92,180,1],[clamp(x+dx*17),68+phase*15,240,.85]];
 }
}

export function mountWallSpectacle(scene:HTMLElement,effect:WallSpectacle,durationMs:number,artwork:readonly string[],formationText?:string){
 if(prefersReducedMotion(scene.ownerDocument.defaultView))return;
 scene.classList.add('overlay-spectacle-scene');
 const lettering=effect==='text'?textFormation(formationText):null;
 const images=particleUrls(artwork),rows=effect==='pyramid'||effect==='pyramid-collapse'?7:effect==='small-pyramid'?5:0,count=effect==='fireworks'?FIREWORKS.length*FIREWORK_GROUP_SIZE:rows?rows*(rows+1)/2:effect==='cube'?26:effect==='gg'?GG_SLOTS.length:effect==='domino'?24:effect==='march'?30:lettering?lettering.slots.length:isFormationAction(effect)?FORMATION_COUNTS[effect]:36;
 // An authored, static, locally embedded fallback keeps plain commands
 // recognizable without fetching arbitrary provider art.
 const fallback='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><circle cx="48" cy="48" r="43" fill="#ffe0a3" stroke="#442d2a" stroke-width="4"/><path d="M27 43q5-12 12 0m18 0q5-12 12 0M27 56q21 30 42 0" fill="none" stroke="#51362e" stroke-width="5" stroke-linecap="round"/><circle cx="23" cy="52" r="7" fill="#ea8598" opacity=".45"/><circle cx="73" cy="52" r="7" fill="#ea8598" opacity=".45"/></svg>');
 const doc=scene.ownerDocument,fragment=doc.createDocumentFragment();
 const duration=Math.max(2000,Math.min(12000,Number.isFinite(durationMs)?durationMs:6000));
 for(let i=0;i<count;i++){
  const path=doc.createElement('i');path.className='overlay-spectacle-path';
  const points=trajectory(effect,i,count);
  for(let k=0;k<points.length;k++){
   const [x,y,rotation=0,scale=1]=points[k]!;
   for(const [name,value] of Object.entries({x,y,r:rotation,s:scale}))path.style.setProperty('--sp-'+name+k,String(Math.round(value*1000)/1000));
  }
  let delay=effect==='conga'?i*duration*.008:fract(i*.618)*duration*.15,flight=duration*.86-delay;
  if(rows){
   const slot=pyramidSlot(i,rows);
   path.dataset.spectacleRole=effect==='pyramid-collapse'?effect:'pyramid';
   path.style.setProperty('--sp-slot-x',String(slot.x));
   path.style.setProperty('--sp-slot-y',String(slot.y));
   delay=(rows-1-slot.row)*duration*.045+(i%3)*duration*.007;
   flight=duration*.88-delay;
   if(effect==='pyramid-collapse'){
    path.style.setProperty('--sp-collapse-x',String(slot.x*1.7+(fract(i*.618)-.5)*5));
    path.style.setProperty('--sp-collapse-r',String((i%2?1:-1)*(65+slot.row*20)));
   }
  }else if(effect==='spiral'){
   path.dataset.spectacleRole='spiral';
   // Emit a single-file train along one shared three-turn track. At the
   // midpoint, successive sprites occupy different coils, not one ring.
   delay=duration*.46*i/(count-1);
   flight=duration*.46;
  }else if(effect==='fountain'){
   // Six symmetric jets, repeated in six pulses. Match flight time to
   // launch height (constant gravity); keep the artwork upright and full-size.
   const lane=Math.floor(i%6/2),pulse=Math.floor(i/6),side=i%2?1:-1;
   const variation=(fract((pulse+1)*.618)-.5)*4;
   const rise=[72,63,49][lane]!+variation;
   const range=side*([7,24,40][lane]!+variation*.6);
   path.dataset.spectacleRole='fountain';
   path.style.setProperty('--sp-fountain-rise',String(rise));
   path.style.setProperty('--sp-fountain-range',String(range));
   delay=duration*(pulse*.08+lane*.009);
   flight=duration*.46*Math.sqrt(rise/72);
  }else if(effect==='cube'||effect==='march'){
   path.dataset.spectacleRole=effect;delay=0;flight=duration*.88;
  }else if(isFormationAction(effect)){
   path.dataset.spectacleRole=effect;delay=0;flight=duration*.88;
   if(effect==='orbit'&&i===0)path.dataset.spectacleCenter='true';
  }else if(lettering){
   path.dataset.spectacleRole='text';
   const [sx,sy]=lettering.slots[i]!;
   path.style.setProperty('--sp-slot-x',String(sx));path.style.setProperty('--sp-slot-y',String(sy));
   path.style.setProperty('--sp-text-columns',String(lettering.columns));
   delay=(sx+(lettering.columns-1)/2)*duration*.009;flight=duration*.88-delay;
  }else if(effect==='gg'){
   path.dataset.spectacleRole=effect;
   const [sx,sy]=GG_SLOTS[i]!;
   path.style.setProperty('--sp-slot-x',String(sx));path.style.setProperty('--sp-slot-y',String(sy));
   delay=(sx+5)*duration*.009;flight=duration*.88-delay;
  }else if(effect==='domino'){
   path.dataset.spectacleRole=effect;
   path.style.setProperty('--sp-tip',i<12?'80':'-80');
   delay=duration*(.16+i*.026);flight=duration*.14;
  }else if(effect==='fireworks'){
   const group=Math.floor(i/FIREWORK_GROUP_SIZE),slot=i%FIREWORK_GROUP_SIZE;
   const burst=FIREWORKS[group]!;
   const inner=slot>0&&slot<=6;
   const angle=slot===0?0:(inner?(slot-1)/6:(slot-7)/12)*Math.PI*2+group*.45+(inner?.24:0)+(fract(i*.75487766)-.5)*.14;
   const radius=inner?10+fract(i*.618)*3:19+fract(i*.618)*4;
   path.dataset.spectacleRole=slot===0?'rocket':'spark';
   path.dataset.fireworkGroup=String(group);
   path.style.setProperty('--sp-cx',String(burst.x));
   path.style.setProperty('--sp-cy',String(burst.y));
   path.style.setProperty('--sp-burst-x',String(Math.cos(angle)*radius));
   path.style.setProperty('--sp-burst-y',String(Math.sin(angle)*radius));
   path.style.setProperty('--sp-angle',String(angle*180/Math.PI));
   path.style.setProperty('--sp-spin',String((i%2?1:-1)*(25+fract(i*.618)*75)));
   path.style.setProperty('--sp-tail',String(.85+fract(i*.41421356)*.5));
   path.style.setProperty('--sp-color',burst.color);
   if(slot===0){
    delay=duration*burst.start;flight=duration*burst.launch;
    const ring=doc.createElement('i');ring.className='overlay-firework-ring';
    ring.style.setProperty('--sp-cx',String(burst.x));
    ring.style.setProperty('--sp-cy',String(burst.y));
    ring.style.setProperty('--sp-color',burst.color);
    ring.style.setProperty('--sp-delay',Math.round(duration*(burst.start+burst.launch))+'ms');
    ring.style.setProperty('--sp-duration',Math.round(duration*.19)+'ms');
    fragment.append(ring);
   }else{
    path.dataset.fireworkLayer=inner?'inner':'outer';
    delay=duration*(burst.start+burst.launch+(inner?.025:0));
    flight=duration*((inner?.36:.40)+fract(i*.381966)*.03);
   }
  }
  path.style.setProperty('--sp-delay',Math.round(delay)+'ms');
  path.style.setProperty('--sp-duration',Math.round(flight)+'ms');
  if(effect!=='fireworks')path.style.setProperty('--sp-color',palette[i%palette.length]!);
  const glyph=doc.createElement('span');glyph.className='overlay-spectacle-glyph';path.append(glyph);
  {
   const img=doc.createElement('img');img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
   img.addEventListener('load',()=>{if(img.isConnected)path.dataset.artwork='ready';},{once:true});
   img.addEventListener('error',()=>{if(img.src!==fallback){img.src=fallback;}else{delete path.dataset.artwork;img.remove();}});
   img.src=images.length?images[i%images.length]!:fallback;glyph.append(img);
  }
  fragment.append(path);
 }
 scene.append(fragment);
}
