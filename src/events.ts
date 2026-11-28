import {createEventBacking,createEventMaterial,eventEntranceName,eventExitName} from './event-appearance';
import {createEventChimes,resolveChime,type EventSound,type EventChimes} from './event-chimes';
import {parseEventTemplates,applyEventTemplate,type EventTemplateValues} from './event-templates';
import type {SocialSignalV1} from '@myrqyry/chatbus';
import {
  ALERT_KINDS, parseEventOverrides, resolveEventVisual, EVENT_VISUAL_DEFAULT,
  type AlertKind, type EventAccent, type EventFamily, type EventStyle,
  type EventEntrance, type EventExit, type EventOverride, type EventVisualSettings,
} from './event-overrides';

export type {AlertKind};
export interface EventAlert {key:string|null;kind:AlertKind;title:string;message:string;tier?:string;values?:EventTemplateValues;quote?:string}
export interface EventOptions {
  durationMs?:number;
  maxQueued?:number;
  priority?:boolean;
  minCheerBits?:number;
  minRaidViewers?:number;
  minGiftCount?:number;
  charityDonations?:boolean;
  automaticRewards?:boolean;
  powerUps?:boolean;
  now?:()=>number;
  enabled?:Readonly<Partial<Record<AlertKind,boolean>>>;
  /** The overlay delays queue advancement until exit animation completes. */
  deferAdvanceOnReceive?:boolean;
}
const kinds=new Set<AlertKind>(ALERT_KINDS);
const titleByKind:Record<AlertKind,string>={
  subscription:'New subscriber', 'gift-subscription':'Gift subscriptions',
  raid:'Incoming raid',follow:'New follower',cheer:'Bits cheer',
  donation:'Donation', 'reward-redemption':'Channel reward',shoutout:'Shoutout','ad-break':'Ad break started',
};
const clean=(value:unknown,max:number):string=>
  typeof value==='string' ? value.trim().slice(0,max) : '';
const validCount=(value:unknown):number|null=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=0 ? value:null;

/** Use only source-supplied social evidence; do not infer tier, tenure or gift amounts. */
export function formatSocialAlert(signal:SocialSignalV1):EventAlert|null {
  if(!signal||typeof signal!=='object'||signal.schemaVersion!==1||signal.producer!=='chatbus'
    ||!signal.source||typeof signal.source.platform!=='string'||!signal.event)return null;
  const kind=signal.event.type as AlertKind;
  if(!kinds.has(kind))return null;
  const viewer=clean(signal.actor?.displayName||signal.actor?.username,48);
  const count=validCount(signal.measurements?.count);
  const bits=validCount(signal.measurements?.bits);
  const who=signal.subscription?.anonymous===true||signal.cheer?.anonymous===true?'An anonymous viewer':viewer || 'Someone';
  const months=validCount(signal.subscription?.months),streak=validCount(signal.subscription?.streakMonths),resub=kind==='subscription'&&signal.subscription?.phase==='resub';
  const rewardNames:Record<string,string>={single_message_bypass_sub_mode:'Bypass subscriber-only mode',send_highlighted_message:'Highlighted message',random_sub_emote_unlock:'Random subscriber emote',chosen_sub_emote_unlock:'Subscriber emote',chosen_modified_sub_emote_unlock:'Modified subscriber emote',message_effect:'Message effect',gigantify_an_emote:'Gigantic emote',celebration:'Celebration'};
  const rewardType=clean(signal.reward?.type,64),reward=clean(signal.reward?.title,100)||(Object.hasOwn(rewardNames,rewardType)?rewardNames[rewardType]:'')||'',cost=validCount(signal.reward?.cost);
  const power=kind==='reward-redemption'&&(signal.reward?.kind==='power-up'||signal.reward?.kind==='custom-power-up');
  const charity=kind==='donation'&&!!signal.charityDonation,charityName=clean(signal.charityDonation?.name,100);
  const kickAmount=validCount(signal.kickGift?.amount),kickName=clean(signal.kickGift?.name,100);
  const kickGift=kind==='donation'&&signal.source.platform==='kick'&&kickAmount!==null&&kickAmount>0;
  const tiktokGift=kind==='donation'&&signal.source.platform==='tiktok'&&signal.source.upstream==='tiktok-live';
  const target=clean(signal.shoutout?.displayName||signal.shoutout?.channelName,64);
  const direction=signal.shoutout?.direction,adDuration=validCount(signal.adBreak?.durationSeconds);
  const message=kind==='shoutout'?(direction==='sent'?(target?'Shoutout to '+target+'!':'Shoutout sent!'):(target||viewer? (target||viewer)+' gave the channel a shoutout!':'The channel received a shoutout!'))
    :kind==='ad-break'?(adDuration!==null&&adDuration>0?'A '+adDuration+'-second ad break started.':'An ad break started.')
    :charity ? who+' donated'+(clean(signal.measurements?.amount,32)&&clean(signal.measurements?.currency,12)?' '+clean(signal.measurements?.amount,32)+' '+clean(signal.measurements?.currency,12):'')+' to '+(charityName||'charity')+'!'
    : power?who+' used '+(reward||'a Power-up')+(bits!==null?' ('+bits+' Bits)':'')+'!'
    : kickGift ? who+' sent '+(kickName?kickName+' ('+kickAmount+' Kicks)':kickAmount+' Kicks')+'!'
    : tiktokGift ? (count!==null?who+' sent '+count+' gift'+(count===1?'':'s')+' on TikTok!':who+' sent a gift on TikTok!')
    : kind==='subscription' ? (resub?who+' resubscribed'+(months!==null?' · '+months+' month'+(months===1?'':'s'):'')+'!':viewer?who+' subscribed!':'New subscription!')
    : kind==='gift-subscription' ? (count!==null?who+' gifted '+count+' subscriptions!':who+' gifted a subscription!')
    : kind==='raid' ? (count!==null?who+' raided with '+count+' viewers!':who+' raided the channel!')
    : kind==='follow' ? (viewer?who+' followed the channel!':'A viewer followed the channel!')
    : kind==='cheer' ? (bits!==null?who+' cheered '+bits+' bits!':who+' cheered!')
    : kind==='donation' ? (clean(signal.measurements?.amount,32) && clean(signal.measurements?.currency,12)
      ? who+' donated '+clean(signal.measurements?.amount,32)+' '+clean(signal.measurements?.currency,12)+'!'
      : who+' sent a donation!')
    : who+' redeemed '+(reward||'a channel reward')+'!';
  const source=signal.source;
  const id=clean(signal.event.id,120);
  const key=id?JSON.stringify([source.platform,source.channelId??source.channelName??'',id]):null;
  const tier=clean(signal.event.tier,32);
  const values:EventTemplateValues={};
  for(const [field,value] of Object.entries({viewer,channel:clean(source.channelName,48),
    platform:clean(source.platform,24),tier,amount:clean(signal.measurements?.amount,32),currency:clean(signal.measurements?.currency,12),
    target,kicks:kickGift?String(kickAmount):'',gift:kickGift?kickName:'',direction:clean(direction,16),duration:adDuration!==null&&adDuration>0?String(adDuration):'',months:months!==null?String(months):'',streak:streak!==null?String(streak):'',reward,cost:cost===null?'':String(cost),count:count===null?'':String(count),bits:bits===null?'':String(bits)})){
    if(value)values[field as keyof EventTemplateValues]=value;
  }
  const quote=clean(signal.message?.text??signal.subscription?.quote??signal.cheer?.quote??(kickGift?signal.kickGift?.quote:undefined)??(kind==='reward-redemption'?signal.reward?.input:undefined),240).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  return {key,kind,title:resub?'Resubscription':kind==='shoutout'?(direction==='sent'?'Outgoing shoutout':'Incoming shoutout'):charity?'Charity donation':power?'Power-up':kickGift?'Kicks gift':tiktokGift?'TikTok gift':titleByKind[kind],message,...(tier?{tier}:{}),values,...(quote?{quote}:{})};
}

/** Pure admission + expiration. The view owns timers, not the queue. */
export function createEventQueue(options:EventOptions={}) {
  const clock=options.now??Date.now;
  let duration=Math.min(30000,Math.max(250,options.durationMs??6000));
  let maxQueued=Math.min(24,Math.max(1,options.maxQueued??8));
  let enabled=options.enabled;
  let charityDonations=options.charityDonations,automaticRewards=options.automaticRewards,powerUps=options.powerUps;
  let priority=options.priority===true;
  const threshold=(n:number|undefined)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.floor(n)):0;
  let minCheerBits=threshold(options.minCheerBits),minRaidViewers=threshold(options.minRaidViewers),minGiftCount=threshold(options.minGiftCount);
  const milestone=(alert:EventAlert)=>['raid','subscription','gift-subscription','donation'].includes(alert.kind);
  const passes=(signal:SocialSignalV1,kind:AlertKind)=>{
    const minimum=kind==='cheer'?minCheerBits:kind==='raid'?minRaidViewers:kind==='gift-subscription'?minGiftCount:0;
    const count=validCount(kind==='cheer'?signal.measurements?.bits:signal.measurements?.count);
    return minimum===0||(count!==null&&count>=minimum);
  };
  const seen=new Map<string,number>();
  const pending:EventAlert[]=[];
  let active:EventAlert|null=null,deadline=0,disposed=false,paused=false,held=0;
  function oldestVictim(){
    if(priority){const index=pending.findIndex(alert=>!milestone(alert));if(index>=0)return index;}
    return 0;
  }
  function advance(force=false) {
    if(disposed||(!force&&(paused||(active&&clock()<deadline))))return;
    const time=clock();
    if(paused){active=null;deadline=0;held=0;return;}
    const index=priority?pending.findIndex(milestone):-1;
    active=pending.splice(index>=0?index:0,1)[0]??null;
    deadline=active?time+duration:0;
  }
  function receive(signal:SocialSignalV1) {
    if(disposed||signal?.source?.origin==='replay')return false;
    const alert=formatSocialAlert(signal);
    if(!alert||!passes(signal,alert.kind))return false;
    const charity=alert.kind==='donation'&&!!signal.charityDonation;
    if(charity?(charityDonations??enabled?.donation)===false:enabled?.[alert.kind]===false)return false;
    if(alert.kind==='reward-redemption'&&(signal.reward?.kind==='automatic'&&automaticRewards===false||
      (signal.reward?.kind==='power-up'||signal.reward?.kind==='custom-power-up')&&powerUps===false))return false;
    if(alert.key&&seen.has(alert.key))return false;
    if(!options.deferAdvanceOnReceive && !paused&&active&&clock()>=deadline)advance();
    if((active||paused)&&priority&&!milestone(alert)&&pending.length>=maxQueued&&pending.every(milestone))return false;
    if(alert.key){
      seen.set(alert.key,clock());
      while(seen.size>256)seen.delete(seen.keys().next().value!);
    }
    if(!active&&!paused){active=alert;deadline=clock()+duration;}
    else {
      if(pending.length>=maxQueued)pending.splice(oldestVictim(),1);
      pending.push(alert);
    }
    return true;
  }
  return {
    receive,advance,
    snapshot:()=>active,
    deadline:()=>deadline,
    pending:()=>pending.length,
    paused:()=>paused,
    duration:()=>duration,
    remaining:()=>active?Math.max(0,paused?held:deadline-clock()):0,
    pause(){if(disposed||paused)return false;held=active?Math.max(0,deadline-clock()):0;paused=true;return true;},
    resume(){if(disposed||!paused)return false;paused=false;if(active)deadline=clock()+held;else advance(true);held=0;return true;},
    replay(alert:EventAlert){if(disposed)return false;active={...alert};deadline=clock()+duration;held=duration;return true;},
    configure(patch:EventOptions,preserveDeadline=false){
      if(patch.durationMs!==undefined){duration=Math.min(30000,Math.max(250,patch.durationMs));if(active&&!preserveDeadline){deadline=clock()+duration;if(paused)held=duration;}}
      if(patch.priority!==undefined)priority=patch.priority;
      if(patch.minCheerBits!==undefined)minCheerBits=threshold(patch.minCheerBits);
      if(patch.minRaidViewers!==undefined)minRaidViewers=threshold(patch.minRaidViewers);
      if(patch.minGiftCount!==undefined)minGiftCount=threshold(patch.minGiftCount);
      if(patch.maxQueued!==undefined){maxQueued=Math.min(24,Math.max(1,patch.maxQueued));while(pending.length>maxQueued)pending.splice(oldestVictim(),1);}
      if(patch.enabled!==undefined)enabled=patch.enabled;
      if(patch.charityDonations!==undefined)charityDonations=patch.charityDonations;
      if(patch.automaticRewards!==undefined)automaticRewards=patch.automaticRewards;
      if(patch.powerUps!==undefined)powerUps=patch.powerUps;
    },
    clear(){active=null;deadline=0;held=0;paused=false;pending.length=0;seen.clear();},
    dispose(){disposed=true;active=null;deadline=0;pending.length=0;seen.clear();},
  };
}
export interface EventPlaybackState {paused:boolean;active:boolean;pending:number;canReplay:boolean}
export interface EventOverlayOptions extends EventOptions {
  showProgress?:boolean;
  onStateChange?:(state:EventPlaybackState)=>void;
  sound?:EventSound;
  volume?:number;
  /** Preview cards are silent; the studio auditions directly on a user gesture. */
  audioEnabled?:boolean;
  audio?:EventChimes;
  templates?:string;
  showQuote?:boolean;
  fontSize?:number;
  position?:'top'|'center'|'bottom';
  style?:EventStyle;
  accent?:EventAccent;
  fontFamily?:EventFamily;
  motion?:EventEntrance;
  motionMs?:number;
  exit?:EventExit;
  exitMs?:number;
  /** Serialized or parsed type/tier rules layered over the base settings. */
  overrides?:string|readonly EventOverride[];
}
export function createEventOverlay(root:HTMLElement,options:EventOverlayOptions={}) {
  const audio=options.audio??createEventChimes();
  const audioEnabled=options.audioEnabled!==false;
  let volume=options.volume??35;
  const queue=createEventQueue({...options,deferAdvanceOnReceive:true});
  const clock=options.now??Date.now;
  const surface=document.createElement('div');
  surface.className='overlay-events';
  const materialHost=document.createElement('div');materialHost.className='overlay-event-material-host';materialHost.append(surface);
  const material=createEventMaterial(materialHost);
  let position=options.position??'center';
  const clampMs=(value:number|undefined,fallback:number)=>Math.min(1500,Math.max(100,value??fallback));
  let base:EventVisualSettings={
    sound:options.sound??EVENT_VISUAL_DEFAULT.sound,
    style:options.style??EVENT_VISUAL_DEFAULT.style,
    accent:options.accent??EVENT_VISUAL_DEFAULT.accent,
    fontFamily:options.fontFamily??EVENT_VISUAL_DEFAULT.fontFamily,
    motion:options.motion??EVENT_VISUAL_DEFAULT.motion,
    motionMs:clampMs(options.motionMs,EVENT_VISUAL_DEFAULT.motionMs),
    exit:options.exit??EVENT_VISUAL_DEFAULT.exit,
    exitMs:clampMs(options.exitMs,EVENT_VISUAL_DEFAULT.exitMs),
    fontSize:Math.min(80,Math.max(16,options.fontSize??EVENT_VISUAL_DEFAULT.fontSize)),
  };
  let overrides=parseEventOverrides(options.overrides??'');
  let templates=parseEventTemplates(options.templates).rules;
  let showQuote=options.showQuote===true;
  let showProgress=options.showProgress===true;
  const applyVisual=(visual:EventVisualSettings)=>{
    material.configure(visual.style);
    surface.dataset.position=position;
    surface.dataset.style=visual.style;
    surface.dataset.accent=visual.accent;
    surface.dataset.family=visual.fontFamily;
    surface.dataset.motion=visual.motion;
    surface.dataset.exit=visual.exit;
    surface.style.setProperty('--event-enter-duration',visual.motionMs+'ms');
    surface.style.setProperty('--event-exit-duration',visual.exitMs+'ms');
    surface.style.setProperty('--events-font',visual.fontSize+'px');
    surface.dataset.sharedEnter=String(/^(chat|wall)-/.test(eventEntranceName(visual.motion)));
    surface.dataset.sharedExit=String(/^(chat|wall)-/.test(eventExitName(visual.exit)));
    surface.style.setProperty('--event-entrance-name',eventEntranceName(visual.motion));
    surface.style.setProperty('--event-exit-name',eventExitName(visual.exit));
  };
  const visualFor=(alert:EventAlert|null):EventVisualSettings=>alert
    ? resolveEventVisual(base,overrides,alert.kind,alert.tier) : base;
  applyVisual(base);
  root.append(materialHost);
  let timer:ReturnType<typeof setTimeout>|null=null;
  let exitTimer:ReturnType<typeof setTimeout>|null=null;
  let exitCard:HTMLElement|null=null;
  let disposed=false;
  let shown:EventAlert|null=null,lastShown:EventAlert|null=null;
  const state=():EventPlaybackState=>({paused:queue.paused(),active:!!queue.snapshot(),pending:queue.pending(),canReplay:!!lastShown});
  let published='';
  const publishState=()=>{
    if(!options.onStateChange)return;
    const value=state(),key=JSON.stringify(value);
    if(key!==published){published=key;options.onStateChange(value);}
  };
  function syncProgress(reset=false){
    const card=surface.querySelector<HTMLElement>('.overlay-event-alert');
    if(!card)return;
    let bar=card.querySelector<HTMLElement>('.overlay-event-progress');
    if(!showProgress||exitCard){bar?.remove();return;}
    if(reset){bar?.remove();bar=null;}
    if(!bar){
      bar=document.createElement('span');bar.className='overlay-event-progress';bar.setAttribute('aria-hidden','true');
      bar.style.animationDuration=queue.duration()+'ms';
      bar.style.animationDelay=-Math.max(0,queue.duration()-queue.remaining())+'ms';
      card.append(bar);
    }
    if(queue.paused()){
      // Compositor animation pauses can be delayed under load. Paint the
      // exact logical remaining fraction instead; no animation while held.
      bar.style.animationName='none';
      bar.style.animationPlayState='paused';
      bar.style.transform='scaleX('+Math.min(1,queue.remaining()/queue.duration())+')';
    }else if(bar.style.animationName==='none'){
      bar.style.animationDelay=-Math.max(0,queue.duration()-queue.remaining())+'ms';
      bar.style.transform='';
      bar.style.animationPlayState='running';
      bar.style.animationName='';
    }else bar.style.animationPlayState='running';
  }
  const cancelTimers=()=>{
    if(timer!==null){clearTimeout(timer);timer=null;}
    if(exitTimer!==null){clearTimeout(exitTimer);exitTimer=null;}
    if(exitCard){exitCard.removeEventListener('animationend',onExitAnimation);exitCard=null;}
  };
  const onExitAnimation=(event:Event)=>{
    if(event.target!==exitCard || (event as AnimationEvent).animationName!==eventExitName(visualFor(queue.snapshot()).exit))return;
    finishExit();
  };
  function finishExit(){
    if(!exitCard||disposed)return;
    cancelTimers();
    queue.advance(true);
    render();
  }
  function startExit(){
    const current=queue.snapshot();
    if(disposed||exitCard||!current||queue.paused())return;
    const visual=visualFor(current);
    applyVisual(visual);
    if(visual.exit==='none' || surface.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      queue.advance(true);render();return;
    }
    const card=surface.querySelector<HTMLElement>('.overlay-event-alert');
    if(!card){queue.advance(true);render();return;}
    exitCard=card;
    card.dataset.phase='exiting';
    syncProgress();
    card.addEventListener('animationend',onExitAnimation);
    exitTimer=setTimeout(finishExit,visual.exitMs);
  }
  function updateCard(card:HTMLElement,alert:EventAlert){
    const content=applyEventTemplate(alert,templates);
    card.querySelector<HTMLElement>('.overlay-event-heading')!.textContent=content.title;
    card.querySelector<HTMLElement>('.overlay-event-message')!.textContent=content.message;
    const existing=card.querySelector<HTMLElement>('.overlay-event-quote');
    if(showQuote&&alert.quote){
      const quote=existing??document.createElement('div');
      quote.className='overlay-event-quote';quote.dir='auto';quote.textContent=alert.quote;
      if(!existing)card.append(quote);
    }else existing?.remove();
  }
  function render() {
    if(disposed)return;
    if(exitCard){publishState();return;}
    const current=queue.snapshot();
    if(current!==shown){
      shown=current;
      audio.stop();
      applyVisual(visualFor(current));
      surface.replaceChildren();
      if(current){
        lastShown=current;
        const card=document.createElement('section');
        card.className='overlay-event-alert overlay-event-material';card.dataset.messageBackground='theme';
        card.dataset.eventType=current.kind;
        const heading=document.createElement('div');
        heading.className='overlay-event-heading';
        heading.dir='auto';
        const text=document.createElement('div');
        text.className='overlay-event-message';
        text.dir='auto';
        card.append(heading,text);createEventBacking(card);
        updateCard(card,current);
        surface.append(card);
        const sound=resolveChime(visualFor(current).sound,current.kind);
        if(audioEnabled&&!queue.paused()&&sound!=='off'&&volume>0)audio.play(sound,volume);
      }
    }
    if(timer!==null){clearTimeout(timer);timer=null;}
    syncProgress();
    if(current&&!queue.paused())timer=setTimeout(()=>{timer=null;startExit();},queue.remaining());
    publishState();
  }
  return {
    receive(signal:SocialSignalV1){
      if(disposed)return;
      if(!queue.paused()&&queue.snapshot() && clock()>=queue.deadline())startExit();
      if(queue.receive(signal))render();
    },
    configure(patch:EventOverlayOptions){
      queue.configure(patch,!!exitCard);
      if(patch.showProgress!==undefined)showProgress=patch.showProgress;
      if(patch.position!==undefined)position=patch.position;
      if(patch.overrides!==undefined)overrides=parseEventOverrides(patch.overrides);
      if(patch.templates!==undefined)templates=parseEventTemplates(patch.templates).rules;
      if(patch.showQuote!==undefined)showQuote=patch.showQuote;
      if(patch.templates!==undefined||patch.showQuote!==undefined){
        const card=surface.querySelector<HTMLElement>('.overlay-event-alert');const current=queue.snapshot();
        if(card&&current)updateCard(card,current);
      }
      if(patch.volume!==undefined){volume=patch.volume;if(volume<=0)audio.stop();}
      const next={...base};
      if(patch.sound!==undefined)next.sound=patch.sound;
      if(patch.style!==undefined)next.style=patch.style;
      if(patch.accent!==undefined)next.accent=patch.accent;
      if(patch.fontFamily!==undefined)next.fontFamily=patch.fontFamily;
      if(patch.motion!==undefined)next.motion=patch.motion;
      if(patch.motionMs!==undefined)next.motionMs=clampMs(patch.motionMs,EVENT_VISUAL_DEFAULT.motionMs);
      if(patch.exit!==undefined)next.exit=patch.exit;
      if(patch.exitMs!==undefined)next.exitMs=clampMs(patch.exitMs,EVENT_VISUAL_DEFAULT.exitMs);
      if(patch.fontSize!==undefined)next.fontSize=Math.min(80,Math.max(16,patch.fontSize));
      base=next;
      if(queue.snapshot()&&resolveChime(visualFor(queue.snapshot()).sound,queue.snapshot()!.kind)==='off')audio.stop();
      applyVisual(visualFor(queue.snapshot()));
      if(patch.durationMs!==undefined||patch.showProgress!==undefined)syncProgress(true);
      render();
    },
    unlockAudio(){return audioEnabled&&volume>0&&(base.sound!=='off'||overrides.some(rule=>rule.settings.sound&&rule.settings.sound!=='off'))?audio.unlock():Promise.resolve(false);},
    state,
    pause(){if(!queue.pause())return false;audio.stop();render();return true;},
    resume(){if(!queue.resume())return false;render();return true;},
    skip(){if(disposed||!queue.snapshot())return false;audio.stop();cancelTimers();queue.advance(true);render();return true;},
    replayLast(){if(disposed||!lastShown)return false;cancelTimers();queue.replay(lastShown);render();return true;},
    clear(){audio.stop();cancelTimers();queue.clear();shown=null;lastShown=null;surface.replaceChildren();publishState();},
    snapshot:queue.snapshot,
    dispose(){if(disposed)return;disposed=true;audio.dispose();cancelTimers();queue.dispose();material.dispose();materialHost.remove();},
  };
}
