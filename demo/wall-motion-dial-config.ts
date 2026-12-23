import {OPTION_DEFINITIONS,isOptionApplicable,normalizeOptions,type OptionDefinition,type OverlayOptions} from '../src/options';

/** Keep the tuning surface in sync with the canonical option manifest.
 * No admission, capacity, lifetime, triggers or transport controls here. */
export function motionDialFields(settings:OverlayOptions):OptionDefinition[]{
  return OPTION_DEFINITIONS.filter(def=>(def.kind==='range'||def.kind==='select')&&
    (def.section==='Wall • Movement'||def.section==='Wall • Recursive trails')&&
    isOptionApplicable(def.key,settings));
}
export function applyMotionDial(base:OverlayOptions,fields:readonly OptionDefinition[],values:Readonly<Record<string,unknown>>):OverlayOptions{
  const patch:Record<string,number|string>={};
  for(const def of fields){
    const value=values[def.key];
    if(def.kind==='range'&&typeof value==='number'&&Number.isFinite(value))patch[def.key]=value;
    if(def.kind==='select'&&typeof value==='string'&&def.choices?.some(choice=>choice.value===value))patch[def.key]=value;
  }
  return normalizeOptions({...base,...patch});
}
/** Short-lived drafts only. The Studio owns durable presets and edit history. */
export function createMotionDialVariants(base:OverlayOptions){
  const snapshots=[base,base];let index=0;
  return {
    current:()=>snapshots[index]!,index:()=>index,count:()=>snapshots.length,
    changed:()=>snapshots[index]!==base&&Object.keys(base).some(key=>snapshots[index]![key as keyof OverlayOptions]!==base[key as keyof OverlayOptions]),
    update(values:Readonly<Record<string,unknown>>){
      const current=snapshots[index]!;
      snapshots[index]=applyMotionDial(current,motionDialFields(current),values);
    },
    select(next:number){if(Number.isInteger(next)&&next>=0&&next<snapshots.length)index=next;},
    duplicate(){if(snapshots.length>=8)return false;snapshots.push(snapshots[index]!);index=snapshots.length-1;return true;},
    reset(){snapshots[index]=base;},
  };
}
