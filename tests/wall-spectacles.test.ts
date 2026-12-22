import {describe,expect,it} from 'vitest';
import {parseTriggerRules,serializeTriggerRules} from '../src/overlay-triggers';
import {visualEffects,visualRuleLine,newVisualRule} from '../src/visual-trigger-editor';
import {createTriggerPresentation} from '../src/trigger-presentation';
import {WALL_SPECTACLES as styles} from '../src/wall-spectacles';
describe('wall spectacles',()=>{
 it('round trips all Wall effects with artwork through the existing rules and visual editor',()=>{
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

it('provides a silent command pack, new choreography choices, and complete pyramid formations',async()=>{
 const {WALL_SPECTACLES,pyramidSlot}=await import('../src/wall-spectacles');
 const {TRIGGER_RULE_PRESETS}=await import('../src/overlay-triggers');
 const pack=TRIGGER_RULE_PRESETS.find(p=>p.id==='wall-command-actions')!;
 const parsed=parseTriggerRules(pack.rules,'wall');
 expect(parsed.errors).toEqual([]);
 expect(parsed.rules.map(r=>r.effect)).toEqual([...WALL_SPECTACLES]);
 expect(parsed.rules.every(r=>r.kind==='command'&&r.emoteParticles&&r.sound==='off'&&r.cooldownMs)).toBe(true);
 for(const effect of ['small-pyramid','wave','heart','code-lines','coaster','stampede'])expect(WALL_SPECTACLES).toContain(effect);
 const slots=Array.from({length:28},(_,i)=>pyramidSlot(i,7));
 expect(slots.filter(p=>p.row===6)).toHaveLength(7);
 expect(slots[0]!.x).toBe(0);expect(slots[21]!.x).toBe(-3);expect(slots[27]!.x).toBe(3);
 const root=document.createElement('main');document.body.append(root);const p=createTriggerPresentation(root);
 try{
  p.show({effect:'pyramid',label:'pyramid',key:'!pyramid',durationMs:6000});
  expect(document.querySelectorAll('[data-spectacle-role="pyramid"]')).toHaveLength(28);
  const delays=Array.from(document.querySelectorAll<HTMLElement>('[data-spectacle-role="pyramid"]')).map(x=>parseFloat(x.style.getPropertyValue('--sp-delay')));
  expect(delays[0]).toBeGreaterThan(delays[27]!);
  p.show({effect:'fireworks',label:'fireworks',key:'!fireworks',durationMs:6000});
  expect(document.querySelectorAll('[data-spectacle-role="rocket"]')).toHaveLength(3);
  expect(document.querySelectorAll('[data-spectacle-role="spark"]')).toHaveLength(54);
  expect(document.querySelectorAll('.overlay-spectacle-glyph img')).toHaveLength(57);
  expect(document.querySelectorAll('.overlay-firework-ring')).toHaveLength(3);
  const value=(el:HTMLElement,key:string)=>parseFloat(el.style.getPropertyValue('--sp-'+key));
  let lastLaunch=-1;
  for(let group=0;group<3;group++){
   const rocket=document.querySelector<HTMLElement>('[data-firework-group="'+group+'"][data-spectacle-role="rocket"]')!;
   const sparks=Array.from(document.querySelectorAll<HTMLElement>('[data-firework-group="'+group+'"][data-spectacle-role="spark"]'));
   expect(sparks).toHaveLength(18);
   expect(sparks.filter(s=>s.dataset.fireworkLayer==='inner')).toHaveLength(6);
   expect(sparks.filter(s=>s.dataset.fireworkLayer==='outer')).toHaveLength(12);
   expect(value(rocket,'delay')).toBeGreaterThan(lastLaunch);lastLaunch=value(rocket,'delay');
   const apex=value(rocket,'delay')+value(rocket,'duration');
   for(const spark of sparks){
    expect(value(spark,'cx')).toBe(value(rocket,'cx'));
    expect(value(spark,'cy')).toBe(value(rocket,'cy'));
    expect(value(spark,'delay')).toBeGreaterThanOrEqual(apex);
    expect(value(spark,'delay')+value(spark,'duration')).toBeLessThanOrEqual(6000);
   }
  }
  p.show(null);expect(document.querySelectorAll('.overlay-firework-ring')).toHaveLength(0);
 }finally{p.dispose();root.remove();}
});

it('uses recent safe same-room artwork for a plain spectacle command, without retaining it after moderation',async()=>{
 const {createTriggerDirector}=await import('../src/overlay-triggers');
 const director=createTriggerDirector('wall','!pyramid -> pyramid @mods art:emotes 6s');
 const msg=(id:string,sourceId:string,parts:any[])=>({id,timestamp:1,sourceId,user:{name:'Mod',roles:['moderator'],badges:[]},parts});
 const art={type:'emote',emote:{id:'a',code:'a',url:'https://example.invalid/a.png',overlays:[],modifiers:[],animated:false}};
 try{
  director.receiveMessage(msg('art','room-a',[art]),'flagged');
  director.receiveMessage(msg('cmd','room-b',[{type:'text',text:'!pyramid'}]),'flagged');
  expect(director.active()?.artwork).toBeUndefined();
  director.receiveMessage(msg('cmd2','room-a',[{type:'text',text:'!pyramid'}]),'flagged');
  expect(director.active()?.artwork).toEqual(['https://example.invalid/a.png']);
  director.cancelArtwork();expect(director.active()).toBeNull();
  director.configure('!pyramid -> pyramid @mods art:emotes 6s');
  director.receiveMessage(msg('cmd3','room-a',[{type:'text',text:'!pyramid'}]),'flagged');
  expect(director.active()?.artwork).toBeUndefined();
 }finally{director.dispose();}
});

it('adds five bounded coordinated actions to the silent command pack',async()=>{
 const {WALL_SPECTACLES,cubeSlot,cubeProjection,GG_SLOTS}=await import('../src/wall-spectacles');
 const {TRIGGER_RULE_PRESETS}=await import('../src/overlay-triggers');
 const effects=['cube','gg','domino','march','pyramid-collapse'] as const;
 expect(WALL_SPECTACLES).toEqual(expect.arrayContaining([...effects]));
 const pack=TRIGGER_RULE_PRESETS.find(p=>p.id==='wall-command-actions')!;
 expect(parseTriggerRules(pack.rules,'wall').rules).toHaveLength(22);
 expect(new Set(Array.from({length:26},(_,i)=>cubeSlot(i).join(','))).size).toBe(26);
 expect(Array.from({length:26},(_,i)=>cubeSlot(i)).every(p=>p.some(v=>Math.abs(v)===1))).toBe(true);
 for(let i=0;i<26;i++)for(let k=0;k<5;k++){
  const p=cubeProjection(i,k*Math.PI/4);
  expect(p.every(Number.isFinite)).toBe(true);
  expect(Math.abs(p[0]-50)).toBeLessThan(40);
  expect(Math.abs(p[1]-50)).toBeLessThan(40);
 }
 expect(GG_SLOTS.length).toBeGreaterThan(20);
 const root=document.createElement('main');document.body.append(root);const p=createTriggerPresentation(root);
 try{
  for(const effect of effects){
   p.show({effect,label:effect,key:'!'+effect,durationMs:6000});
   const paths=Array.from(document.querySelectorAll<HTMLElement>('.overlay-spectacle-path'));
   expect(paths.length).toBeGreaterThan(20);expect(paths.length).toBeLessThanOrEqual(64);
   expect(paths.every(e=>e.dataset.spectacleRole===effect)).toBe(true);
   if(effect==='domino'){
    const delays=paths.map(e=>Number.parseFloat(e.style.getPropertyValue('--sp-delay')));
    expect(delays.every((v,i)=>i===0||v>delays[i-1]!)).toBe(true);
   }
   if(effect==='pyramid-collapse')expect(paths).toHaveLength(28);
  }
 }finally{p.dispose();root.remove();}
});

it('accepts only bounded text command arguments and renders their own pixel formation',async()=>{
 const {createTriggerDirector,TRIGGER_RULE_PRESETS}=await import('../src/overlay-triggers');
 const {textFormation,normalizeFormationText}=await import('../src/wall-spectacle-formations');
 expect(normalizeFormationText('  hi  ')).toBe('HI');
 for(const input of ['hello','<b>','A B','é','A!','x'.repeat(200)])expect(normalizeFormationText(input)).toBeUndefined();
 expect(textFormation('HI').slots.length).toBe(20);
 expect(textFormation('8888').slots.length).toBeLessThanOrEqual(60);
 expect(textFormation('HI').columns).toBe(7);
 expect(parseTriggerRules(TRIGGER_RULE_PRESETS.find(p=>p.id==='wall-command-actions')!.rules,'wall').rules).toHaveLength(22);
 const director=createTriggerDirector('wall','!text -> text @mods 6s');
 const msg=(id:string,text:string,roles=['moderator'])=>({id,timestamp:1,sourceId:'room',user:{name:'Mod',roles,badges:[]},parts:[{type:'text' as const,text}]});
 try{
  expect(director.receiveMessage(msg('denied','!text HI',[]),'flagged')).toBe(false);
  expect(director.receiveMessage(msg('invalid','!text <b>'),'flagged')).toBe(false);
  expect(director.receiveMessage(msg('valid','!text hi'),'flagged')).toBe(true);
  expect(director.active()?.formationText).toBe('HI');
  const root=document.createElement('main');document.body.append(root);const p=createTriggerPresentation(root);
  try{
   p.show(director.active());
   expect(document.querySelectorAll('[data-spectacle-role="text"]')).toHaveLength(20);
   expect(document.querySelector('.overlay-trigger-label')?.textContent).not.toContain('<b>');
   director.cancelArtwork();expect(director.active()).toBeNull();
  }finally{p.dispose();root.remove();}
 }finally{director.dispose();}
});

it('uses bounded short-axis choreography for pinball, dance and orbit',async()=>{
 const {formationPose,FORMATION_COUNTS}=await import('../src/wall-spectacle-formations');
 for(const effect of ['pinball','dance','orbit'] as const){
  const count=FORMATION_COUNTS[effect];expect(count).toBeGreaterThan(12);expect(count).toBeLessThanOrEqual(36);
  for(let i=0;i<count;i++){
   const points=Array.from({length:17},(_,k)=>formationPose(effect,i,k/16));
   expect(points.every(p=>p.every(Number.isFinite)&&Math.abs(p[0]-50)<=44&&Math.abs(p[1]-50)<=44&&p[3]>0)).toBe(true);
   if(effect!=='orbit'||i!==0)expect(new Set(points.map(p=>p.slice(0,2).join(','))).size).toBeGreaterThan(3);
  }
 }
 expect(formationPose('orbit',0,0).slice(0,2)).toEqual([50,50]);
 expect(formationPose('orbit',0,.5).slice(0,2)).toEqual([50,50]);
});
