import {expect,it} from 'vitest';
import {parseTriggerRules} from '../src/overlay-triggers';
import {readVisualRules,visualRuleLine,changeVisualRules,draftFromRule} from '../src/visual-trigger-editor';
it('round trips all wall clauses including palettes, reward ids and chorus counts',()=>{
 const text='!hype -> confetti @broadcaster cd:20s sound:marimba art:emotes 8s\nraid >= 25 -> palette:Synthwave84 4s\nreward-redemption:AbC_1 -> pulse 5s\nchorus:5 -> rain art:emotes 6s';
 const parsed=parseTriggerRules(text,'wall');
 expect(parsed.errors).toEqual([]);
 for(const {rule} of readVisualRules(text))expect(parseTriggerRules(visualRuleLine(draftFromRule(rule)).line!,'wall').rules).toEqual([rule]);
});
it('edits a selected line without disturbing other rules or comments, and rejects invalid drafts',()=>{
 const text='# opening\nraid -> pulse 4s\n\nraid >= 20 -> confetti 8s';
 const rows=readVisualRules(text);
 const draft=draftFromRule(rows[1]!.rule);
 expect(changeVisualRules(text,rows[1]!.index,{...draft,duration:'9'}).text).toBe('# opening\nraid -> pulse 4s\n\nraid >= 20 -> confetti 9s');
 expect(changeVisualRules(text,rows[1]!.index,{...draft,duration:'13'}).text).toBeUndefined();
 expect(changeVisualRules(text,rows[0]!.index,null).text).toBe('# opening\n\nraid >= 20 -> confetti 8s');
 expect(changeVisualRules('invalid',null,draft).text).toBeUndefined();
});
it('does not exceed the existing parser limits or allow invalid thresholds',()=>{
 const draft=draftFromRule(readVisualRules('raid -> pulse 4s')[0]!.rule);
 expect(changeVisualRules(Array(24).fill('raid -> pulse 4s').join('\n'),null,draft).text).toBeUndefined();
 expect(visualRuleLine({...draft,threshold:'1.5'}).line).toBeUndefined();
 expect(visualRuleLine({...draft,event:'chorus',threshold:'1'}).line).toBeUndefined();
});

it('round trips TikTok like batches and distinct share/join selectors',()=>{
 for(const line of ['tiktok-like >= 20 -> confetti cd:15s 6s','tiktok-share -> pulse 4s','tiktok-join -> rain 5s']){
  const rule=parseTriggerRules(line,'wall').rules[0]!;
  expect(rule).toBeTruthy();
  expect(visualRuleLine(draftFromRule(rule)).line).toBe(line);
 }
});

it('uses the same editor model for Chat appearance and rejects Wall-only effects',()=>{
 const rule=parseTriggerRules('!paper -> style:paper @subs cd:600s sound:bell 5s','chat').rules[0]!;
 const draft=draftFromRule(rule);
 expect(visualRuleLine(draft,'chat').line).toBe('!paper -> style:paper @subs cd:600s sound:bell 5s');
 expect(visualRuleLine(draft,'wall').line).toBeUndefined();
 expect(visualRuleLine({...draft,effect:'bounce'},'chat').line).toBeUndefined();
 expect(changeVisualRules('# chat\nraid -> pulse 4s',1,draft,'chat').text).toBe('# chat\n!paper -> style:paper @subs cd:600s sound:bell 5s');
 expect(readVisualRules('!paper -> style:paper @mods 5s','chat')).toHaveLength(1);
});
