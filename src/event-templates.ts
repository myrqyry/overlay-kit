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

export interface EventTemplatePreset {
  readonly id:string;
  readonly name:string;
  readonly description:string;
  readonly templates:string;
}

/** Curated text template packs covering all nine alert kinds and template tokens. */
export const EVENT_TEMPLATE_PRESETS:readonly EventTemplatePreset[]=Object.freeze([
  Object.freeze({
    id:'editorial-broadcast',
    name:'Editorial Broadcast Copy',
    description:'Clean broadcast wording across all nine alert kinds using provider-guaranteed fields.',
    templates:[
      'subscription title = New Subscriber · {platform}',
      'subscription message = {viewer} joined {channel}.',
      'gift-subscription title = Community Gift',
      'gift-subscription message = {viewer} gifted {count} subscriptions to {channel}.',
      'raid title = Incoming Raid',
      'raid message = {viewer} arrived with {count} viewers.',
      'follow title = New Follower',
      'follow message = {viewer} is now following {channel}.',
      'cheer title = Bits Cheer',
      'cheer message = {viewer} cheered {bits} bits.',
      'donation title = Viewer Support',
      'donation message = {viewer} contributed {amount} {currency}.',
      'reward-redemption title = Channel Reward',
      'reward-redemption message = {viewer} redeemed {reward}.',
      'shoutout title = Channel Shoutout',
      'shoutout message = Spotlight on {target} via {platform}.',
      'ad-break title = Commercial Break',
      'ad-break message = {channel} started a {duration}s ad break.',
    ].join('\n'),
  }),
  Object.freeze({
    id:'rpg-tavern-log',
    name:'RPG Tavern Log',
    description:'Fantasy quest-log templates showcasing tier, tenure, streak, cost, Kicks, gift and merged-alert tokens.',
    templates:[
      'subscription title = Guild Rank {tier}',
      'subscription message = {viewer} pledged {months} months ({streak}-month streak)!',
      'gift-subscription title = Guild Bounty',
      'gift-subscription message = {viewer} triggered {notifications} gift drops for {channel}!',
      'raid title = Warband Arrival',
      'raid message = {viewer} marches in with {count} allies!',
      'cheer title = Mana Surge',
      'cheer message = {viewer} channeled {bits} bits across {notifications} bursts!',
      'donation title = Tribute Offered',
      'donation message = {viewer} bestowed {gift} ({kicks} Kicks)!',
      'reward-redemption title = Quest Redeemed',
      'reward-redemption message = {viewer} unlocked {reward} for {cost} points.',
      'shoutout title = Herald ({direction})',
      'shoutout message = Hail {target} from {channel}!',
      'ad-break title = Short Rest',
      'ad-break message = Campfire pause for {duration} seconds.',
    ].join('\n'),
  }),
  Object.freeze({
    id:'compact-ticker-copy',
    name:'Compact Ticker Copy',
    description:'Short alert headlines built for tight corner or lower-third stage regions.',
    templates:[
      'subscription title = SUB',
      'subscription message = +1 {viewer}',
      'gift-subscription title = GIFT ×{count}',
      'gift-subscription message = {viewer} gifted {count}',
      'raid title = RAID · {count}',
      'raid message = {viewer} (+{count})',
      'follow title = FOLLOW',
      'follow message = {viewer}',
      'cheer title = {bits} BITS',
      'cheer message = {viewer} · {bits}',
      'donation title = {amount} {currency}',
      'donation message = {viewer}',
      'reward-redemption title = REWARD',
      'reward-redemption message = {viewer}: {reward}',
      'shoutout title = SHOUTOUT',
      'shoutout message = {target}',
      'ad-break title = AD · {duration}s',
      'ad-break message = Back in {duration}s',
    ].join('\n'),
  }),
]);
