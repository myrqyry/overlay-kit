import {mountSlider,type SliderProps} from 'dialkit/vanilla';
import 'dialkit/vanilla/styles.css';
import './wall-motion-dial.css';
import {motionDialFields,createMotionDialVariants} from './wall-motion-dial-config';
import type {OptionDefinition,OverlayOptions} from '../src/options';

/** Use DialKit's actual slider primitives rather than its viewport-capture
 * gallery: Studio renders the Wall inside an iframe, which that gallery omits.
 * Variant comparison uses the existing live iframe and never captures the
 * editor, starts a source writer, or creates its own persistent settings. */
export function mountWallMotionDial(target:HTMLElement,base:OverlayOptions,onDraft:(draft:OverlayOptions,changed:boolean)=>void){
  const variants=createMotionDialVariants(base);
  const root=document.createElement('div');root.className='dialkit-root wall-dial-controls';root.dataset.theme='dark';root.dataset.mode='inline';
  const bar=document.createElement('div');bar.className='wall-dial-variants';
  const select=document.createElement('select');select.id='wall-dial-variant';select.setAttribute('aria-label','Motion variation');
  const duplicate=document.createElement('button');duplicate.type='button';duplicate.textContent='Duplicate';duplicate.id='wall-dial-duplicate';
  const reset=document.createElement('button');reset.type='button';reset.textContent='Reset';reset.id='wall-dial-reset';
  bar.append(select,duplicate,reset);
  const fieldsHost=document.createElement('div');fieldsHost.className='wall-dial-fields';root.append(bar,fieldsHost);target.append(root);
  const mounted=new Map<keyof OverlayOptions,{row:HTMLElement;update:(def:OptionDefinition,draft:OverlayOptions)=>void;destroy:()=>void}>();
  let destroyed=false;
  function edit(key:keyof OverlayOptions,value:number|string){if(destroyed)return;variants.update({[key]:value});sync();}
  function mountField(def:OptionDefinition,draft:OverlayOptions){
    const row=document.createElement('div');row.dataset.dialKey=def.key;row.title=def.hint;
    fieldsHost.append(row);
    if(def.kind==='range'){
      const props=(d:OptionDefinition,s:OverlayOptions):SliderProps=>({label:d.label,value:Number(s[d.key]),min:d.min,max:d.max,step:d.step??1,unit:d.unit,onChange:value=>edit(d.key,value)});
      const slider=mountSlider(row,props(def,draft));
      return {row,update:(d:OptionDefinition,s:OverlayOptions)=>slider.update(props(d,s)),destroy:()=>{slider.destroy();row.remove();}};
    }
    const label=document.createElement('label');label.textContent=def.label;label.className='wall-dial-choice';
    const control=document.createElement('select');control.setAttribute('aria-label',def.label);
    control.replaceChildren(...(def.choices??[]).map(c=>new Option(c.label,c.value)));
    control.value=String(draft[def.key]);control.addEventListener('change',()=>edit(def.key,control.value));
    label.append(control);row.append(label);
    return {row,update:(d:OptionDefinition,s:OverlayOptions)=>{control.value=String(s[d.key]);},destroy:()=>row.remove()};
  }
  function sync(){
    if(destroyed)return;
    const draft=variants.current(),fields=motionDialFields(draft),keys=new Set(fields.map(def=>def.key));
    for(const [key,field] of mounted)if(!keys.has(key)){field.destroy();mounted.delete(key);}
    // Preserve existing slider DOM and in-progress gestures; insert only
    // fields that become applicable rather than rebuilding on every tick.
    let position=fieldsHost.firstElementChild;
    for(const def of fields){
      let field=mounted.get(def.key);
      if(!field){field=mountField(def,draft);mounted.set(def.key,field);}
      else field.update(def,draft);
      if(field.row!==position)fieldsHost.insertBefore(field.row,position);
      position=field.row.nextElementSibling;
    }
    if(select.options.length!==variants.count())select.replaceChildren(...Array.from({length:variants.count()},(_,i)=>new Option('Variation '+String.fromCharCode(65+i),String(i))));
    select.value=String(variants.index());duplicate.disabled=variants.count()>=8;
    reset.disabled=!variants.changed();onDraft(draft,variants.changed());
  }
  const onSelect=()=>{variants.select(Number(select.value));sync();};
  const onDuplicate=()=>{variants.duplicate();sync();};
  const onReset=()=>{variants.reset();sync();};
  select.addEventListener('change',onSelect);duplicate.addEventListener('click',onDuplicate);reset.addEventListener('click',onReset);
  function destroy(){
    if(destroyed)return;destroyed=true;
    select.removeEventListener('change',onSelect);duplicate.removeEventListener('click',onDuplicate);reset.removeEventListener('click',onReset);
    for(const field of mounted.values())field.destroy();mounted.clear();root.remove();
  }
  try{sync();}catch(error){destroy();throw error;}
  return {getDraft:variants.current,destroy};
}
