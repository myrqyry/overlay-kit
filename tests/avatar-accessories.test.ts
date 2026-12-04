import {expect,it,vi} from 'vitest';
import {createAvatarWorld,avatarIdentityAppearance} from '../src/avatar-world';
import {createAvatarScene} from '../src/avatar-scene';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,user:Partial<DisplayMessage['user']>={},platform='twitch'):DisplayMessage=>({id,timestamp:1,platform,channelName:'garden',sourceId:platform+':garden',user:{id:'fox',name:'Fox',username:'fox',badges:[],...user},parts:[{type:'text',text:'hi'}]});
it('uses normalized roles or native badge IDs only, in fixed priority order',()=>{
 expect(avatarIdentityAppearance(msg('1',{roles:['vip','subscriber','moderator','broadcaster'],color:'#aBc'}))).toEqual({accessory:'crown',chatColor:'#aabbcc'});
 expect(avatarIdentityAppearance(msg('2',{roles:['member']},'youtube')).accessory).toBe('scarf');
 expect(avatarIdentityAppearance(msg('3',{badges:[{provider:'twitch',id:'vip',name:'translated'}]})).accessory).toBe('gem');
 expect(avatarIdentityAppearance(msg('4',{badges:[{provider:'7tv',id:'broadcaster',name:'Broadcaster'},{provider:'twitch-source',id:'moderator',name:'Moderator'},{name:'VIP'},{provider:'kick',id:'subscriber',name:'Subscriber'}],color:'rgba(1,2,3,0.5)'}))).toEqual({accessory:null,chatColor:null});
});
it('updates and clears identity presentation on new messages without changing the deterministic base color',()=>{
 const world=createAvatarWorld();
 try{
  world.receive(msg('a',{roles:['moderator'],color:'#123456'}));
  const initial=world.snapshot()[0]!;
  expect(initial).toMatchObject({accessory:'shield',chatColor:'#123456'});
  world.receive(msg('b',{roles:['subscriber'],color:'#fedcba'}));
  expect(world.snapshot()[0]).toMatchObject({accessory:'scarf',chatColor:'#fedcba',color:initial.color,id:initial.id});
  world.receive(msg('b',{roles:['broadcaster'],color:'#ffffff'}));
  expect(world.snapshot()[0]?.accessory).toBe('scarf');
  world.receive(msg('c'));
  expect(world.snapshot()[0]).toMatchObject({accessory:null,chatColor:null,color:initial.color});
  world.receive(msg('d',{roles:['vip']},'kick'));
  expect(world.snapshot()).toHaveLength(2);
  world.removeSource('kick:garden');expect(world.snapshot()).toHaveLength(1);
 }finally{world.dispose();}
});
it('draws accessories and tint only while enabled, without replacing the actor or adding a RAF',()=>{
 const pending=new Map<number,FrameRequestCallback>();let id=0;
 vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{pending.set(++id,fn);return id;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>pending.delete(id));
 const colors:string[]=[];
 const target={fillStyle:'',fillRect(){colors.push(this.fillStyle);},measureText:()=>({width:20})};
 const ctx=new Proxy(target,{get:(t,k)=>Reflect.get(t,k)??(()=>{})});
 const spy=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const root=document.createElement('div');Object.defineProperties(root,{clientWidth:{value:500},clientHeight:{value:200}});
 const scene=createAvatarScene(root,{roleAccessories:false,viewerColors:false});
 const draw=()=>{colors.length=0;const f=[...pending.values()];pending.clear();f.forEach(fn=>fn(16));};
 try{
  scene.receive(msg('x',{roles:['broadcaster'],color:'#123456'}));const actor=scene.snapshot()[0]!;
  draw();expect(colors).not.toContain('#123456');expect(colors).not.toContain('#f4cb58');
  scene.configure({roleAccessories:true,viewerColors:true});draw();
  expect(colors).toContain('#123456');expect(colors).toContain('#f4cb58');expect(pending.size).toBe(1);
  scene.configure({roleAccessories:false,viewerColors:false});draw();
  expect(colors).toContain(actor.color);expect(colors).not.toContain('#f4cb58');
  expect(scene.snapshot()[0]?.id).toBe(actor.id);
  scene.clear();expect(pending.size).toBe(0);
 }finally{scene.dispose();spy.mockRestore();vi.unstubAllGlobals();}
});
it('round-trips opt-in settings only for avatars',()=>{
 const o=normalizeOptions({avatarRoleAccessories:true,avatarViewerColors:true});
 expect(readOptions(writeOptions(o,'avatars'),'avatars')).toMatchObject({avatarRoleAccessories:true,avatarViewerColors:true});
 expect(readOptions(writeOptions(o,'chat'),'chat')).toMatchObject({avatarRoleAccessories:false,avatarViewerColors:false});
});
