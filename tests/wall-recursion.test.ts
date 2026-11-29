import {describe,it,expect,vi} from 'vitest';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import {createEmoteWall} from '../src/views';
import {feedbackBufferSize,recursivePose} from '../src/wall-recursion';
import type {DisplayMessage} from '../src/chatbus';
const packet=(id:string):DisplayMessage=>({id,timestamp:1,sourceId:'twitch:test',user:{id:'u',name:'Viewer',username:'viewer',badges:[]},parts:[{type:'emote',emote:{id:'smile',code:'smile',url:'/assets/smile.svg',overlays:[],modifiers:[]}}]});
describe('recursive wall field',()=>{
 it('persists bounded wall-only controls in the browser-source URL',()=>{
  const o=normalizeOptions({wallField:'recursion',wallTrailHalfLife:1.5,wallTrailTwist:-15,wallTrailZoom:10,wallTrailOpacity:80,wallTrailDensity:18,wallTrailResolution:65,wallTrailSpin:-1});
  expect(readOptions('?'+writeOptions(o,'wall'),'wall')).toMatchObject({wallField:'recursion',wallTrailHalfLife:1.5,wallTrailTwist:-15,wallTrailZoom:10,wallTrailOpacity:80,wallTrailDensity:18,wallTrailResolution:65,wallTrailSpin:-1});
  expect(writeOptions(o,'chat')).not.toContain('wallTrail');
  expect(normalizeOptions({wallTrailResolution:1000,wallTrailHalfLife:0,wallTrailDensity:1000})).toMatchObject({wallTrailResolution:100,wallTrailHalfLife:.2,wallTrailDensity:30});
 });
 it('caps buffer dimensions while preserving aspect ratio',()=>{
  const [w,h]=feedbackBufferSize(7680,4320,100);
  expect(w*h).toBeLessThanOrEqual(921600);expect(w).toBeLessThanOrEqual(1280);expect(w/h).toBeCloseTo(16/9,1);
  expect(feedbackBufferSize(640,360,50)).toEqual([320,180]);
 });
 it('flies in from outside and swirls and spins within the available room',()=>{
  const p={x:210,y:130,w:40,h:40,phase:0,side:-1};
  const start=recursivePose(p,0,640,360,1,90,.6);
  expect(start.x).toBeLessThan(0);
  const a=recursivePose(p,2,640,360,1,90,.6),b=recursivePose(p,2.5,640,360,1,90,.6);
  expect(a.x).not.toBe(b.x);expect(a.angle).not.toBe(b.angle);
  for(let t=1;t<20;t+=.1){const q=recursivePose(p,t,640,360,1,90,.6);expect(q.x).toBeGreaterThanOrEqual(20);expect(q.x).toBeLessThanOrEqual(620);expect(q.y).toBeGreaterThanOrEqual(20);expect(q.y).toBeLessThanOrEqual(340);}
 });
 it('never creates a canvas in the default field and falls back when a context is unavailable',()=>{
  const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  try{
   const root=document.createElement('div'),wall=createEmoteWall(root,{motion:'orbit'});
   wall.receive(packet('a'));expect(context).not.toHaveBeenCalled();
   wall.configure({wallField:'recursion'});
   expect(root.querySelector('.overlay-wall-recursion')).toBeNull();
   expect(root.querySelector('.overlay-wall-item')?.getAttribute('data-motion')).toBe('orbit');
   wall.dispose();expect(root.childElementCount).toBe(0);
  }finally{context.mockRestore();}
 });
});
