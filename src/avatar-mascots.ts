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
const builtin:AvatarMascotPack=Object.freeze({id:'builtin',name:'Built-in creatures',description:'Use the selected procedural species.',create:()=>({draw(){}})});
const registry=createLocalStyleRegistry<AvatarMascotPack>('avatarMascot',[builtin]);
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
