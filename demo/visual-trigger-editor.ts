import type {AuditionControl} from './command-tester';
import {supportsTriggerArtwork} from '../src/wall-spectacles';
import {COLORWAY_CHOICES} from '../src/colorway';
import {VISUAL_EVENTS,visualEffects,VISUAL_SOUNDS,hasThreshold,newVisualRule,draftFromRule,readVisualRules,visualRuleLine,changeVisualRules,type VisualRuleDraft} from '../src/visual-trigger-editor';
import {parseTriggerRules,rulePriority,MAX_TRIGGER_COOLDOWN_SECONDS,type TriggerView} from '../src/overlay-triggers';
import {writeOptions,type OverlayOptions} from '../src/options';
export function createVisualTriggerEditor(raw:HTMLTextAreaElement,changed:()=>void,settings:()=>OverlayOptions,options:{view?:TriggerView;prefix?:string;onApply?:()=>void;audition?:AuditionControl}={}){
 const view=options.view??'wall',prefix=options.prefix??'visual-rule-',title=view==='chat'?'Chat':'Wall';
 const element=document.createElement('section');element.className='visual-trigger-editor';
 const control=<T extends HTMLElement>(tag:string,id:string)=>{const el=document.createElement(tag) as T;el.id=prefix+id;return el;};
 const button=(id:string,label:string)=>{const b=control<HTMLButtonElement>('button',id);b.type='button';b.textContent=label;return b;};
 const select=(id:string,choices:readonly (string|{value:string;label:string})[])=>{
  const el=control<HTMLSelectElement>('select',id);for(const choice of choices){const value=typeof choice==='string'?choice:choice.value;el.add(new Option(typeof choice==='string'?(value?value.replaceAll('-',' '):'Default'):choice.label,value));}return el;
 };
 const field=(label:string,el:HTMLElement)=>{const l=document.createElement('label');l.className='visual-rule-field';const span=document.createElement('span');span.textContent=label;l.append(span,el);return l;};
 const number=(id:string,min:number,max:number,placeholder='')=>{const e=control<HTMLInputElement>('input',id);e.type='number';e.min=String(min);e.max=String(max);e.step='1';e.placeholder=placeholder;return e;};
 const list=select('select',[]),add=button('new','New rule'),remove=button('remove','Remove');
 const top=document.createElement('div');top.className='visual-rule-top';top.append(field('Rules in draft',list),add,remove);
 const event=select('event',VISUAL_EVENTS.map(value=>({value,label:value==='tiktok-like'?'TikTok likes':value==='tiktok-share'?'TikTok share':value==='tiktok-join'?'TikTok viewer join':value.replaceAll('-',' ')}))),effect=select('effect',visualEffects(view)),palette=select('palette',COLORWAY_CHOICES);
 const identifier=control<HTMLInputElement>('input','identifier');identifier.maxLength=128;
 const access=select('access',[{value:'mods',label:'Moderators & broadcaster'},{value:'broadcaster',label:'Broadcaster only'},{value:'vip',label:'VIPs & staff'},{value:'subs',label:'Subscribers & staff'},{value:'any',label:'Everyone'}]);
 const duration=number('duration',2,12),threshold=number('threshold',1,999999999,'Any amount'),cooldown=number('cooldown',1,MAX_TRIGGER_COOLDOWN_SECONDS,'Automatic');
 const sound=select('sound',VISUAL_SOUNDS.map(value=>({value,label:value||'No explicit chime'})));
 const art=control<HTMLInputElement>('input','art');art.type='checkbox';
 const idField=field('Command / reward ID',identifier),accessField=field('Allowed users',access),thresholdField=field('Minimum count',threshold),paletteField=field('Temporary palette',palette),artField=field('Message emote particles',art);
 const fields=document.createElement('div');fields.className='visual-rule-fields';fields.append(field('When',event),field(title+' effect',effect),idField,accessField,thresholdField,paletteField,field('Duration (s)',duration),field('Cooldown (s)',cooldown),field('Chime',sound),artField);
 const report=document.createElement('p');report.id=prefix+'report';report.className='visual-rule-report';report.setAttribute('role','status');
 const save=button('save','Add to draft'),test=button('test','Preview effect'),discard=button('discard','Discard field edits');
 const actions=document.createElement('div');actions.className='visual-rule-actions';actions.append(save,test,discard);
 const preview=document.createElement('div');preview.className='visual-rule-preview';preview.hidden=true;
 const previewNote=document.createElement('small');previewNote.textContent='Synthetic '+title+' preview · silent · no live connection';
 const mount=document.createElement('div');mount.className='visual-rule-preview-mount';preview.append(previewNote,mount);
 element.append(top,fields,report,actions);if(!options.audition)element.append(preview);
 let index:number|null=null,baseline='',dirty=false,syncedText:string|undefined;
 const draft=():VisualRuleDraft=>({event:event.value,identifier:identifier.value,effect:effect.value,palette:palette.value,access:access.value,duration:duration.value,threshold:threshold.value,cooldown:cooldown.value,sound:sound.value,art:art.checked});
 let auditioning=false;
 const stopPreview=()=>{if(auditioning)options.audition?.('stop');auditioning=false;mount.replaceChildren();preview.hidden=true;};
 function update(){
  const d=draft(),valid=visualRuleLine(d,view),parsed=parseTriggerRules(raw.value,view),plan=changeVisualRules(raw.value,index,d,view);
  idField.hidden=d.event!=='command'&&d.event!=='reward-redemption';identifier.placeholder=d.event==='command'?'hype':'Optional specific reward ID';
  (idField.firstElementChild as HTMLElement).textContent=d.event==='command'?'Command name':'Reward ID (optional)';
  accessField.hidden=d.event!=='command';thresholdField.hidden=!hasThreshold(d.event);
  (thresholdField.firstElementChild as HTMLElement).textContent=d.event==='chorus'?'Distinct viewers (2–20)':d.event==='cheer'?'Minimum bits':d.event==='donation'?'Minimum Kick gift amount':d.event==='tiktok-like'?'Minimum likes in one batch':'Minimum count';
  threshold.min=d.event==='chorus'?'2':'1';threshold.max=d.event==='chorus'?'20':'999999999';threshold.placeholder=d.event==='chorus'?'Required':'Any amount';
  paletteField.hidden=d.effect!=='palette';artField.hidden=!supportsTriggerArtwork(d.effect);
  dirty=JSON.stringify(d)!==baseline;
  const rule=valid.line?parseTriggerRules(valid.line,view).rules[0]:undefined;
  report.textContent=parsed.errors.length?parsed.errors.join(' · '):valid.errors.length?valid.errors.join(' · '):plan.errors.length?plan.errors.join(' · '):'Priority '+rulePriority(rule!)+' · '+valid.line;
  report.dataset.invalid=String(!!(parsed.errors.length||valid.errors.length||plan.errors.length));
  save.disabled=plan.text===undefined||index!==null&&!dirty;test.disabled=!rule;remove.disabled=index===null||!!parsed.errors.length;discard.disabled=!dirty;list.disabled=add.disabled=dirty;raw.readOnly=dirty;remove.disabled=remove.disabled||dirty;
  save.textContent=index===null?'Add to draft':'Replace in draft';
 }
 function populate(d:VisualRuleDraft){
  event.value=d.event;identifier.value=d.identifier;effect.value=d.effect;palette.value=d.palette;access.value=d.access;duration.value=d.duration;threshold.value=d.threshold;cooldown.value=d.cooldown;sound.value=d.sound;art.checked=d.art;
  baseline=JSON.stringify(draft());update();
 }
 function sync(preferred:number|null=null){
  stopPreview();syncedText=raw.value;const rows=readVisualRules(raw.value,view);
  list.replaceChildren(new Option('New rule',''),...rows.map(({index,rule})=>new Option((rule.key==='chorus'?'chorus:'+rule.minCount:rule.key)+(rule.minCount&&rule.key!=='chorus'?' ≥ '+rule.minCount:'')+' → '+(rule.chatStyle?'style: '+rule.chatStyle:rule.palette?'palette: '+rule.palette:rule.effect),String(index))));
  const row=rows.find(r=>r.index===preferred);index=row?.index??null;list.value=index===null?'':String(index);
  populate(row?draftFromRule(row.rule):newVisualRule());
 }
 for(const field of [event,effect,identifier,palette,access,duration,threshold,cooldown,sound,art])field.addEventListener('input',()=>{update();changed();});
 list.addEventListener('change',()=>{sync(list.value===''?null:Number(list.value));changed();});
 add.addEventListener('click',()=>{sync();changed();event.focus();});
 discard.addEventListener('click',()=>{sync(index);changed();});
 function applyRule(value:VisualRuleDraft|null){
  const result=changeVisualRules(raw.value,index,value,view);if(result.text===undefined)return;
  const preferred=value?(index??readVisualRules(result.text,view).at(-1)?.index??null):null;
  raw.value=result.text;sync(preferred);options.onApply?.();changed();
 }
 save.addEventListener('click',()=>applyRule(draft()));remove.addEventListener('click',()=>applyRule(null));
 test.addEventListener('click',()=>{
  const result=visualRuleLine(draft(),view);if(!result.line)return;
  stopPreview();
  if(options.audition){auditioning=options.audition('play',result.line);return;}
  const rule=parseTriggerRules(result.line,view).rules[0]!;
  const params=new URLSearchParams(writeOptions({...settings(),[view==='wall'?'wallTriggerRules':'chatTriggerRules']:result.line,[view==='wall'?'wallCueGroup':'chatCueGroup']:0},view));
  params.set('preview','1');params.set('live','0');params.set('rulePreview','1');
  const frame=document.createElement('iframe');frame.id=prefix+'preview-frame';frame.title='Synthetic '+title+' effect preview';frame.referrerPolicy='no-referrer';
  const url=new URL(view+'.html?'+params,location.href);
  frame.addEventListener('load',()=>{if(frame.isConnected&&frame.contentDocument?.URL===url.href)frame.contentWindow?.postMessage({type:'overlay-kit-trigger-preview',kind:rule.kind,key:rule.key==='chorus'?'chorus:'+rule.minCount:rule.key},location.origin);},{once:true});
  frame.src=url.href;preview.hidden=false;mount.append(frame);
 });
 sync();
 return {element,sync,syncIfChanged(){if(syncedText!==raw.value)sync();},dirty:()=>dirty,stopPreview};
}
