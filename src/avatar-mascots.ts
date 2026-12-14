import {createLocalStyleRegistry,type LocalStylePack} from './style-pack-registry';
import type {AvatarSpecies,SpritePose} from './avatar-species';
import type {AvatarActivity} from './avatar-world';

export interface AvatarMascotFrame {
  readonly species:AvatarSpecies;
  readonly color:string;
  readonly pose:Readonly<SpritePose>;
  readonly activity:AvatarActivity;
  readonly timeMs:number;
}
export interface AvatarMascotAdapter {
  /** Coordinates are the original sprite grid: x -28..28, y -44..0. */
  draw(ctx:CanvasRenderingContext2D,frame:AvatarMascotFrame):void;
  dispose?():void;
}
export interface AvatarMascotPack extends Omit<LocalStylePack,'mount'> {
  /** Called once per selected scene, not per viewer or frame. */
  create():AvatarMascotAdapter;
}
const px=(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string)=>{
  ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
};

function drawSprout(ctx:CanvasRenderingContext2D,frame:AvatarMascotFrame){
  const {pose,activity,color,timeMs}=frame;
  const sway=activity==='dance'?Math.round(Math.sin(timeMs*.016)*3):activity==='rest'?0:Math.round(pose.stride*.5);
  const ink='#24312a',pot='#b86b4b',rim='#d58563',soil='#4e382b',leaf='#74c67a',leafHi='#a9e39d';
  // Feet
  px(ctx,-13+pose.stride,-6-(pose.stride>0?2:0),9,6,'#3a2e2a');
  px(ctx,4-pose.stride,-6-(pose.stride<0?2:0),9,6,'#3a2e2a');
  // Terracotta pot body tinted with subtle collar from viewer color
  px(ctx,-16,-24,32,19,pot);px(ctx,-19,-28,38,6,rim);px(ctx,-15,-27,30,3,soil);
  px(ctx,-16,-14,32,3,color);
  // Stem & swaying twin leaves
  px(ctx,-2+sway,-39,4,13,leaf);
  px(ctx,-13+sway,-42,12,6,leaf);px(ctx,-11+sway,-41,7,3,leafHi);
  px(ctx,2+sway,-43,12,6,leaf);px(ctx,4+sway,-42,7,3,leafHi);
  // Face
  if(pose.closedEyes){px(ctx,-10,-19,6,2,ink);px(ctx,4,-19,6,2,ink);}
  else{px(ctx,-10+pose.gaze,-21,5,5,ink);px(ctx,5+pose.gaze,-21,5,5,ink);}
  px(ctx,-2,-15,4,2,ink);
  // Leaf arms
  px(ctx,-21,-20,5,6,leaf);
  px(ctx,16,-20-Math.round(pose.hand),5,6,leaf);
}

function drawCrtBuddy(ctx:CanvasRenderingContext2D,frame:AvatarMascotFrame){
  const {pose,activity,color,timeMs}=frame;
  const ink='#162126',bezel='#4b5563',screen='#132a24',glow='#8ef2a9',amber='#f5c97b';
  // Stand & stubby feet
  px(ctx,-14+pose.stride,-5-(pose.stride>0?2:0),10,5,'#2d3644');
  px(ctx,4-pose.stride,-5-(pose.stride<0?2:0),10,5,'#2d3644');
  px(ctx,-8,-10,16,5,bezel);
  // Antennae
  px(ctx,-10,-43,3,7,bezel);px(ctx,7,-43,3,7,bezel);
  px(ctx,-11,-44,5,3,color);px(ctx,6,-44,5,3,color);
  // Monitor chassis tinted with viewer color
  px(ctx,-22,-36,44,27,color);px(ctx,-20,-34,40,23,bezel);px(ctx,-17,-31,34,17,screen);
  // Power LED
  px(ctx,13,-13,4,2,activity==='rest'?amber:glow);
  // Screen face (deterministic equalizer on dance/wave, sleepy scanline on rest)
  if(activity==='dance'||activity==='wave'){
    for(let i=0;i<5;i++){
      const h=3+Math.round((Math.sin(timeMs*.02+i*1.3)+1)*4);
      px(ctx,-13+i*6,-17-h,4,h,i%2?amber:glow);
    }
  }else if(pose.closedEyes){
    px(ctx,-12,-24,8,2,glow);px(ctx,4,-24,8,2,glow);
    px(ctx,-14,-19,28,1,'#2d5949');
  }else{
    px(ctx,-11+pose.gaze,-27,6,6,glow);px(ctx,5+pose.gaze,-27,6,6,glow);
    px(ctx,-4,-18,8,2,glow);
  }
  // Side arms
  px(ctx,-26,-23,4,9,ink);
  px(ctx,22,-23-Math.round(pose.hand),4,9,ink);
}

function drawLanternSpirit(ctx:CanvasRenderingContext2D,frame:AvatarMascotFrame){
  const {pose,activity,color,timeMs}=frame;
  const bob=activity==='rest'?1:Math.round(Math.sin(timeMs*.008));
  const wood='#3c2c27',ink='#241e26',core=activity==='rest'?'#d9c4a3':'#fff3cc';
  // Hanging handle & wooden cap (strictly inside y -44..0)
  px(ctx,-7,-43+bob,14,2,wood);px(ctx,-9,-41+bob,3,4,wood);px(ctx,6,-41+bob,3,4,wood);
  px(ctx,-13,-37+bob,26,4,wood);
  // Paper lantern body with vertical ribs & warm inner core
  px(ctx,-18,-33+bob,36,23,color);
  px(ctx,-14,-31+bob,28,19,core);
  px(ctx,-18,-25+bob,36,2,color);px(ctx,-18,-17+bob,36,2,color);
  // Lower cap & swaying tassel
  px(ctx,-12,-10+bob,24,4,wood);
  px(ctx,-2+pose.stride,-6+bob,4,5,'#d66d5e');
  // Face
  if(pose.closedEyes){px(ctx,-9,-23+bob,6,2,ink);px(ctx,3,-23+bob,6,2,ink);}
  else{px(ctx,-9+pose.gaze,-25+bob,5,6,ink);px(ctx,4+pose.gaze,-25+bob,5,6,ink);}
  px(ctx,-2,-17+bob,4,2,ink);
  // Wispy side sleeves
  px(ctx,-23,-23+bob,5,7,color);
  px(ctx,18,-23+bob-Math.round(pose.hand),5,7,color);
}


const builtin:AvatarMascotPack=Object.freeze({id:'builtin',name:'Built-in creatures',description:'Use the selected procedural species.',create:()=>({draw(){}})});
export const BUILTIN_MASCOT_PACKS:readonly AvatarMascotPack[]=Object.freeze([
  builtin,
  Object.freeze({id:'sprout',name:'Sprout',description:'Potted pixel sprout whose twin leaves sway with footsteps and dances.',create:()=>({draw:drawSprout})}),
  Object.freeze({id:'crt-buddy',name:'CRT Buddy',description:'Mini pixel CRT monitor with equalizer bars during dances and sleepy scanlines at rest.',create:()=>({draw:drawCrtBuddy})}),
  Object.freeze({id:'lantern-spirit',name:'Lantern Spirit',description:'Floating paper-lantern spirit that softly dims while resting and bobs in flight.',create:()=>({draw:drawLanternSpirit})}),
]);
const registry=createLocalStyleRegistry<AvatarMascotPack>('avatarMascot',BUILTIN_MASCOT_PACKS);
export const listAvatarMascots=registry.list;
export const getAvatarMascot=registry.get;
export function registerAvatarMascot(pack:AvatarMascotPack):()=>void{
  if(typeof pack?.create!=='function')throw new Error('Mascots need a local adapter factory');
  return registry.register(pack);
}

/** One private, bounded raster per selected scene. The adapter cannot
 * accidentally leak canvas state, draw outside its body or clear the scene.
 * This is a trusted-code contract, not a JavaScript security sandbox. */
export function createAvatarMascotRenderer(canvas:HTMLCanvasElement,initial='builtin'){
  let requested='',adapter:AvatarMascotAdapter|undefined,scratch:HTMLCanvasElement|undefined;
  let context:CanvasRenderingContext2D|null=null;
  function retire(){
    const old=adapter;adapter=undefined;
    context=null;
    if(scratch){scratch.width=0;scratch.height=0;scratch=undefined;}
    canvas.dataset.avatarMascot='builtin';
    try{old?.dispose?.();}catch(error){console.warn('Local avatar mascot disposal failed',error);}
  }
  function select(id:string){
    if(id===requested)return;
    requested=id;retire();
    const pack=registry.get(id);
    if(!pack||pack.id==='builtin')return;
    try{
      scratch=canvas.ownerDocument.createElement('canvas');scratch.width=56;scratch.height=44;
      context=scratch.getContext('2d');
      if(!context){retire();return;}
      adapter=pack.create();
      if(typeof adapter?.draw!=='function')throw new Error('Invalid local mascot adapter');
      canvas.dataset.avatarMascot=pack.id;
    }catch(error){retire();console.warn('Local avatar mascot creation failed',error);}
  }
  function draw(target:CanvasRenderingContext2D,frame:AvatarMascotFrame):boolean{
    if(!adapter||!context||!scratch)return false;
    try{
      // reset() clears the bitmap and complete drawing state, including clips
      // and unbalanced saves. Width reset supports older browser engines.
      if(typeof context.reset==='function')context.reset();
      else scratch.width=56;
      context.translate(28,44);
      context.imageSmoothingEnabled=false;
      adapter.draw(context,frame);
      target.save();
      try{target.imageSmoothingEnabled=false;target.drawImage(scratch,-28,-44);}
      finally{target.restore();}
      return true;
    }catch(error){
      retire();console.warn('Local avatar mascot drawing failed; using built-in creature',error);
      return false;
    }
  }
  select(initial);
  return {get active(){return !!adapter;},select,draw,dispose:retire};
}
