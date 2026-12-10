import {describe,expect,it} from 'vitest';
import {parseTriggerRules,serializeTriggerRules} from '../src/overlay-triggers';
import {visualEffects,visualRuleLine,newVisualRule} from '../src/visual-trigger-editor';
import {createTriggerPresentation} from '../src/trigger-presentation';
const styles=['fireworks','spiral','fountain','conga','pyramid','fling-stick','rain-bounce'] as const;
describe('wall spectacles',()=>{
 it('round trips all seven Wall effects with artwork through the existing rules and visual editor',()=>{
  for(const effect of styles){
   const line='raid -> '+effect+' art:emotes 6s';
   expect(parseTriggerRules(line,'wall').errors).toEqual([]);
   expect(serializeTriggerRules(line,'wall')).toBe(line);
   expect(visualEffects('wall')).toContain(effect);
   expect(visualRuleLine({...newVisualRule(),effect,art:true},'wall').line).toBe(line);
   expect(parseTriggerRules(line,'chat').errors).not.toEqual([]);
   expect(visualEffects('chat')).not.toContain(effect);
  }
 });
 it('mounts bounded independent paths and replaces and clears the entire cue',()=>{
  const root=document.createElement('main');document.body.append(root);
  const p=createTriggerPresentation(root);
  try{
   const signatures=new Set<string>();
   for(const effect of styles){
    p.show({effect,label:'Raid',key:'raid',durationMs:6000,artwork:['https://example.invalid/a.png']});
    const paths=Array.from(document.querySelectorAll<HTMLElement>('.overlay-spectacle-path'));
    expect(paths.length).toBeGreaterThan(12);
    expect(paths.length).toBeLessThanOrEqual(64);
    expect(document.querySelectorAll('.overlay-trigger-scene')).toHaveLength(1);
    expect(paths.every(path=>path.querySelector('img')!==null)).toBe(true);
    signatures.add(paths.map(path=>path.style.cssText).join('|'));
   }
   expect(signatures.size).toBe(styles.length);
   p.show(null);
   expect(document.querySelectorAll('.overlay-spectacle-path')).toHaveLength(0);
  }finally{p.dispose();root.remove();}
 });
});
