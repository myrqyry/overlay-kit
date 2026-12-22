import {describe,it,expect,vi} from 'vitest';
import {createLiveSourceChips} from '../demo/live-source-chips';
import {createSourceSubscriptions} from '../src/source-subscriptions';
const twitch={platform:'twitch' as const,channel:'garden'};
const kick={platform:'kick' as const,channel:'garden'};
describe('per-source chip readiness and actions',()=>{
 it('retains each chip and open menu as readiness changes and targets only the clicked source',()=>{
  const root=document.createElement('div'),menu=document.createElement('div');
  menu.hidden=true;document.body.append(root,menu);
  const action=vi.fn(),select=vi.fn();
  const chips=createLiveSourceChips({root,menu,onAction:action,onSelect:select});
  const status=new Map([['twitch:garden',{state:'connected',emotes:'ready',badges:'loading'}],['kick:garden',{state:'error',emotes:'degraded',badges:'idle'}]]);
  try{
   chips.render([twitch,kick],status,null,new Set());
   const first=root.querySelector<HTMLButtonElement>('[data-platform=twitch].live-source-chip')!;
   const second=root.querySelector<HTMLButtonElement>('[data-platform=kick].live-source-chip')!;
   expect(first.querySelectorAll('.live-status-dot')).toHaveLength(3);
   expect(Array.from(second.querySelectorAll<HTMLElement>('.live-status-dot')).map(e=>e.dataset.state)).toEqual(['error','degraded','idle']);
   second.click();expect(menu.hidden).toBe(false);expect(select).toHaveBeenCalledWith(kick);
   chips.render([twitch,kick],status,kick,new Set());
   expect(root.firstElementChild).toBe(first);
   expect(menu.hidden).toBe(false);
   vi.spyOn(root,'getBoundingClientRect').mockReturnValue(new DOMRect(0,0,200,24));
   const chipRect=vi.spyOn(second,'getBoundingClientRect').mockReturnValue(new DOMRect(120,0,70,24));
   root.dispatchEvent(new Event('scroll'));
   expect(menu.hidden).toBe(false);
   expect(menu.style.left).toBe('120px');
   chipRect.mockReturnValue(new DOMRect(205,0,70,24));
   root.dispatchEvent(new Event('scroll'));
   expect(menu.hidden).toBe(true);
   chipRect.mockReturnValue(new DOMRect(120,0,70,24));
   second.click();
   chipRect.mockReturnValue(new DOMRect(120,25,70,24));
   root.dispatchEvent(new Event('scroll'));
   expect(menu.hidden).toBe(true);
   chipRect.mockReturnValue(new DOMRect(120,0,70,24));
   second.click();
   menu.querySelector<HTMLButtonElement>('[data-action=reconnect]')!.click();
   expect(action).toHaveBeenCalledWith('reconnect',kick);
   expect(menu.hidden).toBe(true);
   first.click();chips.render([kick],status,kick,new Set());
   expect(menu.hidden).toBe(true);
  }finally{chips.dispose();root.remove();menu.remove();}
 });
 it('explains degraded emote providers and recovery in the existing readiness indicator',()=>{
  const root=document.createElement('div'),menu=document.createElement('div');
  document.body.append(root,menu);
  const chips=createLiveSourceChips({root,menu,onAction:vi.fn(),onSelect:vi.fn()});
  try{
   chips.render([twitch],new Map([['twitch:garden',{state:'connected',emotes:'degraded',emoteFailures:['7TV channel','BTTV global'],emoteRetrying:true}]]),null,new Set());
   const chip=root.querySelector<HTMLButtonElement>('.live-source-chip')!;
   expect(chip.title).toContain('7TV channel, BTTV global');
   expect(chip.title).toContain('retrying automatically');
   expect(chip.querySelectorAll<HTMLElement>('.live-status-dot')[1]!.title).toContain('7TV channel');
   chips.render([twitch],new Map([['twitch:garden',{state:'connected',emotes:'ready'}]]),null,new Set());
   expect(chip.title).not.toContain('7TV channel');
  }finally{chips.dispose();root.remove();menu.remove();}
 });
 it('shows actual provider only in the detected integration and distinguishes configured idle sources',()=>{
  const root=document.createElement('div'),menu=document.createElement('div');
  document.body.append(root,menu);
  const chips=createLiveSourceChips({root,menu,onAction:vi.fn(),onSelect:vi.fn()});
  const chip=()=>root.querySelector<HTMLButtonElement>('.live-source-chip')!;
  const label=()=>chip().querySelector<HTMLElement>('.live-source-chip-provider')!;
  try{
   chips.render([twitch],new Map(),null,new Set(),{previewEnabled:false,showProvider:false});
   expect(label().hidden).toBe(true);
   expect(chip().querySelector<HTMLElement>('.live-status-dot')!.dataset.state).toBe('idle');
   chip().click();
   expect(menu.querySelector<HTMLButtonElement>('[data-action=reconnect]')!.disabled).toBe(true);
   chips.render([twitch],new Map([['twitch:garden',{state:'connected',emotes:'ready',provider:'chatterino' as const}]]),null,new Set(),{showProvider:true});
   expect(label().hidden).toBe(false);expect(label().textContent).toBe('Chatterino');
   chips.render([twitch],new Map([['twitch:garden',{state:'connected',emotes:'ready',provider:'chatbus' as const}]]),null,new Set(),{showProvider:true});
   expect(label().textContent).toBe('Chatbus');
   chips.render([twitch],new Map([['twitch:garden',{state:'connected',emotes:'ready',provider:'chatbus' as const}]]),null,new Set(),{showProvider:false});
   expect(label().hidden).toBe(true);
  }finally{chips.dispose();root.remove();menu.remove();}
 });
 it('reconciles hosted subscriptions independently, invalidates stale callbacks and reconnects only requested source',()=>{
  const opened:string[]=[],closed:string[]=[],received:string[]=[],callbacks:((v:string)=>void)[]=[];
  const sessions=createSourceSubscriptions<string>((source,onValue)=>{
   const key=source.platform+':'+source.channel;opened.push(key);callbacks.push(onValue);
   return {dispose(){closed.push(key);}};
  },(source,value)=>received.push(source.platform+':'+value));
  sessions.sync([twitch,kick]);sessions.sync([twitch,kick]);
  sessions.reconnect(kick);callbacks[1]!('stale');callbacks[2]!('fresh');
  expect(opened).toEqual(['twitch:garden','kick:garden','kick:garden']);
  expect(closed).toEqual(['kick:garden']);expect(received).toEqual(['kick:fresh']);
  sessions.sync([kick]);expect(closed).toEqual(['kick:garden','twitch:garden']);
  sessions.dispose();expect(closed).toEqual(['kick:garden','twitch:garden','kick:garden']);
 });
});
