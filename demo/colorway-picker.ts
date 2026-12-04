import {applyColorway,COLORWAY_CHOICES,findColorway,COLORWAY_SOURCE,statusToneHint} from '../src/colorway';
const key='myrqyry-overlay-kit-studio-colorway-v1';
export function mountColorwayPicker(button:HTMLButtonElement,dialog:HTMLDialogElement,onChange:(id:string)=>void=()=>{}){
 const select=dialog.querySelector<HTMLSelectElement>('select')!;
 const swatches=dialog.querySelector<HTMLElement>('[data-colorway-swatches]')!;
 const label=dialog.querySelector<HTMLElement>('[data-colorway-label]')!;
 const credit=dialog.querySelector<HTMLElement>('[data-colorway-credit]')!;
 const tones=dialog.querySelector<HTMLElement>('[data-colorway-status-tones]')!;
 let current='original';try{current=localStorage.getItem(key)??current;}catch{}
 if(!findColorway(current))current='original';
 for(const choice of COLORWAY_CHOICES){const option=document.createElement('option');option.value=choice.value;option.textContent=choice.label;select.append(option);}
 const search=dialog.querySelector<HTMLInputElement>('input[type=search]')!;
 const filter=()=>{const term=search.value.trim().toLowerCase();for(const option of Array.from(select.options))option.hidden=option.value!==current&&!option.text.toLowerCase().includes(term);};
 let handle=applyColorway(document.documentElement,current);
 function set(id:string){
  handle.dispose();current=findColorway(id)?id:'original';handle=applyColorway(document.documentElement,current);
  select.value=current;const theme=findColorway(current);
  label.textContent=theme?.name??'Overlay Kit original';
  button.title='Colorway: '+label.textContent;
  credit.replaceChildren();
  if(theme?.credit){credit.textContent=theme.credit.creator?'Palette source: '+theme.credit.creator+' · '+theme.credit.verification:theme.credit.verification;}
  const hint=theme?statusToneHint(theme.palette,theme.dark):null;
  tones.textContent=hint?(hint.separated?'Distinct status tones':'Similar status tones')+' · minimum tone contrast '+hint.minPairContrast.toFixed(2)+':1; surface contrast '+hint.minBackgroundContrast.toFixed(2)+':1. Luminance check only; not a color-vision simulation.':'Original palette · no upstream status-tone assessment.';
  swatches.replaceChildren();
  if(theme)for(const role of ['window','dock','primary','text','success','warning','danger'] as const){
   const chip=document.createElement('span');chip.style.background=theme.palette[role];chip.title=role+': '+theme.palette[role];swatches.append(chip);
  }
  try{localStorage.setItem(key,current);}catch{}
  filter();
 }
 search.addEventListener('input',filter);select.addEventListener('change',()=>{const previous=current;set(select.value);if(current!==previous)onChange(current);});
 button.addEventListener('click',()=>{search.value='';filter();dialog.showModal();});
 dialog.querySelector('[data-close-colorway]')?.addEventListener('click',()=>dialog.close());
 dialog.querySelector<HTMLAnchorElement>('a')!.href=COLORWAY_SOURCE.url;
 set(current);
 return {get value(){return current;}};
}
