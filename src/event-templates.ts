import {localizedAlert} from './event-localization';
import {eventInteger,type OverlayLocale} from './overlay-locale';
import {ALERT_KINDS,type AlertKind} from './event-overrides';
import type {EventAlert} from './events';

const fields=['viewer','channel','platform','count','bits','amount','currency','tier','reward','cost','target','direction','duration','months','streak','kicks','gift','notifications'] as const;
export type EventTemplateField=typeof fields[number];
export type EventTemplateValues=Partial<Record<EventTemplateField,string>>;
export interface EventTemplateRule {kind:AlertKind;field:'title'|'message';template:string}
const tokens=new Set<string>(fields);
const fieldTokenPattern=/\{([a-z]+)\}/g;
export function parseEventTemplates(input:unknown):{rules:EventTemplateRule[];errors:string[]}{
  const rules=new Map<string,EventTemplateRule>(),errors:string[]=[];
  if(typeof input!=='string')return {rules:[],errors};
  for(const [index,raw] of input.slice(0,4096).split(/\r?\n/).entries()){
    const line=raw.trim();if(!line||line.startsWith('#'))continue;
    const match=/^([a-z-]+)\s+(title|message)\s*=\s*(.+)$/.exec(line);
    const kind=match?.[1] as AlertKind,field=match?.[2] as 'title'|'message',template=match?.[3]?.trim()??'';
    const invalid=!match||!ALERT_KINDS.includes(kind)||template.length>(field==='title'?80:160)||
      [...template.matchAll(fieldTokenPattern)].some(m=>!tokens.has(m[1]!))||/[{}]/.test(template.replace(fieldTokenPattern,''));
    if(invalid){errors.push('Line '+(index+1)+': invalid template or placeholder');continue;}
    rules.set(kind+':'+field,{kind,field,template});
  }
  return {rules:[...rules.values()],errors};
}
export const serializeEventTemplates=(input:unknown):string=>parseEventTemplates(input).rules.map(r=>r.kind+' '+r.field+' = '+r.template).join('\n');
export const starterEventTemplates=()=>[
  'raid title = Welcome, {viewer}!',
  'raid message = {viewer} brought {count} viewers to {channel}.',
  'subscription title = Thanks for subscribing!',
  'cheer message = {viewer} cheered {bits} bits!',
].join('\n');
const integerFields=new Set<EventTemplateField>(['count','bits','cost','duration','months','streak','kicks','notifications']);
export function applyEventTemplate(alert:EventAlert,rules:readonly EventTemplateRule[],locale:OverlayLocale='en'):{title:string;message:string}{
  const output=localizedAlert(alert,locale);
  for(const rule of rules){
    if(rule.kind!==alert.kind)continue;
    let missing=false;
    const value=rule.template.replace(fieldTokenPattern,(_match,key:EventTemplateField)=>{
      const replacement=alert.values?.[key];
      if(replacement===undefined||replacement===''){missing=true;return '';}
      return integerFields.has(key)&&/^\d+$/.test(replacement)&&Number.isSafeInteger(Number(replacement))?eventInteger(Number(replacement),locale):replacement;
    });
    if(!missing)output[rule.field]=Array.from(value).slice(0,rule.field==='title'?120:240).join('');
  }
  return output;
}
