import {afterEach,expect,it,vi} from 'vitest';
import {prefersReducedMotion,subscribeReducedMotion} from '../src/reduced-motion';
import {createConstellationField} from '../src/wall-constellation';
import {startLetterTypewriter,decorateChatLetters} from '../src/letter-motion';
import {gsap} from 'gsap';
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();vi.useRealTimers();});
function preference(){
 let reduced=false;
 const listeners=new Set<()=>void>();
 const lookup=vi.fn(()=>({get matches(){return reduced;},addEventListener:(_:string,fn:()=>void)=>listeners.add(fn),removeEventListener:(_:string,fn:()=>void)=>listeners.delete(fn)}));
 vi.stubGlobal('matchMedia',lookup);
 return {lookup,listeners,set(value:boolean){reduced=value;for(const fn of [...listeners])fn();}};
}
it('shares one query per window and one listener across active owners',()=>{
 const m=preference(),a=vi.fn(),b=vi.fn();
 const offA=subscribeReducedMotion(window,a),offB=subscribeReducedMotion(window,b);
 for(let i=0;i<100;i++)expect(prefersReducedMotion(window)).toBe(false);
 expect(m.lookup).toHaveBeenCalledTimes(1);expect(m.listeners.size).toBe(1);
 m.set(true);expect(a).toHaveBeenCalledTimes(1);expect(b).toHaveBeenCalledTimes(1);
 expect(prefersReducedMotion(window)).toBe(true);
 offA();offA();expect(m.listeners.size).toBe(1);
 offB();expect(m.listeners.size).toBe(0);
});
it('does not retain stale mock or absent browser preference and supports legacy listener API',()=>{
 vi.stubGlobal('matchMedia',undefined);expect(prefersReducedMotion(window)).toBe(false);expect(prefersReducedMotion(null)).toBe(false);
 const fn=vi.fn(),addListener=vi.fn(),removeListener=vi.fn();
 vi.stubGlobal('matchMedia',()=>({matches:true,addListener,removeListener}));
 expect(prefersReducedMotion(window)).toBe(true);
 const off=subscribeReducedMotion(window,fn);expect(addListener).toHaveBeenCalledTimes(1);off();expect(removeListener).toHaveBeenCalledWith(addListener.mock.calls[0][0]);
});
it('releases an active constellation ticker on preference change and resumes once',()=>{
 const m=preference();
 const add=vi.spyOn(gsap.ticker,'add'),remove=vi.spyOn(gsap.ticker,'remove');
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(new Proxy({},{get:()=>()=>{}}) as CanvasRenderingContext2D);
 const root=document.createElement('div'),item=document.createElement('div');root.append(item);
 const field=createConstellationField(root);
 try{
  field.track('a',item);field.anchor('a',10,10,20,20);
  field.setEnabled(true);
  const ticker=add.mock.calls.at(-1)?.[0];expect(ticker).toBeTruthy();
  m.set(true);expect(remove).toHaveBeenCalledWith(ticker);
  m.set(false);expect(add.mock.calls.filter(args=>args[0]===ticker)).toHaveLength(2);
  field.setEnabled(false);expect(m.listeners.size).toBe(0);
 }finally{field.dispose();}
});
it('reveals active typewriter text immediately when motion is reduced and releases listener',()=>{
 const m=preference(),row=document.createElement('div'),content=document.createElement('div');
 content.className='overlay-message-content';content.textContent='hello there';row.append(content);
 decorateChatLetters(content,false,true);
 const stop=startLetterTypewriter(row,320);
 try{
  expect(row.querySelector('.overlay-typewriter-caret')).toBeTruthy();
  m.set(true);expect(row.querySelector('.overlay-typewriter-caret')).toBeNull();
  expect(Array.from(row.querySelectorAll<HTMLElement>('.overlay-typewriter-step')).every(e=>e.style.display==='')).toBe(true);
  expect(m.listeners.size).toBe(0);
 }finally{stop();}
});
it('active subscriptions avoid native matches reads in hot paths',()=>{
 let reads=0,reduced=false;
 let change:(event?:MediaQueryListEvent)=>void=()=>{};
 vi.stubGlobal('matchMedia',()=>({get matches(){reads++;return reduced;},addEventListener:(_:string,fn:typeof change)=>{change=fn;},removeEventListener:()=>{}}));
 const off=subscribeReducedMotion(window,()=>{});
 try{
  const initial=reads;
  for(let i=0;i<100;i++)expect(prefersReducedMotion(window)).toBe(false);
  expect(reads).toBe(initial);
  reduced=true;change();
  expect(prefersReducedMotion(window)).toBe(true);
  expect(reads).toBe(initial+1);
 }finally{off();}
});
