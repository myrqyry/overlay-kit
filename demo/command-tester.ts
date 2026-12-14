import {WALL_SPECTACLES} from '../src/wall-spectacles';
import {normalizeFormationText} from '../src/wall-spectacle-formations';
import {parseTriggerRules,type TriggerView} from '../src/overlay-triggers';
import {draftFromRule,visualRuleLine} from '../src/visual-trigger-editor';
export type AuditionControl=(action:'play'|'stop',line?:string,argument?:string)=>boolean;

/** A one-rule, silent audition source. Never modifies the saved rules or
 * sends synthetic chat to the live source or any other preview. */
export function createCommandTester(view:TriggerView,audition:AuditionControl){
 const prefix=view+'-command-test-';
 const element=document.createElement('section');element.className='visual-trigger-editor command-tester';
 const title=document.createElement('strong');title.textContent='Command tester';
 const note=document.createElement('small');note.textContent='Plays on the current canvas. Silent; no live chat or rule changes.';
 const select=document.createElement('select');select.id=prefix+'select';
 const text=document.createElement('input');text.id=prefix+'text';text.type='text';text.maxLength=4;text.value='GG';text.placeholder='GG';
 const field=(name:string,input:HTMLElement)=>{const label=document.createElement('label');label.className='visual-rule-field';const caption=document.createElement('span');caption.textContent=name;label.append(caption,input);return label;};
 const textField=field('Emote lettering (1–4 letters or digits)',text);
 const play=document.createElement('button');play.type='button';play.id=prefix+'play';play.textContent='Test command';
 const stop=document.createElement('button');stop.type='button';stop.id=prefix+'stop';stop.textContent='Stop';stop.disabled=true;
 const status=document.createElement('small');status.className='visual-rule-report';status.setAttribute('role','status');
 const actions=document.createElement('div');actions.className='visual-rule-actions';actions.append(play,stop);
 element.append(title,note,field('Command',select),textField,actions,status);
 let choices=new Map<string,string>();
 let lastRules:string|undefined;
 const selected=()=>{const line=choices.get(select.value);return line?parseTriggerRules(line,view).rules[0]:undefined;};
 const stopPreview=()=>{if(!stop.disabled)audition('stop');stop.disabled=true;play.textContent='Test command';};
 const update=()=>{
  const rule=selected(),lettering=rule?.effect==='text';
  textField.hidden=!lettering;
  const valid=!lettering||!!normalizeFormationText(text.value);
  play.disabled=!rule||!valid;
  status.textContent=!rule?'Choose a command to test.':!valid?'Enter 1–4 letters or digits.':rule.key+(lettering?' '+text.value.toUpperCase():'')+' · '+rule.durationMs/1000+'s · preview only';
 };
 function sync(raw:string){
  if(raw===lastRules)return;
  const hadConfigured=Array.from(choices.keys()).some(key=>key.startsWith('rule:'));
  lastRules=raw;const previous=select.value;choices=new Map();select.replaceChildren();
  const add=(group:HTMLOptGroupElement,key:string,label:string,line:string)=>{
   choices.set(key,line);group.append(new Option(label,key));
  };
  const configured=document.createElement('optgroup');configured.label='Configured commands';
  const parsed=parseTriggerRules(raw,view);
  if(!parsed.errors.length)for(const rule of parsed.rules){
   if(rule.kind!=='command')continue;
   const line=visualRuleLine({...draftFromRule(rule),sound:'off'},view).line;
   if(line)add(configured,'rule:'+rule.key,rule.key+' → '+(rule.chatStyle??rule.palette??rule.effect),line);
  }
  if(configured.children.length)select.append(configured);
  if(view==='wall'){
   const builtins=document.createElement('optgroup');builtins.label='Built-in Wall actions';
   for(const effect of WALL_SPECTACLES)add(builtins,'builtin:'+effect,'!'+effect,'!'+effect+' -> '+effect+' @mods sound:off art:emotes 8s');
   select.append(builtins);
  }
  else{
   const builtins=document.createElement('optgroup');builtins.label='Built-in Chat actions';
   for(const effect of ['pulse','confetti','glitch','spotlight','rain'] as const){
    const art=effect==='confetti'||effect==='rain'?' art:emotes':'';
    add(builtins,'builtin:'+effect,'!'+effect,'!'+effect+' -> '+effect+' @mods sound:off'+art+' 6s');
   }
   select.append(builtins);
  }
  if(choices.has(previous)&&(hadConfigured||!configured.children.length))select.value=previous;
  stopPreview();update();
 }
 select.addEventListener('change',()=>{stopPreview();update();});
 text.addEventListener('input',()=>{stopPreview();update();});
 stop.addEventListener('click',()=>{stopPreview();update();});
 play.addEventListener('click',()=>{
  const line=choices.get(select.value),rule=selected();if(!line||!rule)return;
  const argument=rule.effect==='text'?normalizeFormationText(text.value):undefined;
  if(rule.effect==='text'&&!argument)return;
  stopPreview();
  if(audition('play',line,argument)){stop.disabled=false;play.textContent='Replay';}
 });
 sync('');
 return {element,sync,stopPreview};
}
