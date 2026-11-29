import type {OverlayEditorView} from '../src/options';

/** Inline sibling controls, never nested inside the interactive tab button.
 * Reveal only the active slot; keyboard and touch do not depend on hover. */
export function createWorkspaceTabActions(tabs:Record<OverlayEditorView,HTMLButtonElement>){
  const controller=new AbortController(),{signal}=controller;
  const slots=Object.fromEntries(Object.entries(tabs).map(([view,tab])=>[view,tab.parentElement!])) as Record<OverlayEditorView,HTMLElement>;
  const groups=Object.fromEntries(Object.entries(slots).map(([view,slot])=>[view,slot.querySelector<HTMLElement>('.workspace-tab-actions')!])) as Record<OverlayEditorView,HTMLElement>;
  let active:OverlayEditorView|null=null;
  const close=()=>{
    active=null;
    for(const group of Object.values(groups))group.hidden=true;
  };
  const open=(view:OverlayEditorView,focus=false)=>{
    if(active!==view){close();active=view;groups[view].hidden=false;}
    if(focus)groups[view].querySelector<HTMLElement>('input')?.focus();
  };
  for(const [view,tab] of Object.entries(tabs) as [OverlayEditorView,HTMLButtonElement][]){
    const slot=slots[view],group=groups[view];
    slot.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')open(view);},{signal});
    slot.addEventListener('pointerleave',event=>{
      if(event.pointerType!=='touch'&&active===view&&!group.contains(document.activeElement)&&!tab.matches(':focus-visible'))close();
    },{signal});
    slot.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')open(view);},{signal});
    tab.addEventListener('focus',()=>{if(tab.matches(':focus-visible'))open(view);},{signal});
    slot.addEventListener('focusout',event=>{
      if(active===view&&!slot.contains(event.relatedTarget as Node)&&!slot.matches(':hover'))close();
    },{signal});
    slot.addEventListener('keydown',event=>{
      if(event.key==='ArrowDown'&&event.target===tab){event.preventDefault();open(view,true);}
      else if(event.key==='Escape'&&active===view){
        event.preventDefault();tab.focus();close();
      }
    },{signal});
  }
  document.addEventListener('pointerdown',event=>{
    if(active&&!slots[active].contains(event.target as Node))close();
  },{signal});
  document.addEventListener('focusin',event=>{
    if(active&&!slots[active].contains(event.target as Node))close();
  },{signal});
  window.addEventListener('resize',close,{signal});
  return {close,dispose(){close();controller.abort();}};
}
