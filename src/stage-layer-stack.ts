import {canReorderStageLayer,restoreStageLocks,type StageFlags} from './stage-edit-guards';
import type {OverlayEditorView} from './options';
type View=OverlayEditorView;
type Actions={select(view:View):void;edit(view:View):void;toggle(view:View):void;reorder(view:View,direction:1|-1):void;lock?(view:View):void;drop?(view:View,target:View,side:"front"|"back"):void;canDrop?(view:View,target:View,side:"front"|"back"):boolean};
const icons={wall:'emoji',chat:'chat',avatars:'group',events:'sparkles'} as const;
export function mountStageLayerStack(root:HTMLElement,names:Record<View,string>,actions:Actions){
 const rows=new Map<View,{row:HTMLElement;select:HTMLButtonElement;toggle:HTMLButtonElement;front:HTMLButtonElement;back:HTMLButtonElement;lock:HTMLButtonElement;grip:HTMLElement;state:HTMLElement}>();
 let dragging:View|undefined;
 function clearDrop(){for(const {row} of rows.values())delete row.dataset.dropSide;}
 function endDrag(){dragging=undefined;clearDrop();delete root.dataset.dragging;}
 for(const view of Object.keys(names) as View[]){
  const row=document.createElement('div');row.className='stage-layer-row';row.dataset.layerView=view;
  function button(action:string,label:string,callback:()=>void){
   const b=document.createElement('button');b.type='button';b.dataset.layerAction=action;b.title=label;b.setAttribute('aria-label',label);b.addEventListener('click',callback);return b;
  }
  function icon(b:HTMLElement,name:string){const span=document.createElement('span');span.dataset.mingcute=name;span.setAttribute('aria-hidden','true');b.append(span);}
  const grip=document.createElement('span');grip.className='stage-layer-grip';grip.textContent='⋮⋮';grip.title='Drag to reorder layer';grip.setAttribute('aria-hidden','true');
  grip.addEventListener('dragstart',event=>{
   if(!grip.draggable||!event.dataTransfer){event.preventDefault();return;}
   dragging=view;root.dataset.dragging=view;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',view);
  });
  grip.addEventListener('dragend',endDrag);
  const side=(event:DragEvent)=>event.clientY<row.getBoundingClientRect().top+row.getBoundingClientRect().height/2?'front':'back';
  row.addEventListener('dragover',event=>{
   if(!dragging)return;
   const dest=side(event);clearDrop();
   if(!actions.canDrop?.(dragging,view,dest))return;
   event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';row.dataset.dropSide=dest;
  });
  row.addEventListener('dragleave',event=>{if(!(event.relatedTarget instanceof Node)||!row.contains(event.relatedTarget))delete row.dataset.dropSide;});
  row.addEventListener('drop',event=>{
   if(!dragging)return;
   event.preventDefault();const from=dragging,dest=side(event);endDrag();
   if(actions.canDrop?.(from,view,dest))actions.drop?.(from,view,dest);
  });
  const select=button('select','Select '+names[view],()=>actions.select(view));
  icon(select,icons[view]);const name=document.createElement('span');name.textContent=names[view];select.append(name);
  const state=document.createElement('small');state.className='stage-layer-state';select.append(state);
  const toggle=button('toggle','Include '+names[view]+' in stage',()=>actions.toggle(view));icon(toggle,'eye');
  const front=button('front','Move '+names[view]+' toward front',()=>actions.reorder(view,1));front.textContent='↑';
  const back=button('back','Move '+names[view]+' toward back',()=>actions.reorder(view,-1));back.textContent='↓';
  const edit=button('edit','Edit '+names[view]+' settings',()=>actions.edit(view));icon(edit,'settings');
  const lock=button('lock','Lock '+names[view]+' arrangement',()=>actions.lock?.(view));icon(lock,'lock');icon(lock,'unlock');
  row.append(grip,select,toggle,lock,front,back,edit);root.append(row);
  rows.set(view,{row,select,toggle,front,back,lock,grip,state});
 }
 return {render(order:readonly View[],enabled:Record<View,boolean>,selected:View,locks:StageFlags=restoreStageLocks(null)){
  const frontFirst=[...order].reverse();
  const focused=root.ownerDocument.activeElement as HTMLElement|null;
  // Reorder only when necessary; preserve node identity and keyboard focus.
  if(frontFirst.some((view,i)=>root.children[i]!==rows.get(view)?.row)){
   for(const view of frontFirst)root.append(rows.get(view)!.row);
   if(focused&&root.contains(focused))focused.focus({preventScroll:true});
  }
  for(const view of order){
   const r=rows.get(view)!;
   r.row.dataset.enabled=String(enabled[view]);r.row.dataset.selected=String(selected===view&&enabled[view]);
   r.select.setAttribute('aria-pressed',String(selected===view&&enabled[view]));r.select.disabled=!enabled[view];
   r.toggle.setAttribute('aria-pressed',String(enabled[view]));
   r.toggle.title=(enabled[view]?'Remove ':'Include ')+names[view]+' '+(enabled[view]?'from':'in')+' stage';
   r.row.dataset.locked=String(locks[view]);r.lock.setAttribute('aria-pressed',String(locks[view]));
   r.lock.title=(locks[view]?'Unlock ':'Lock ')+names[view]+' arrangement';
   r.front.disabled=!canReorderStageLayer(order,enabled,locks,view,1);r.back.disabled=!canReorderStageLayer(order,enabled,locks,view,-1);
   r.grip.draggable=!!actions.drop&&enabled[view]&&!locks[view]&&(!r.front.disabled||!r.back.disabled);
   r.state.textContent=enabled[view]?'': 'Off';
   if(dragging===view&&!r.grip.draggable)endDrag();
  }
 }};
}
