// Procedural sprites share the original 54-unit grid and foot anchor.
// No image assets, animation loops or per-frame random choices.
export const AVATAR_SPECIES=['bunny','cat','frog','ghost','slime','robot'] as const;
export type AvatarSpecies=typeof AVATAR_SPECIES[number];
export type AvatarSpeciesMode=AvatarSpecies|'mixed';
export function resolveAvatarSpecies(mode:unknown,seed:number):AvatarSpecies{
  if(mode==='mixed')return AVATAR_SPECIES[(seed>>>0)%AVATAR_SPECIES.length]!;
  return AVATAR_SPECIES.includes(mode as AvatarSpecies)?mode as AvatarSpecies:'bunny';
}
/** Head props stay attached to the shorter silhouettes. */
export function avatarHeadOffset(species:AvatarSpecies):number{
  return species==='slime'?13:species==='frog'?6:0;
}
export interface SpritePose{stride:number;closedEyes:boolean;gaze:number;hand:number}
export function drawAvatarSprite(ctx:CanvasRenderingContext2D,species:AvatarSpecies,color:string,pose:SpritePose){
  const p=(x:number,y:number,w:number,h:number,c=color)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const ink='#26313c',cream='#f0e3ce',blush='#eaa5a6';
  const eyes=(y:number,left=-11,right=5,w=7,h=7)=>{
    if(pose.closedEyes){p(left,y+4,w,2,ink);p(right,y+4,w,2,ink);}
    else{p(left+pose.gaze,y,w,h,ink);p(right+pose.gaze,y,w,h,ink);}
  };
  const shoes=()=>{p(-17+pose.stride,-7-(pose.stride>0?2:0),14,7,'#2d3644');p(3-pose.stride,-7-(pose.stride<0?2:0),14,7,'#2d3644');};
  switch(species){
    case 'cat':
      shoes();
      p(-23,-42,8,17);p(-15,-38,5,13);p(15,-42,8,17);p(10,-38,5,13);
      p(-21,-38,4,8,blush);p(17,-38,4,8,blush);
      p(-22,-32,44,29);p(-16,-36,32,16);p(-16,-25,32,14,cream);
      p(-28,-11,7,6);p(-28,-18,5,9);
      eyes(-21);p(-3,-13,6,3,blush);p(-1,-10,2,3,ink);
      for(const y of [-16,-11]){p(-23,y,7,2,ink);p(16,y,7,2,ink);}
      p(20,-17-pose.hand,5,9);break;
    case 'frog':
      p(-22+pose.stride,-7,19,7);p(3-pose.stride,-7,19,7);
      p(-23,-34,17,19);p(6,-34,17,19);p(-20,-28,40,25);
      p(-19,-30,10,12,cream);p(9,-30,10,12,cream);
      eyes(-28,-17,11,5,7);p(-13,-15,26,12,cream);p(-10,-13,20,2,ink);p(-13,-15,3,2,ink);p(10,-15,3,2,ink);
      p(-21,-17,5,4,blush);p(16,-17,5,4,blush);p(18,-13-pose.hand,6,8);break;
    case 'ghost':
      p(-12,-41,24,8);p(-19,-36,38,8);p(-23,-29,46,23);
      p(-23,-9,10,9);p(-8,-9,11,6);p(8,-9,15,9);
      p(-20,-5-(pose.stride>0?2:0),6,3,cream);p(12,-5-(pose.stride<0?2:0),7,3,cream);
      p(-15,-29,30,21,cream);eyes(-25);p(-3,-14,6,6,ink);p(-16,-17,5,3,blush);p(11,-17,5,3,blush);
      p(20,-17-pose.hand,7,5);break;
    case 'slime':
      p(-12,-29,24,6);p(-19,-25,38,8);p(-24,-17,48,13);p(-19,-4,38,4);
      p(-15,-23,14,3,cream);p(-19,-19,5,3,cream);
      p(-15,-16,30,12,cream);eyes(-15,-10,5,5,6);p(-3,-7,6,2,ink);
      p(-24+pose.stride,-5,7,3);p(17-pose.stride,-5,7,3);
      p(20,-13-pose.hand,5,5);break;
    case 'robot':
      shoes();p(-18,-25,36,21);p(-22,-40,44,24);p(-3,-44,6,5,ink);
      p(-5,-44,10,4,'#ec716e');p(-18,-36,36,15,cream);eyes(-32,-12,5,7,7);
      p(-10,-14,20,8,ink);p(-6,-12,4,4,'#82bce0');p(2,-12,4,4,'#6fd2aa');
      p(-27,-33,5,10,ink);p(22,-33,5,10,ink);
      p(-25,-17,7,10);p(18,-17-pose.hand,7,10);break;
    case 'bunny':
    default:
      shoes();p(-20,-41,12,20);p(8,-41,12,20);
      p(-22,-34,44,31);p(-18,-38,36,15);p(-16,-27,32,15,cream);
      eyes(-21);p(-12,-14,5,3,blush);p(9,-14,5,3,blush);p(-3,-12,7,2,'#856e78');
      p(-25,-20,5,9);p(20,-20-pose.hand,5,9);break;
  }
}
