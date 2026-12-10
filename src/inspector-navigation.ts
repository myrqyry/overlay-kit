export function mountInspectorNavigation(root:HTMLElement){
 const tabs=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-inspector-tab]'));
 const panels=Array.from(root.querySelectorAll<HTMLElement>('[data-inspector-panel]'));
 let active=tabs[0]?.dataset.inspectorTab??'design';
 function select(value:string,focus=false){
  const tab=tabs.find(t=>t.dataset.inspectorTab===value);
  if(!tab)return;
  active=value;
  for(const t of tabs){const selected=t===tab;t.tabIndex=selected?0:-1;t.setAttribute('aria-selected',String(selected));}
  for(const panel of panels)panel.hidden=panel.dataset.inspectorPanel!==value;
  if(focus)tab.focus();
 }
 for(const [index,tab] of tabs.entries()){
  tab.addEventListener('click',()=>select(tab.dataset.inspectorTab!));
  tab.addEventListener('keydown',event=>{
   const offset=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
   const next=offset?(index+offset+tabs.length)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
   if(next<0)return;
   event.preventDefault();select(tabs[next]!.dataset.inspectorTab!,true);
  });
 }
 select(active);
 return {select,active:()=>active};
}
