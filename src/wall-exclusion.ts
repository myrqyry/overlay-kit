/** Rectangle in percentages of the source, or pixels after projection. */
export interface WallRect {x:number;y:number;width:number;height:number}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function normalizeWallSafeZone(input:WallRect|null|undefined):WallRect|null{
  if(!input||![input.x,input.y,input.width,input.height].every(Number.isFinite))return null;
  const x=clamp(input.x,0,100),y=clamp(input.y,0,100);
  const width=clamp(input.width,0,100-x),height=clamp(input.height,0,100-y);
  return width>0&&height>0?{x,y,width,height}:null;
}
export function projectWallSafeZone(zone:WallRect|null,width:number,height:number):WallRect|null{
  return zone?{x:zone.x*width/100,y:zone.y*height/100,width:zone.width*width/100,height:zone.height*height/100}:null;
}
export function wallRectOverlaps(a:WallRect,b:WallRect):boolean{
  return a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
}
/** Nearest legal top-left position in the four strips surrounding an obstacle.
 * Fixed number of candidates, including edge-touching and fully covered cases. */
export function outsideWallZone(body:WallRect,width:number,height:number,zone:WallRect,padding=0):{x:number;y:number}|null{
  if(![body.x,body.y,body.width,body.height,width,height,padding].every(Number.isFinite)||
    body.width<=0||body.height<=0||body.width>width||body.height>height)return null;
  const maxX=width-body.width,maxY=height-body.height;
  const x=clamp(body.x,0,maxX),y=clamp(body.y,0,maxY);
  const z={x:zone.x-padding,y:zone.y-padding,width:zone.width+2*padding,height:zone.height+2*padding};
  if(!wallRectOverlaps({...body,x,y},z))return {x,y};
  const candidates:{x:number;y:number}[]=[];
  const left=z.x-body.width,right=z.x+z.width,top=z.y-body.height,bottom=z.y+z.height;
  if(left>=0)candidates.push({x:Math.min(x,left),y});
  if(right<=maxX)candidates.push({x:Math.max(x,right),y});
  if(top>=0)candidates.push({x,y:Math.min(y,top)});
  if(bottom<=maxY)candidates.push({x,y:Math.max(y,bottom)});
  let best:{x:number;y:number}|null=null,score=Infinity;
  for(const candidate of candidates){
    const distance=(candidate.x-x)**2+(candidate.y-y)**2;
    if(distance<score){best=candidate;score=distance;}
  }
  return best;
}
/** Even-odd hole includes every child, including field filaments and trail
 * canvases. No duplicate scene or per-frame DOM geometry reads. */
export function wallZoneClip(zone:WallRect):string{
  const l=zone.x+'%',t=zone.y+'%',r=(zone.x+zone.width)+'%',b=(zone.y+zone.height)+'%';
  return 'polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, '+l+' '+t+', '+l+' '+b+', '+r+' '+b+', '+r+' '+t+', '+l+' '+t+', 0% 0%)';
}
