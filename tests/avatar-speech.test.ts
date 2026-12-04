import {afterEach,expect,it,vi} from 'vitest';
import {createAvatarWorld} from '../src/avatar-world';
import {createAvatarScene,avatarPlacement} from '../src/avatar-scene';
import {speechSnippet,wrapAvatarSpeech} from '../src/avatar-speech';
import {normalizeOptions,readOptions,writeOptions} from '../src/options';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,text:string,user='fox'):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:'garden',user:{id:user,name:user,badges:[]},parts:[{type:'text',text}]});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it('projects bounded text and mentions only, preserving graphemes and suppressing commands/media',()=>{
 expect(speechSnippet({...msg('a',''),parts:[{type:'text',text:' Hi  '},{type:'mention',text:'@Moss'},{type:'text',text:'\nthere! '}]})).toBe('Hi @Moss there!');
 expect(speechSnippet(msg('b','!jump'))).toBeNull();
 expect(speechSnippet(msg('c','   '))).toBeNull();
 expect(speechSnippet({...msg('d',''),parts:[{type:'media',text:'https://example.invalid',url:'https://example.invalid',mediaType:'gif'}]})).toBeNull();
 const long='👩‍🚀'.repeat(100);
 expect(speechSnippet(msg('e',long))).toBe('👩‍🚀'.repeat(63)+'…');
});
it('wraps on words, breaks long runs by grapheme, caps lines with an ellipsis',()=>{
 const measure=(s:string)=>Array.from(s).length*10;
 expect(wrapAvatarSpeech('hello world again',measure)).toEqual(['hello','world','again']);
 expect(wrapAvatarSpeech('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',measure)).toEqual(['abcdefghij','klmnopqrst','uvwxyzABC…']);
 expect(wrapAvatarSpeech('日本語の長い文章です。こんにちは',measure).every(s=>measure(s)<=100)).toBe(true);
});
it('defaults off, retains newest thought only, clears on disable and expiry',()=>{
 const w=createAvatarWorld();
 try{
  w.receive(msg('a','hello'));expect(w.snapshot()[0]?.thought).toBeNull();
  w.configure({speechBubbles:true});w.receive(msg('b','hello world'));expect(w.snapshot()[0]).toMatchObject({thought:'hello world',thoughtKind:'speech',thoughtId:'b',thoughtUrl:null});
  w.receive(msg('c','new text'));w.removeMessage('b');expect(w.snapshot()[0]?.thought).toBe('new text');
  w.configure({speechBubbles:false});expect(w.snapshot()[0]?.thought).toBeNull();
  w.configure({speechBubbles:true});w.receive(msg('d','again'));for(let i=0;i<80;i++)w.step(50);expect(w.snapshot()[0]?.thought).toBeNull();
 }finally{w.dispose();}
});
it('deletes an active bubble after 512 other message IDs and rejects its late duplicate',()=>{
 const w=createAvatarWorld({speechBubbles:true});
 try{
  w.receive(msg('a','remove me'));
  for(let i=0;i<513;i++)w.receive(msg('b'+i,'noise','other'));
  w.removeMessage('a');expect(w.snapshot().find(a=>a.name==='fox')?.thought).toBeNull();
  w.receive(msg('a','remove me'));expect(w.snapshot().find(a=>a.name==='fox')?.thought).toBeNull();
 }finally{w.dispose();}
});
it('redraws visible moderated speech synchronously and caches wrapping across frames',()=>{
 const pending=new Map<number,FrameRequestCallback>();let id=0;
 vi.stubGlobal('requestAnimationFrame',(fn:FrameRequestCallback)=>{pending.set(++id,fn);return id;});
 vi.stubGlobal('cancelAnimationFrame',(id:number)=>pending.delete(id));
 const draw=vi.fn(),measure=vi.fn((s:string)=>({width:s.length*6})),clear=vi.fn();
 const ctx=new Proxy({fillText:draw,measureText:measure,clearRect:clear},{get:(t,k)=>Reflect.get(t,k)??(()=>{})});
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const root=document.createElement('div');Object.defineProperties(root,{clientWidth:{value:600},clientHeight:{value:200}});
 const scene=createAvatarScene(root,{speechBubbles:true,showNames:false});
 const step=(time:number)=>{const frames=[...pending.values()];pending.clear();frames.forEach(fn=>fn(time));};
 try{
  scene.receive(msg('x','hello world again'));step(16);expect(draw).toHaveBeenCalled();
  const count=measure.mock.calls.length;step(32);expect(measure.mock.calls.length).toBe(count);
  draw.mockClear();clear.mockClear();scene.removeMessage('x');
  expect(clear).toHaveBeenCalledTimes(1);expect(draw).not.toHaveBeenCalled();expect(pending.size).toBe(1);
 }finally{scene.dispose();}
});
it('reserves extra headroom and round trips independent options',()=>{
 const p=avatarPlacement({x:.02},{width:120,height:90},{size:110,showNames:true,speechBubbles:true});
 expect(p.ground-p.size*2).toBeGreaterThanOrEqual(0);
 const o=normalizeOptions({avatarSpeechBubbles:true});
 expect(readOptions(writeOptions(o,'avatars'),'avatars').avatarSpeechBubbles).toBe(true);
 expect(readOptions(writeOptions(o,'chat'),'chat').avatarSpeechBubbles).toBe(false);
});
