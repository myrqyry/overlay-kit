import {expect,it} from 'vitest';
import {mountStageLayerStack} from '../src/stage-layer-stack';
import {restoreStageLayout,reorderStageLayer} from '../src/stage-layout';
import type {OverlayEditorView} from '../src/options';
it('shows frontmost first, retains disabled layers and delegates real layout edits without rebuilding controls',()=>{
 const root=document.createElement('section');
 const names={wall:'Wall',chat:'Chat',avatars:'Avatars',events:'Events'};
 let layout=restoreStageLayout(null),enabled={wall:true,chat:true,avatars:false,events:true};
 let selected:OverlayEditorView='chat',edited:OverlayEditorView|undefined;
 const sync=()=>stack.render(layout.order,enabled,selected);
 const stack=mountStageLayerStack(root,names,{
  select(view){selected=view;sync();},
  edit(view){edited=view;},
  toggle(view){enabled={...enabled,[view]:!enabled[view]};sync();},
  reorder(view,direction){layout=reorderStageLayer(layout,view,direction,layout.order.filter(v=>enabled[v]));sync();},
 });
 sync();
 const row=(v:string)=>root.querySelector<HTMLElement>('[data-layer-view='+v+']')!;
 const button=(v:string,a:string)=>row(v).querySelector<HTMLButtonElement>('[data-layer-action='+a+']')!;
 const order=()=>Array.from(root.querySelectorAll<HTMLElement>('[data-layer-view]')).map(r=>r.dataset.layerView);
 expect(order()).toEqual(['events','chat','avatars','wall']);
 expect(button('chat','select').getAttribute('aria-pressed')).toBe('true');
 expect(button('avatars','toggle').getAttribute('aria-pressed')).toBe('false');
 expect(button('avatars','front').disabled).toBe(true);
 expect(button('events','front').disabled).toBe(true);
 const original=row('chat');
 button('chat','front').click();
 expect(order()).toEqual(['chat','events','avatars','wall']);
 expect(row('chat')).toBe(original);
 button('avatars','toggle').click();
 expect(button('avatars','toggle').getAttribute('aria-pressed')).toBe('true');
 button('avatars','select').click();
 expect(button('avatars','select').getAttribute('aria-pressed')).toBe('true');
 button('avatars','edit').click();expect(edited).toBe('avatars');
 button('avatars','toggle').click();
 expect(button('avatars','back').disabled).toBe(true);
 expect(order()).toHaveLength(4);
});
