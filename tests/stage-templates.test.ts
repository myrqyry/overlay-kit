import {expect,it} from 'vitest';
import {STAGE_TEMPLATES,applyStageTemplate,templateLayout} from '../src/stage-templates';
import {restoreStageLayout,switchStageFormat,updateStageRegion} from '../src/stage-layout';
import {normalizeStageRegion,STAGE_VIEWS} from '../src/stage-source';
it('defines complete, independently composed landscape and portrait arrangements',()=>{
 expect(STAGE_TEMPLATES.length).toBeGreaterThanOrEqual(4);
 expect(new Set(STAGE_TEMPLATES.map(t=>t.id)).size).toBe(STAGE_TEMPLATES.length);
 for(const t of STAGE_TEMPLATES){
  for(const format of ['landscape','portrait'] as const){
   const layout=templateLayout(t,format);
   expect(layout.format).toBe(format);
   expect([...layout.order].sort()).toEqual([...STAGE_VIEWS].sort());
   for(const view of STAGE_VIEWS)expect(normalizeStageRegion(layout.regions[view])).toEqual(layout.regions[view]);
   expect(layout.alternate).toEqual(t[format==='landscape'?'portrait':'landscape']);
  }
  expect(t.landscape.regions).not.toEqual(t.portrait.regions);
 }
});
it('defaults to replacing only the active format, preserving the alternate and the input',()=>{
 const original=updateStageRegion(restoreStageLayout(null),'chat',{x:20,y:0,width:30,height:100});
 const template=STAGE_TEMPLATES[0]!;
 const next=applyStageTemplate(original,template,false);
 expect(next.regions).toEqual(template.landscape.regions);
 expect(switchStageFormat(next,'portrait').regions).toEqual(original.regions);
 expect(original.regions.chat.x).toBe(20);
 const portrait=switchStageFormat(original,'portrait');
 const both=applyStageTemplate(portrait,template,true);
 expect(both.format).toBe('portrait');
 expect(both.regions).toEqual(template.portrait.regions);
 expect(switchStageFormat(both,'landscape').regions).toEqual(template.landscape.regions);
});

it('provides title-safe and foreground-avatar stage arrangements',()=>{
 const safe=STAGE_TEMPLATES.find(t=>t.id==='title-safe-broadcast');
 expect(safe).toBeDefined();
 for(const format of ['landscape','portrait'] as const){
  for(const r of Object.values(safe![format].regions)){
   expect(r.x).toBeGreaterThanOrEqual(10);expect(r.y).toBeGreaterThanOrEqual(10);
   expect(r.x+r.width).toBeLessThanOrEqual(90);expect(r.y+r.height).toBeLessThanOrEqual(90);
  }
 }
 expect(STAGE_TEMPLATES.find(t=>t.id==='danmaku-cinema')?.landscape.order).toEqual(['wall','chat','avatars','events']);
 expect(STAGE_TEMPLATES).toHaveLength(9);
});
