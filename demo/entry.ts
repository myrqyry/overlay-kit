import {liveSourceKey} from '../src/live-platform';
import {createStreamStatusWidget} from '../src/stream-status';
import {applyColorway,findColorway,readableColor} from '../src/colorway';
import {createEventMaterial} from '../src/event-appearance';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {createEngagementWidget} from '../src/engagement-widget';
import {createHypeTrainWidget} from '../src/hype-train-widget';
import {profileKey,subscribeSourceProfile} from '../src/source-profiles';
import type {OverlayEditorView} from '../src/options';
import {diffPreviewSettings} from '../src/preview-settings';
import {watchBrowserYouTubeKey} from '../src/youtube-browser-key';
import {createParentPreviewPackets} from '../src/browser-preview-packets';
import {getPreferredLiveCapability,connectPreferredSource} from '../src/browser-live-client';
import { createOverlayBridge } from '../src/bridge';
import { createEmoteChorusDetector } from '../src/emote-chorus';
import type { OverlayLiveEvent } from '../src/live';
import {createSourceSubscriptions,sourceKey} from '../src/source-subscriptions';
import { applyLiveEvent, connectLiveSource, type WireLiveStatus } from '../src/live-client';
import {normalizeViewerChannel,normalizeViewerPlatform,readViewerSources,type ViewerSource} from '../src/channel-choice';
import { createChatFeed, createEmoteWall } from '../src/views';
import { createAvatarScene } from '../src/avatar-scene';
import { createEventOverlay } from '../src/events';
import { createUserAdmissionFilter,createChatDisplayFilter } from '../src/admission';
import { createPreviewLiveGate, hasLiveSourceIntent } from '../src/preview-live';
import { sampleSocialSignal } from './sample-events';
import { normalizeOptions, readOptions, type OverlayOptions } from '../src/options';
import { sampleMessage } from './sample';
import {createPreviewAssetLibrary} from '../src/preview-asset-cache';
import {createTriggerDirector,parseTriggerRules,type TriggerEffect} from '../src/overlay-triggers';
import {createTriggerPresentation} from '../src/trigger-presentation';
import './styles.css';
import { localKickArtwork } from './local-kick-artwork';

const root = document.getElementById('overlay-root');
if (!root) throw new Error('Overlay root is missing');

let options = readOptions(location.search, document.body.dataset.view === 'wall' ? 'wall' : document.body.dataset.view === 'avatars' ? 'avatars' : document.body.dataset.view === 'events' ? 'events' : 'chat');
const preview = new URLSearchParams(location.search).get('preview') === '1';
const liveEnabled = new URLSearchParams(location.search).get('live') !== '0';
const view = document.body.dataset.view;
const sourcePalette=(v:OverlayOptions)=>view==='chat'?v.chatPalette:view==='events'?v.eventPalette:view==='wall'?v.wallPalette:view==='avatars'?v.avatarPalette:'original';
let paletteHandle=applyColorway(document.body,sourcePalette(options));
let admission=createUserAdmissionFilter(view==='wall'?options.wallIgnoredUsers
  :view==='avatars'?options.avatarIgnoredUsers:view==='chat'?options.chatIgnoredUsers:'');
const displayFilter=(value:OverlayOptions)=>createChatDisplayFilter({hideCommands:value.chatHideCommands,hideEmoteOnly:value.chatHideEmoteOnly});
let chatDisplay=displayFilter(options);
const chatSettings=(value:OverlayOptions)=>({
  kickRoleArtwork:localKickArtwork,
  themeBackground:value.chatStyle==='plain'?findColorway(value.chatPalette)?.palette.dock.slice(0,7):undefined,
  maxActive:value.max,ttlMs:value.ttl*1000,fontSize:value.font,usernameSize:value.usernameSize,identityContrast:value.identityContrast,textColorSource:value.textColorSource,emoteSize:value.size,
  googleFont:value.googleFont,showBadges:value.showBadges,emojiService:value.chatEmojiService,
  showPlatformBadges:value.showPlatformBadges,showSourceBadges:value.showSourceBadges,
  showViewerBadges:value.showViewerBadges,showRoleBadges:value.showRoleBadges,
  showSubscriberBadges:value.showSubscriberBadges,showGifterBadges:value.showGifterBadges,
  showCosmeticBadges:value.showCosmeticBadges,
  showNames:value.showNames,showTimestamp:value.showTimestamp,timestampFormat:value.timestampFormat,showChannel:value.showChannel,jumboEmotes:value.jumboEmotes,showReplies:value.showReplies,showMessageTraits:value.showMessageTraits,showCheerBits:value.showCheerBits,linkDisplay:value.linkDisplay,fontFamily:value.fontFamily,
  stroke:value.stroke,shadow:value.shadow,lineHeight:value.lineHeight,backgroundAlpha:value.backgroundAlpha,
  messageBackground:value.messageBackground,messagePaintBlur:value.messagePaintBlur,messageOutline:value.messageOutline,radius:value.radius,edgeFade:value.edgeFade,
  edgeFadeStyle:value.edgeFadeStyle,edgeFadeUnit:value.edgeFadeUnit,edgeFadePixels:value.edgeFadePixels,
  edgeFadeOpacity:value.edgeFadeOpacity,edgeFadeHold:value.edgeFadeHold,edgeFadeSteps:value.edgeFadeSteps,edgeFadePattern:value.edgeFadePattern,edgeFadePatternSize:value.edgeFadePatternSize,
  align:value.align,textAlign:value.textAlign,vertical:value.vertical,layout:value.chatLayout,nameplateStyle:value.nameplateStyle,newLineAfterUsername:value.newLineAfterUsername,stripRows:value.stripRows,
  repeatMode:value.repeatMode,repeatMatch:value.repeatMatch,repeatScope:value.repeatScope,repeatWindowMs:value.repeatWindow*1000,repeatShowCount:value.repeatShowCount,
  stylePack:value.chatStyle,spacing:value.spacing,padding:value.padding,maxMessageWidth:value.maxMessageWidth,uniformMessageWidth:value.uniformMessageWidth,
  enter:value.enter,exit:value.exit,enterMs:value.enterMs,exitMs:value.exitMs,
  deleteEffect:value.deleteEffect,deleteMs:value.deleteMs,
  letterEnter:value.letterEnter,letterEnterMs:value.letterEnterMs,letterExit:value.letterExit,
  smoothReflow:value.smoothReflow,reflowMs:value.reflowMs,
});
const wallSettings=(value:OverlayOptions)=>({
  maxActive:value.wallMax,maxPerMessage:value.wallMaxPerMessage,maxDuplicatesPerMessage:value.wallMaxDuplicates,ttlMs:value.wallTtl*1000,size:value.wallSize,motion:value.motion,
  wallSpeed:value.wallSpeed,wallDistance:value.wallDistance,spawn:value.spawn,
  emojiService:value.wallEmojiService,wallGifs:value.wallGifs,wallEnter:value.wallEnter,wallExit:value.wallExit,
  wallEnterMs:value.wallEnterMs,wallExitMs:value.wallExitMs,wallField:value.wallField,
  wallStyle:value.wallStyle,wallColor:value.wallColor,wallFinish:value.wallFinish,
});
const avatarPalettes=new Map<string,{background:string;foreground:string;accent:string}>();
const avatarPalette=(id:string)=>{
 const cached=avatarPalettes.get(id);if(cached)return cached;
 const theme=findColorway(id);if(!theme)return null;
 const p=theme.palette,background=p.dock.slice(0,7);
 const result={background,foreground:readableColor(p.text,background),accent:readableColor(p.primary,background)};avatarPalettes.set(id,result);return result;
};
const avatarSettings=(value:OverlayOptions)=>({
  maxActive:value.avatarsMax,size:value.avatarSize,activity:value.avatarActivity,showNames:value.avatarNames,
  palette:avatarPalette(value.avatarPalette),
});
const eventSettings=(value:OverlayOptions)=>({
  charityDonations:value.eventCharityDonations,automaticRewards:value.eventAutomaticRewards,powerUps:value.eventPowerUps,
  maxQueued:value.eventMaxQueued,priority:value.eventPriority,minCheerBits:value.eventMinCheerBits,minRaidViewers:value.eventMinRaidViewers,minGiftCount:value.eventMinGiftCount,
  durationMs:value.eventDuration*1000,fontSize:value.eventFont,position:value.eventPosition,
  style:value.eventStyle,accent:value.eventAccent,fontFamily:value.eventFamily,
  motion:value.eventMotion,motionMs:value.eventMotionMs,exit:value.eventExit,exitMs:value.eventExitMs,
  sound:value.eventSound,volume:value.eventVolume,
  overrides:value.eventOverrides,templates:value.eventTemplates,showQuote:value.eventShowQuote,showProgress:value.eventShowProgress,
  enabled:{subscription:value.eventSubs,'gift-subscription':value.eventSubs,follow:value.eventFollows,
    raid:value.eventRaids,cheer:value.eventCheers,donation:value.eventCheers,'reward-redemption':value.eventRewards,shoutout:value.eventShoutouts,'ad-break':value.eventAdBreaks},
});
const eventOverlay = view==='events' ? createEventOverlay(root,{...eventSettings(options),audioEnabled:!preview,onStateChange:preview?state=>window.parent.postMessage({type:"overlay-kit-event-state",state},location.origin):undefined}) : null;
const widgetHost=view==='events'?document.createElement('div'):null;
if(widgetHost){widgetHost.className='overlay-persistent-widgets';root.append(widgetHost);}
const widgetMotion=(v:OverlayOptions)=>({motion:v.eventWidgetMotion,motionMs:v.eventWidgetMotionMs,exit:v.eventWidgetExit,exitMs:v.eventWidgetExitMs});
const widgetMaterial=widgetHost?createEventMaterial(widgetHost):null;widgetMaterial?.configure(options.eventWidgetStyle);
const engagementSettings=(v:OverlayOptions)=>({poll:v.eventPoll,prediction:v.eventPrediction,goal:v.eventGoal,charity:v.eventCharity,position:v.eventEngagementPosition,...widgetMotion(v)});
const hypeSettings=(v:OverlayOptions)=>({enabled:v.eventHypeTrain,position:v.eventHypePosition,...widgetMotion(v)});
const engagementWidget=widgetHost?createEngagementWidget(widgetHost,engagementSettings(options)):null;
const pinSettings=(v:OverlayOptions)=>({enabled:v.eventPinnedMessage,position:v.eventEngagementPosition,...widgetMotion(v)});
const streamSettings=(v:OverlayOptions)=>({enabled:v.eventStreamStatus,position:v.eventEngagementPosition,...widgetMotion(v)});
const streamWidget=widgetHost?createStreamStatusWidget(widgetHost,streamSettings(options)):null;
const pinWidget=widgetHost?createPinnedMessageWidget(widgetHost,pinSettings(options)):null;
const hypeWidget=widgetHost?createHypeTrainWidget(widgetHost,hypeSettings(options)):null;
const unlockEventAudio=(event:Event)=>{
  if(!preview&&event.isTrusted&&eventOverlay)void eventOverlay.unlockAudio();
};
if(eventOverlay&&!preview){
  window.addEventListener('pointerdown',unlockEventAudio,{capture:true});
  window.addEventListener('keydown',unlockEventAudio,{capture:true});
}
const chatFeed = view==='chat' ? createChatFeed(root,chatSettings(options)) : null;
const wallFeed = view==='wall' ? createEmoteWall(root,wallSettings(options)) : null;
const avatarScene = view==='avatars' ? createAvatarScene(root,avatarSettings(options)) : null;
const consumer = chatFeed ?? wallFeed ?? avatarScene;
// Rule effects borrow existing style-pack lifecycles and restore the latest
// user-selected baseline, even if inspector settings change while active.
const triggerView=view==='chat'||view==='wall'?view:null;
const applyTriggerStyle=(effect:TriggerEffect|null)=>{
  if(chatFeed)chatFeed.configure({
    stylePack:effect==='paper'||effect==='phosphor'?effect:options.chatStyle,
  });
  if(wallFeed)wallFeed.configure({
    wallStyle:effect==='holo-foil'||effect==='ink-wash'?effect:options.wallStyle,
    motion:effect==='bounce'?'bounce':options.motion,
  });
};
const triggerPresentation=triggerView
  ?createTriggerPresentation(root,{onVisual:applyTriggerStyle}):null;
const triggerDirector=triggerView
  ?createTriggerDirector(triggerView,
    triggerView==='chat'?options.chatTriggerRules:options.wallTriggerRules,
    {onChange:cue=>triggerPresentation?.show(cue)}):null;

let chorus = view === 'wall' && options.wallChorus ? createEmoteChorusDetector() : null;
const receiveEvent = (event: OverlayLiveEvent) => {
  if(!admission.accept(event))return;
  if(event.type==='message'){
    triggerDirector?.receiveMessage(event.message);
    if(view==='chat'&&!chatDisplay.accept(event.message))return;
  }
  const cue=chorus?.observe(event);
  if(consumer)applyLiveEvent(consumer,event);
  if(consumer && cue && 'reactToChant' in consumer) consumer.reactToChant(cue.message,cue.art);
};
const bridge = view==='events' ? null : createOverlayBridge('myrqyry-overlay-kit-v1', event => {
  receiveEvent({type:'message',message:event.message});
});
const liveFeeds:{dispose():void}[]=[];
const sourceStates=new Map<string,WireLiveStatus['state']>();
const anyLiveIntent=()=>[...sourceStates.values()].some(hasLiveSourceIntent);
const seedPreview=()=>{
  if(!preview)return;
  if(eventOverlay)eventOverlay.receive(sampleSocialSignal(0));
  else {
    const cached=createPreviewAssetLibrary().profiles();
    for(let i=0;i<3;i++)receiveEvent({type:'message',message:sampleMessage(i,cached)});
  }
};
const previewGate=createPreviewLiveGate({
  preview,
  onEnter:()=>{chorus?.reset();triggerDirector?.clear();consumer?.clear();eventOverlay?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();},
  onLeave:()=>{chorus?.reset();triggerDirector?.clear();consumer?.clear();eventOverlay?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();seedPreview();},
});
const receiveLiveEvent=(event:OverlayLiveEvent)=>{
  previewGate.contentArrived();
  receiveEvent(event);
};
const receiveLiveSignal=(signal:Parameters<NonNullable<typeof eventOverlay>['receive']>[0])=>{
  if(!signal?.event||!signal.source)return;
  if(signal.event.type==='broadcast-state-reset'){
    if(signal.source.channelName){streamWidget?.removeSource(signal.source.platform+':'+signal.source.channelName.toLowerCase());pinWidget?.removeSource(signal.source.platform+':'+signal.source.channelName.toLowerCase());hypeWidget?.removeChannel(signal.source.channelName,signal.source.channelId);engagementWidget?.removeChannel(signal.source.channelName,signal.source.channelId,signal.source.platform);}
    return;
  }
  if(signal.stream){previewGate.contentArrived();streamWidget?.receive(signal);}
  if(signal.pin){previewGate.contentArrived();pinWidget?.receive(signal);}
  if(signal.event.type==='reward-catalog'||signal.event.type==='reward-update'||signal.event.type==='subscription-end'||signal.event.type==='subscription-received')return;
  previewGate.contentArrived();
  eventOverlay?.receive(signal);hypeWidget?.receive(signal);engagementWidget?.receive(signal);
  triggerDirector?.receiveSignal(signal);
};
let hostedFeeds:ReturnType<typeof createSourceSubscriptions<HostedPacket>>|null=null;
type HostedPacket={type:'event';value:OverlayLiveEvent}|{type:'status';value:WireLiveStatus}|{type:'signal';value:Parameters<NonNullable<typeof eventOverlay>['receive']>[0]};
let pendingSources:ViewerSource[]|null=null;
let activeViewerSources:ViewerSource[]=[];
let directBrowserMode=false;
const parentPackets=createParentPreviewPackets(window.parent,location.origin);
const onParentPacket=(event:MessageEvent)=>{if(preview&&window.parent!==window)parentPackets.receive(event);};
window.addEventListener('message',onParentPacket);
const stopWatchingYouTubeKey=watchBrowserYouTubeKey(()=>{
  if(!directBrowserMode||(preview&&window.parent!==window))return;
  for(const source of activeViewerSources.filter(item=>item.platform==='youtube'))hostedFeeds?.reconnect(source);
});
const onPreviewSources=(event:MessageEvent)=>{
  if(!preview||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-preview-sources'||!Array.isArray(event.data.sources))return;
  const sources:ViewerSource[]=event.data.sources.flatMap((item:unknown)=>{
    if(!item||typeof item!=='object')return [];
    const value=item as Partial<ViewerSource>;
    const platform=normalizeViewerPlatform(value.platform);
    const channel=platform?normalizeViewerChannel(value.channel,platform):null;
    return platform&&channel?[{platform,channel}]:[];
  });
  pendingSources=sources;
  hostedFeeds?.sync(sources);
  const target=event.data.reconnect as ViewerSource|undefined;
  if(target&&sources.some(source=>sourceKey(source)===sourceKey(target)))hostedFeeds?.reconnect(target);
};
window.addEventListener('message',onPreviewSources);
if(liveEnabled||(preview&&window.parent!==window)) void getPreferredLiveCapability().then(capability => {
  if(!capability)return;
  const params=new URLSearchParams(location.search);
  if(capability.mode==='hosted'||capability.mode==='browser'){
    directBrowserMode=capability.mode==='browser';
    let sources=liveEnabled?readViewerSources(params):[];
    if(liveEnabled&&!sources.length&&!params.has('source')&&!params.has('channel')){
      const platform=normalizeViewerPlatform(params.get('platform'))??capability.platform;
      const channel=normalizeViewerChannel(params.get('channel')??capability.channel,platform);
      if(channel)sources=[{platform,channel}];
    }
    const allowed=(items:readonly ViewerSource[])=>items.filter(source=>capability.platforms.includes(source.platform));
    const sessions=createSourceSubscriptions<HostedPacket>((source,receive)=>{
      if(preview&&window.parent!==window)return parentPackets.open(source,receive);
      return connectPreferredSource(capability,source,
      value=>receive({type:'event',value}),value=>receive({type:'status',value}),value=>receive({type:'signal',value}),
    );},(source,packet)=>{
      const key=sourceKey(source);
      if(packet.type==='event')receiveLiveEvent(packet.value);
      else if(packet.type==='signal')receiveLiveSignal(packet.value);
      else{
        // The mixer may report aggregate "connecting" for an actual reconnect.
        const state=packet.value.sources?.find(s=>s.platform===source.platform&&s.channel===source.channel)?.state??packet.value.state;
        if(sourceStates.get(key)!==state){
          sourceStates.set(key,state);
          if(!hasLiveSourceIntent(state)){
            pinWidget?.removeSource(key);streamWidget?.removeSource(key);
            engagementWidget?.removeChannel(source.channel,undefined,source.platform);
            if(source.platform==='twitch')hypeWidget?.removeChannel(source.channel);
          }else if((source.platform==='kick'||source.platform==='youtube')&&state!=='connected'){
            // Native polls and pins cannot be rehydrated authoritatively after a gap.
            pinWidget?.removeSource(key);engagementWidget?.removeChannel(source.channel,undefined,source.platform);
          }
          previewGate.connectivityChanged(anyLiveIntent());
        }
      }
    },source=>{
      const key=sourceKey(source);sourceStates.delete(key);
      consumer?.removeSource?.(key);pinWidget?.removeSource(key);streamWidget?.removeSource(key);
      engagementWidget?.removeChannel(source.channel,undefined,source.platform);if(source.platform==='twitch')hypeWidget?.removeChannel(source.channel);
      previewGate.connectivityChanged(anyLiveIntent());
    });
    hostedFeeds={
      sync:items=>{activeViewerSources=allowed(items);sessions.sync(activeViewerSources);},
      reconnect:source=>sessions.reconnect(source),dispose:()=>sessions.dispose(),
    };
    hostedFeeds.sync(pendingSources??sources);
    if(preview&&window.parent!==window)window.parent.postMessage({type:'overlay-kit-preview-live-ready'},location.origin);
    return;
  }
  if(!liveEnabled)return;
  liveFeeds.push(connectLiveSource(receiveLiveEvent,status=>{
    const sources=status.sources??[];
    const shouldLive=sources.length
      ? sources.some(source=>hasLiveSourceIntent(source.state))
      : hasLiveSourceIntent(status.state);
    previewGate.connectivityChanged(shouldLive);
    if(status.widgetSnapshot){hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();}
    if(status.sources){
      const active=sources.filter(s=>s.channel&&hasLiveSourceIntent(s.state));
      const key=(s:typeof sources[number])=>liveSourceKey(s.platform??'',s.channel!);
      streamWidget?.retainSources(new Set(active.map(key)));
      const confirmed=active.filter(s=>(s.platform!=='kick'&&s.platform!=='youtube')||s.state==='connected');
      pinWidget?.retainSources(new Set(confirmed.map(key)));
      engagementWidget?.retainSources(new Set(confirmed.map(key)));
      hypeWidget?.retainChannels(new Set(active.filter(s=>s.platform==='twitch').map(s=>s.channel!.toLowerCase())));
    }
  },receiveLiveSignal,{endpoint:capability.websocketPath}));
});
// A source page is empty until actual input arrives. Only the studio iframes
// request synthetic preview fixtures; ordinary OBS pages display real events only.
if(preview && liveEnabled)seedPreview();
const applySettings=(next:OverlayOptions)=>{
  const previous=options;
  options=next;
  if(sourcePalette(previous)!==sourcePalette(next)){paletteHandle.dispose();paletteHandle=applyColorway(document.body,sourcePalette(next));}
  const ignoredKey=view==='wall'?'wallIgnoredUsers':view==='avatars'?'avatarIgnoredUsers':'chatIgnoredUsers';
  if(next[ignoredKey]!==previous[ignoredKey])admission=createUserAdmissionFilter(next[ignoredKey]);
  if(next.chatHideCommands!==previous.chatHideCommands||next.chatHideEmoteOnly!==previous.chatHideEmoteOnly)chatDisplay=displayFilter(next);
  if(chatFeed){
    const patch=diffPreviewSettings(chatSettings(previous),chatSettings(next));
    if(Object.keys(patch).length){chatFeed.configure(patch);chatFeed.refreshAppearance();}
  } else if(wallFeed){
    const patch=diffPreviewSettings(wallSettings(previous),wallSettings(next));
    if(Object.keys(patch).length)wallFeed.configure(patch);
    if(next.wallChorus && !chorus)chorus=createEmoteChorusDetector();
    else if(!next.wallChorus && chorus){chorus.reset();chorus=null;}
  } else if(avatarScene){
    const patch=diffPreviewSettings(avatarSettings(previous),avatarSettings(next));
    if(Object.keys(patch).length)avatarScene.configure(patch);
  } else if(eventOverlay){
    const before=eventSettings(previous),after=eventSettings(next);
    const patch=diffPreviewSettings(before,after);
    if(!Object.keys(diffPreviewSettings(before.enabled,after.enabled)).length)delete patch.enabled;
    if(Object.keys(patch).length)eventOverlay.configure(patch);
    const engagementPatch=diffPreviewSettings(engagementSettings(previous),engagementSettings(next));
    if(Object.keys(engagementPatch).length)engagementWidget?.configure(engagementPatch);
    const streamPatch=diffPreviewSettings(streamSettings(previous),streamSettings(next));if(Object.keys(streamPatch).length)streamWidget?.configure(streamPatch);
    const pinPatch=diffPreviewSettings(pinSettings(previous),pinSettings(next));if(Object.keys(pinPatch).length)pinWidget?.configure(pinPatch);
    const hypePatch=diffPreviewSettings(hypeSettings(previous),hypeSettings(next));
    if(Object.keys(hypePatch).length)hypeWidget?.configure(hypePatch);
    if(next.eventWidgetStyle!==previous.eventWidgetStyle)widgetMaterial?.configure(next.eventWidgetStyle);
  }
  if(triggerView){
    const key=triggerView==='chat'?'chatTriggerRules':'wallTriggerRules';
    if(next[key]!==previous[key])triggerDirector?.configure(next[key]);
    else if(triggerDirector?.active()&&(next.chatStyle!==previous.chatStyle||next.wallStyle!==previous.wallStyle||next.motion!==previous.motion))
      applyTriggerStyle(triggerDirector.active()?.effect??null);
  }
};
const onPreviewSettings=(event:MessageEvent)=>{
  if(!preview||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-preview-settings')return;
  applySettings(normalizeOptions(event.data.settings));
};
window.addEventListener('message',onPreviewSettings);
const profileName=new URLSearchParams(location.search).get('profile');
const sourceProfile=!preview&&location.hostname==='127.0.0.1'&&profileName&&profileKey(view,profileName)&&typeof EventSource!=='undefined'
  ?subscribeSourceProfile(view as OverlayEditorView,profileName,applySettings,state=>{root.dataset.profileState=state;})
  :null;
if(sourceProfile){root.dataset.profileName=profileName!;root.dataset.profileState='waiting';}
// A cache-clear action refreshes only synthetic fixtures. It cannot erase
// genuine live messages or alter ordinary OBS browser sources.
const onPreviewAssetsReset=(event:MessageEvent)=>{
  if(!preview||event.source!==window.parent||event.origin!==location.origin||
    event.data?.type!=='overlay-kit-preview-assets-reset'||previewGate.isLive()||!consumer)return;
  consumer.clear();chorus?.reset();seedPreview();
};
window.addEventListener('message',onPreviewAssetsReset);
// Synthetic button events are accepted only by preview iframes, never ordinary OBS sources.
const onPreviewSignal=(event:MessageEvent)=>{
  if(!preview || !eventOverlay || event.source!==window.parent || event.origin!==location.origin)return;
  if(event.data?.type==='overlay-kit-event-control'){
    switch(event.data.action){
      case 'pause':eventOverlay.pause();break;
      case 'resume':eventOverlay.resume();break;
      case 'skip':eventOverlay.skip();break;
      case 'replay':eventOverlay.replayLast();break;
      case 'state':break;
      default:return;
    }
    window.parent.postMessage({type:'overlay-kit-event-state',state:eventOverlay.state()},location.origin);
    return;
  }
  if(!event.data || event.data.type!=='overlay-kit-event-preview')return;
  const signal:unknown=event.data.signal;
  if(!signal || typeof signal!=='object')return;
  const value=signal as ReturnType<typeof sampleSocialSignal>;
  if(value.source?.origin!=='test')return;
  if(event.data.replace===true)eventOverlay.clear();
  eventOverlay.receive(value);hypeWidget?.receive(value);engagementWidget?.receive(value);
};
window.addEventListener('message',onPreviewSignal);
// Paced test traffic stays in the owning preview iframe, never BroadcastChannel.
const onSimulatedChat=(event:MessageEvent)=>{
  if(!preview||!consumer||event.source!==window.parent||event.origin!==location.origin||
     event.data?.type!=='overlay-kit-simulated-chat')return;
  const message=event.data.message;
  if(!message||message.sourceId!=='preview:simulator'||typeof message.id!=='string'||!Array.isArray(message.parts)||!message.user)return;
  receiveEvent({type:'message',message});
};
window.addEventListener('message',onSimulatedChat);

// Explicitly synthetic manual trigger tests are accepted only from the owning
// same-origin control-room iframe, never from outside websites or live chat.
let syntheticTriggerId=0;
const onPreviewTrigger=(event:MessageEvent)=>{
  if(!preview||!triggerDirector||event.source!==window.parent||event.origin!==location.origin||
    event.data?.type!=='overlay-kit-trigger-preview')return;
  const type=event.data.kind,key=event.data.key;
  if((type!=='command'&&type!=='event')||typeof key!=='string')return;
  const configured=parseTriggerRules(triggerView==='chat'?options.chatTriggerRules:options.wallTriggerRules,
    triggerView==='chat'?'chat':'wall').rules;
  if(!configured.some(rule=>rule.kind===type&&rule.key===key))return;
  const id='synthetic-trigger-'+(++syntheticTriggerId);
  if(type==='command'){
    triggerDirector.receiveMessage({
      id,timestamp:Date.now(),sourceId:'preview:trigger',
      user:{name:'Preview moderator',username:'preview_mod',roles:['moderator'],badges:[]},
      parts:[{type:'text',text:key}],
    });
    return;
  }
  const sample=sampleSocialSignal(syntheticTriggerId);
  const rewardKey=key.startsWith('reward-redemption:')?key.slice('reward-redemption:'.length):undefined;
  triggerDirector.receiveSignal({...sample,
    ...(rewardKey?{reward:{id:rewardKey}}:{}),
    event:{...sample.event,id,type:(rewardKey?'reward-redemption':key) as typeof sample.event.type},
    source:{...sample.source,origin:'test'}});
};
window.addEventListener('message',onPreviewTrigger);
window.addEventListener('pagehide', () => {
  stopWatchingYouTubeKey();window.removeEventListener('message',onParentPacket);
  hostedFeeds?.dispose();window.removeEventListener('message',onPreviewSources);
  for(const feed of liveFeeds)feed.dispose(); bridge?.dispose();
  triggerDirector?.dispose();triggerPresentation?.dispose();
  window.removeEventListener('pointerdown',unlockEventAudio,true);window.removeEventListener('keydown',unlockEventAudio,true);
  sourceProfile?.dispose();
  consumer?.dispose(); eventOverlay?.dispose();hypeWidget?.dispose();engagementWidget?.dispose();pinWidget?.dispose();streamWidget?.dispose();widgetMaterial?.dispose();widgetHost?.remove();paletteHandle.dispose();
  window.removeEventListener('message',onPreviewSignal);
  window.removeEventListener('message',onSimulatedChat);
  window.removeEventListener('message',onPreviewTrigger);
  window.removeEventListener('message',onPreviewSettings);
  window.removeEventListener('message',onPreviewAssetsReset);
}, { once: true });
