import {createSessionMilestoneWidget} from '../src/session-milestones';
import {applyCrispKey,crispChatOptions} from '../src/crisp-key';
import {createLiveAnnouncements,chatAnnouncement} from '../src/accessible-announcements';
import {applyBroadcastInsets,sourceBroadcastInsets} from '../src/broadcast-safe';
import {createChoreographyBus,cueRoom,cueIdentity,type CueKind} from '../src/choreography';
import {isPriorityChatMessage} from '../src/chat-pacing';
import {filterEmoteArtwork} from '../src/emote-safety';
import {subscribeBrowserSourceProfile} from '../src/browser-source-profiles';
import {broadcastMembership,broadcastSourceRef,sourceConnectionState,widgetRetention,type WidgetRetention} from '../src/broadcast-state-policy';
import {createStreamStatusWidget} from '../src/stream-status';
import {applyColorway,findColorway,readableColor} from '../src/colorway';
import {createEventMaterial} from '../src/event-appearance';
import {createPinnedMessageWidget} from '../src/pinned-message';
import {createEngagementWidget} from '../src/engagement-widget';
import {createHypeTrainWidget} from '../src/hype-train-widget';
import {profileKey,subscribeSourceProfile} from '../src/source-profiles';
import type {OverlayEditorView} from '../src/options';
import {diffPreviewSettings} from '../src/preview-settings';
import {createParentPreviewPackets} from '../src/browser-preview-packets';
import {getPreferredLiveCapability} from '../src/browser-live-client';
import { createOverlayBridge } from '../src/bridge';
import { createEmoteChorusDetector } from '../src/emote-chorus';
import type { OverlayLiveEvent } from '../src/live';
import {sourceKey} from '../src/source-subscriptions';
import {createPreferredSourceSession} from '../src/preferred-source-session';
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
import {createRuntimeDiagnostics,diagnosticsRequested} from './runtime-diagnostics';
import './styles.css';
import { localKickArtwork } from './local-kick-artwork';

const root = document.getElementById('overlay-root');
if (!root) throw new Error('Overlay root is missing');

const portable=import.meta.env.VITE_OVERLAY_PORTABLE==='1';
const sourceSearch=portable?document.body.dataset.portableQuery??'':location.search;
let options = readOptions(sourceSearch, document.body.dataset.view === 'wall' ? 'wall' : document.body.dataset.view === 'avatars' ? 'avatars' : document.body.dataset.view === 'events' ? 'events' : 'chat');
const preview = new URLSearchParams(sourceSearch).get('preview') === '1';
const liveEnabled = new URLSearchParams(sourceSearch).get('live') !== '0';
const view = document.body.dataset.view;
applyBroadcastInsets(document.body,sourceBroadcastInsets(options,view));
const sourceCrisp=(value:OverlayOptions)=>view==='chat'?value.chatCrispKey:view==='events'?value.eventCrispKey:false;
applyCrispKey(document.body,sourceCrisp(options),view!=='chat'||options.backgroundAlpha>0);
const profileParams=new URLSearchParams(sourceSearch),profileName=profileParams.get('profile');
const sourcePalette=(v:OverlayOptions)=>view==='chat'?v.chatPalette:view==='events'?v.eventPalette:view==='wall'?v.wallPalette:view==='avatars'?v.avatarPalette:'original';
let paletteHandle=applyColorway(document.body,sourcePalette(options));
let admission=createUserAdmissionFilter(view==='wall'?options.wallIgnoredUsers
  :view==='avatars'?options.avatarIgnoredUsers:view==='chat'?options.chatIgnoredUsers:'');
const displayFilter=(value:OverlayOptions)=>createChatDisplayFilter({hideCommands:value.chatHideCommands,hideEmoteOnly:value.chatHideEmoteOnly});
let chatDisplay=displayFilter(options);
const emoteSafetyKey=view==='wall'?'wallEmoteSafety':view==='avatars'?'avatarEmoteSafety':'chatEmoteSafety';
const chatSettings=(saved:OverlayOptions)=>{const value=crispChatOptions(saved);return ({
  kickRoleArtwork:localKickArtwork,
  themeBackground:value.chatStyle==='plain'?findColorway(value.chatPalette)?.palette.dock.slice(0,7):undefined,
  maxActive:value.max,pacingRate:value.chatPacingRate,ttlMs:value.ttl*1000,fontSize:value.font,usernameSize:value.usernameSize,identityContrast:value.identityContrast,textColorSource:value.textColorSource,emoteSize:value.size,
  googleFont:value.googleFont,fontWeight:value.fontWeight,letterSpacing:value.letterSpacing,showBadges:value.showBadges,emojiService:value.chatEmojiService,
  showPlatformBadges:value.showPlatformBadges,badgeOrder:value.badgeOrder,ffzBotPair:value.ffzBotPair,platformStripe:value.platformStripe,showSourceBadges:value.showSourceBadges,
  showViewerBadges:value.showViewerBadges,showRoleBadges:value.showRoleBadges,
  showSubscriberBadges:value.showSubscriberBadges,showGifterBadges:value.showGifterBadges,
  showCosmeticBadges:value.showCosmeticBadges,
  showNames:value.showNames,showTimestamp:value.showTimestamp,timestampFormat:value.timestampFormat,timestampLocale:value.chatTimestampLocale,showChannel:value.showChannel,jumboEmotes:value.jumboEmotes,showReplies:value.showReplies,showMessageTraits:value.showMessageTraits,showCheerBits:value.showCheerBits,linkDisplay:value.linkDisplay,fontFamily:value.fontFamily,
  stroke:value.stroke,shadow:value.shadow,lineHeight:value.lineHeight,backgroundAlpha:value.backgroundAlpha,
  messageBackground:value.messageBackground,messagePaintBlur:value.messagePaintBlur,messageOutline:value.messageOutline,radius:value.radius,edgeFade:value.edgeFade,
  edgeFadeStyle:value.edgeFadeStyle,edgeFadeUnit:value.edgeFadeUnit,edgeFadePixels:value.edgeFadePixels,
  edgeFadeOpacity:value.edgeFadeOpacity,edgeFadeHold:value.edgeFadeHold,edgeFadeSteps:value.edgeFadeSteps,edgeFadePattern:value.edgeFadePattern,edgeFadePatternSize:value.edgeFadePatternSize,
  align:value.align,textAlign:value.textAlign,vertical:value.vertical,layout:value.chatLayout,nameplateStyle:value.nameplateStyle,newLineAfterUsername:value.newLineAfterUsername,stripRows:value.stripRows,
  repeatMode:value.repeatMode,repeatMatch:value.repeatMatch,repeatScope:value.repeatScope,repeatWindowMs:value.repeatWindow*1000,repeatShowCount:value.repeatShowCount,repeatStackNames:value.repeatStackNames,repeatNameLimit:value.repeatNameLimit,
  stylePack:value.chatStyle,spacing:value.spacing,padding:value.padding,maxMessageWidth:value.maxMessageWidth,uniformMessageWidth:value.uniformMessageWidth,
  enter:value.enter,exit:value.exit,enterMs:value.enterMs,exitMs:value.exitMs,
  deleteEffect:value.deleteEffect,deleteMs:value.deleteMs,
  letterEnter:value.letterEnter,letterEnterMs:value.letterEnterMs,letterExit:value.letterExit,
  smoothReflow:value.smoothReflow,reflowMs:value.reflowMs,
});};
const wallSettings=(value:OverlayOptions)=>({
  maxActive:value.wallMax,maxPerMessage:value.wallMaxPerMessage,maxDuplicatesPerMessage:value.wallMaxDuplicates,ttlMs:value.wallTtl*1000,size:value.wallSize,motion:value.motion,
  wallSpeed:value.wallSpeed,wallDistance:value.wallDistance,spawn:value.spawn,
  safeZone:value.wallSafeZone?{x:value.wallSafeX,y:value.wallSafeY,width:value.wallSafeWidth,height:value.wallSafeHeight}:null,
  emojiService:value.wallEmojiService,wallGifs:value.wallGifs,wallEnter:value.wallEnter,wallExit:value.wallExit,
  wallEnterMs:value.wallEnterMs,wallExitMs:value.wallExitMs,wallField:value.wallField,
  wallTrailHalfLife:value.wallTrailHalfLife,wallTrailTwist:value.wallTrailTwist,wallTrailZoom:value.wallTrailZoom,wallTrailOpacity:value.wallTrailOpacity,wallTrailDensity:value.wallTrailDensity,wallTrailResolution:value.wallTrailResolution,wallTrailSpin:value.wallTrailSpin,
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
  maxActive:value.avatarsMax,size:value.avatarSize,activity:value.avatarActivity,showNames:value.avatarNames,expressive:value.avatarExpressive,species:value.avatarSpecies,commands:value.avatarCommands,socialCelebrations:value.avatarSocialCelebrations,inactivityMinutes:value.avatarInactivityMinutes,roleAccessories:value.avatarRoleAccessories,viewerColors:value.avatarViewerColors,thoughtArtwork:value.avatarThoughtArtwork,speechBubbles:value.avatarSpeechBubbles,layeredDepth:value.avatarLayeredDepth,
  palette:avatarPalette(value.avatarPalette),
});
const eventSettings=(value:OverlayOptions)=>({
  crispKey:value.eventCrispKey,
  charityDonations:value.eventCharityDonations,automaticRewards:value.eventAutomaticRewards,powerUps:value.eventPowerUps,
  maxQueued:value.eventMaxQueued,coalesceMs:value.eventCoalesceMs,dedupeFollows:value.eventDedupeFollows,gapMs:value.eventGapMs,priority:value.eventPriority,minCheerBits:value.eventMinCheerBits,minRaidViewers:value.eventMinRaidViewers,minGiftCount:value.eventMinGiftCount,
  durationMs:value.eventDuration*1000,fontSize:value.eventFont,position:value.eventPosition,
  style:value.eventStyle,accent:value.eventAccent,fontFamily:value.eventFamily,
  motion:value.eventMotion,motionMs:value.eventMotionMs,exit:value.eventExit,exitMs:value.eventExitMs,
  sound:value.eventSound,volume:value.eventVolume,speechEnabled:value.eventSpeechEnabled,speechVoice:value.eventSpeechVoice,speechRate:value.eventSpeechRate,speechMinBits:value.eventSpeechMinBits,
  overrides:value.eventOverrides,templates:value.eventTemplates,locale:value.eventLocale,showQuote:value.eventShowQuote,inlineArtwork:value.eventInlineArtwork,emojiService:value.eventEmojiService,showProgress:value.eventShowProgress,
  enabled:{subscription:value.eventSubs,'gift-subscription':value.eventSubs,follow:value.eventFollows,
    raid:value.eventRaids,cheer:value.eventCheers,donation:value.eventCheers,'reward-redemption':value.eventRewards,shoutout:value.eventShoutouts,'ad-break':value.eventAdBreaks},
});
const chatAnnouncements=view==='chat'?createLiveAnnouncements(document.body,'Chat announcements'):null;
const eventAnnouncements=view==='events'?createLiveAnnouncements(document.body,'Alert announcements',undefined,1000):null;
const engagementAnnouncements=view==='events'?createLiveAnnouncements(document.body,'Engagement announcements'):null;
const configureAnnouncements=(value:OverlayOptions)=>{
  chatAnnouncements?.configure(!preview&&value.chatAccessibleLiveRegions);
  eventAnnouncements?.configure(!preview&&value.eventAccessibleLiveRegions);
  engagementAnnouncements?.configure(!preview&&value.eventAccessibleLiveRegions);
};
configureAnnouncements(options);
const eventOverlay = view==='events' ? createEventOverlay(root,{...eventSettings(options),audioEnabled:!preview,onAnnouncement:text=>text===null?eventAnnouncements?.clear():eventAnnouncements?.announce(()=>text),onStateChange:preview?state=>window.parent.postMessage({type:"overlay-kit-event-state",state},location.origin):undefined}) : null;
const widgetHost=view==='events'?document.createElement('div'):null;
if(widgetHost){widgetHost.className='overlay-persistent-widgets';root.append(widgetHost);}
const widgetMotion=(v:OverlayOptions)=>({motion:v.eventCrispKey?'none' as const:v.eventWidgetMotion,motionMs:v.eventWidgetMotionMs,exit:v.eventCrispKey?'none' as const:v.eventWidgetExit,exitMs:v.eventWidgetExitMs});
const widgetMaterial=widgetHost?createEventMaterial(widgetHost):null;widgetMaterial?.configure(options.eventCrispKey?'soft':options.eventWidgetStyle);
const bannerSettings=(v:OverlayOptions)=>({compact:v.eventWidgetCompact,dimAfterSeconds:v.eventCrispKey?0:v.eventWidgetDimAfter});
const engagementSettings=(v:OverlayOptions)=>({...bannerSettings(v),countdown:v.eventWidgetCountdown,poll:v.eventPoll,prediction:v.eventPrediction,goal:v.eventGoal,charity:v.eventCharity,position:v.eventEngagementPosition,...widgetMotion(v)});
const hypeSettings=(v:OverlayOptions)=>({enabled:v.eventHypeTrain,countdown:v.eventWidgetCountdown,position:v.eventHypePosition,...widgetMotion(v)});
const engagementWidget=widgetHost?createEngagementWidget(widgetHost,{...engagementSettings(options),onAnnouncement:text=>engagementAnnouncements?.announce(()=>text)}):null;
const pinSettings=(v:OverlayOptions)=>({...bannerSettings(v),enabled:v.eventPinnedMessage,inlineArtwork:v.eventInlineArtwork,emojiService:v.eventEmojiService,countdown:v.eventWidgetCountdown,position:v.eventEngagementPosition,...widgetMotion(v)});
const streamSettings=(v:OverlayOptions)=>({...bannerSettings(v),enabled:v.eventStreamStatus,position:v.eventEngagementPosition,...widgetMotion(v)});
const streamWidget=widgetHost?createStreamStatusWidget(widgetHost,streamSettings(options)):null;
const milestoneSettings=(v:OverlayOptions)=>({enabled:v.eventSessionMilestones,position:v.eventEngagementPosition,locale:v.eventLocale,...widgetMotion(v)});
const milestoneWidget=widgetHost?createSessionMilestoneWidget(widgetHost,{...milestoneSettings(options),preview}):null;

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
// Debug instrumentation is deliberately outside the scene and only allocated on request.
const diagnostics=diagnosticsRequested(sourceSearch)?createRuntimeDiagnostics(document.body,view??'overlay',()=>{
  if(consumer)return consumer.snapshot().length;
  const state=eventOverlay?.state();return state?Number(state.active)+state.pending:0;
}):null;
// Rule effects borrow existing style-pack lifecycles and restore the latest
// user-selected baseline, even if inspector settings change while active.
const triggerView=view==='chat'||view==='wall'?view:null;
const applyTriggerStyle=(effect:TriggerEffect|null)=>{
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

// Choreography has a distinct channel and a single configured publisher.
const cueView=(view==='wall'||view==='chat'||view==='avatars'||view==='events')?view:null;
const cueGroup=(o:OverlayOptions)=>view==='wall'?o.wallCueGroup:view==='chat'?o.chatCueGroup:view==='avatars'?o.avatarCueGroup:o.eventCueGroup;
const cueProfile=profileName??'';
const explicitRooms=readViewerSources(sourceSearch).map(sourceKey);
let cueRooms:string[]=[],cueScope='',cueBus:ReturnType<typeof createChoreographyBus>|null=null;
let followerPresentation:ReturnType<typeof createTriggerPresentation>|null=null;
const syncChoreography=()=>{
  const group=cueGroup(options);
  const rooms=[...new Set(cueRooms)].sort();
  const scope=!preview&&!portable&&liveEnabled&&cueView&&group>0&&rooms.length&&
    (!profileName||profileKey(view,profileName))&&typeof BroadcastChannel!=='undefined'
    ?JSON.stringify([group,cueProfile,rooms]):'';
  if(scope===cueScope)return;
  triggerDirector?.clear();chorus?.reset();
  cueBus?.dispose();cueBus=null;followerPresentation?.dispose();followerPresentation=null;cueScope=scope;
  if(!scope||!cueView)return;
  if(cueView==='chat')triggerDirector?.clear();
  if(cueView==='avatars'||cueView==='events')followerPresentation=createTriggerPresentation(root);
  try{
    cueBus=createChoreographyBus({group,profile:cueProfile,rooms,view:cueView},cue=>{
      (triggerPresentation??followerPresentation)?.show(cue);
      if(cue){if(cue.kind!=='event'||!options.avatarSocialCelebrations)avatarScene?.celebrate();if(cue.kind!=='event')eventOverlay?.playCueChime();}
    });
  }catch{followerPresentation?.dispose();followerPresentation=null;cueScope='';}
};
const setCueRooms=(rooms:string[])=>{cueRooms=rooms;syncChoreography();};
const publishCue=(room:string|null,kind:CueKind,id:unknown)=>{
  const identity=cueIdentity(kind,id),cue=triggerDirector?.active();
  if(room&&identity&&cue)cueBus?.publish(room,identity,kind,cue);
};
const messageRoom=(message:import('../src/chatbus').DisplayMessage)=>cueRoom(message.platform,message.channelName);
const wantsChoreography=()=>!preview&&!portable&&liveEnabled&&cueGroup(options)>0;
const roomAllowed=(room:string|null)=>!!room&&cueRooms.includes(room);
let chorus = view === 'wall'  && options.wallChorus ? createEmoteChorusDetector() : null;
const receiveEvent = (event: OverlayLiveEvent,trustedLive=false) => {
  if(!admission.accept(event))return;
  if(event.type==='message'){
    if(event.replay&&view!=='chat')return;
    if(!event.replay&&(!wantsChoreography()||(view==='wall'&&trustedLive&&roomAllowed(messageRoom(event.message))))){
      if(triggerDirector?.receiveMessage(event.message)&&trustedLive&&view==='wall')
        publishCue(messageRoom(event.message),'command',event.message.id);
    }
    if(view==='chat'&&!chatDisplay.accept(event.message))return;
    const filtered=filterEmoteArtwork(event.message,options[emoteSafetyKey]);
    if(chatFeed){
      // Filtering artwork can hide paid-cheer evidence; preserve original priority.
      const accepted=chatFeed.receive(filtered,filtered!==event.message&&options.chatPacingRate>0&&isPriorityChatMessage(event.message));
      if(accepted&&!event.replay)chatAnnouncements?.announce(()=>chatAnnouncement(filtered));
      return;
    }
    if(avatarScene&&filtered!==event.message){avatarScene.receive(filtered,false,false);return;}
    if(filtered!==event.message)event={...event,message:filtered};
  }
  const cue=wantsChoreography()&&event.type==='message'&&(!trustedLive||!roomAllowed(messageRoom(event.message)))?null:chorus?.observe(event);
  if(consumer)applyLiveEvent(consumer,event);
  if(event.type==='delete'||event.type==='clear'||event.type==='user-clear')chatAnnouncements?.clear();
  if(consumer && cue && 'reactToChant' in consumer){
    consumer.reactToChant(cue.message,cue.art);
    if(trustedLive&&cueBus&&view==='wall'){
      const room=messageRoom(cue.message),id=cueIdentity('chorus',cue.message.id);
      if(room&&id)cueBus.publish(room,id,'chorus',{effect:'confetti',key:'chorus',label:'chorus',durationMs:4000});
    }
  }
};
const bridge = portable||view==='events' ? null : createOverlayBridge('myrqyry-overlay-kit-v1', event => {
  receiveEvent({type:'message',message:event.message});
});
const liveFeeds:{dispose():void}[]=[];
const sourceStates=new Map<string,WireLiveStatus['state']>();
const anyLiveIntent=()=>[...sourceStates.values()].some(hasLiveSourceIntent);
const seedPreview=()=>{
  if(!preview)return;
  if(eventOverlay){const sample=sampleSocialSignal(0);eventOverlay.receive(sample);milestoneWidget?.receive(sample,true);}
  else {
    const cached=createPreviewAssetLibrary().profiles();
    for(let i=0;i<3;i++)receiveEvent({type:'message',message:sampleMessage(i,cached)});
  }
};
const previewGate=createPreviewLiveGate({
  preview,
  onEnter:()=>{chorus?.reset();triggerDirector?.clear();consumer?.clear();eventOverlay?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();milestoneWidget?.beginLive();},
  onLeave:()=>{chorus?.reset();triggerDirector?.clear();consumer?.clear();eventOverlay?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();milestoneWidget?.clear();seedPreview();},
});
const receiveLiveEvent=(event:OverlayLiveEvent)=>{
  previewGate.contentArrived();
  receiveEvent(event,true);
};
function invalidateSourceWidgets(platform:string,channel:string,retention:WidgetRetention='none',channelId?:string){
  const ref=broadcastSourceRef(platform,channel);
  if(!ref||retention==='all')return;
  engagementAnnouncements?.clear();
  pinWidget?.removeSource(ref.key);
  engagementWidget?.removeChannel(ref.channel,channelId,ref.platform);
  if(retention==='none'){
    streamWidget?.removeSource(ref.key);
    if(ref.platform==='twitch')hypeWidget?.removeChannel(ref.channel,channelId);
  }
}
const receiveLiveSignal=(signal:Parameters<NonNullable<typeof eventOverlay>['receive']>[0])=>{
  if(!signal?.event||!signal.source)return;
  if(signal.event.type==='broadcast-state-reset'){
    if(signal.source.channelName)invalidateSourceWidgets(signal.source.platform,signal.source.channelName,'none',signal.source.channelId);
    return;
  }
  if(signal.stream){previewGate.contentArrived();streamWidget?.receive(signal);}
  if(signal.pin){previewGate.contentArrived();pinWidget?.receive(signal);}
  if(signal.event.type==='reward-catalog'||signal.event.type==='reward-update'||signal.event.type==='subscription-end'||signal.event.type==='subscription-received')return;
  previewGate.contentArrived();
  milestoneWidget?.receive(signal);
  eventOverlay?.receive(signal);hypeWidget?.receive(signal);engagementWidget?.receive(signal);avatarScene?.receiveSignal(signal);
  if(!wantsChoreography()||(view==='wall'&&roomAllowed(cueRoom(signal.source.platform,signal.source.channelName))&&signal.source.origin!=='test'&&signal.source.origin!=='replay')){
    if(triggerDirector?.receiveSignal(signal)&&view==='wall'&&signal.source.origin!=='test'&&signal.source.origin!=='replay'){
      const room=cueRoom(signal.source.platform,signal.source.channelName);
      const id=signal.event.id??JSON.stringify([signal.event.type,signal.event.occurredAtMs,signal.actor?.id??signal.actor?.username??'',signal.upstreamBatchId??'']);
      publishCue(room,'event',signal.event.type+':'+id);
    }
  }
};
let hostedFeeds:ReturnType<typeof createPreferredSourceSession>|null=null;
let pendingSources:ViewerSource[]|null=null;
const parentPackets=createParentPreviewPackets(window.parent,location.origin);
const onParentPacket=(event:MessageEvent)=>{if(preview&&window.parent!==window)parentPackets.receive(event);};
window.addEventListener('message',onParentPacket);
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
  const params=new URLSearchParams(sourceSearch);
  if(capability.mode==='hosted'||capability.mode==='browser'){
    let sources=liveEnabled?readViewerSources(params):[];
    if(liveEnabled&&!sources.length&&!params.has('source')&&!params.has('channel')){
      const platform=normalizeViewerPlatform(params.get('platform'))??capability.platform;
      const channel=normalizeViewerChannel(params.get('channel')??capability.channel,platform);
      if(channel)sources=[{platform,channel}];
    }
    if(!preview)setCueRooms(sources.map(sourceKey));
    hostedFeeds=createPreferredSourceSession(capability,{
      recentChat:view==='chat'&&!preview&&params.get('recentChat')==='1',
      ...(preview&&window.parent!==window?{previewOpen:parentPackets.open}:{}),
      receive:(source,packet)=>{
      const key=sourceKey(source);
      if(packet.type==='event')receiveLiveEvent(packet.value);
      else if(packet.type==='signal')receiveLiveSignal(packet.value);
      else{
        // The mixer may report aggregate "connecting" for an actual reconnect.
        const state=sourceConnectionState(source,packet.value);
        if(sourceStates.get(key)!==state){
          sourceStates.set(key,state);
          invalidateSourceWidgets(source.platform,source.channel,widgetRetention(source.platform,state));
          previewGate.connectivityChanged(anyLiveIntent());
        }
      }
    },onRemove:source=>{
      const key=sourceKey(source);sourceStates.delete(key);
      consumer?.removeSource?.(key);invalidateSourceWidgets(source.platform,source.channel);
      previewGate.connectivityChanged(anyLiveIntent());
    }});
    hostedFeeds.sync(pendingSources??sources);
    if(preview&&window.parent!==window)window.parent.postMessage({type:'overlay-kit-preview-live-ready'},location.origin);
    return;
  }
  if(!liveEnabled)return;
  liveFeeds.push(connectLiveSource(receiveLiveEvent,status=>{
    const sources=status.sources??[];
    if(!preview){
      const rooms=(sources.length?sources:[status]).flatMap(s=>{
        const room=cueRoom(s.platform,s.channel);
        return room&&hasLiveSourceIntent(s.state)&&(!explicitRooms.length||explicitRooms.includes(room))?[room]:[];
      });
      setCueRooms(rooms);
    }
    const shouldLive=sources.length
      ? sources.some(source=>hasLiveSourceIntent(source.state))
      : hasLiveSourceIntent(status.state);
    previewGate.connectivityChanged(shouldLive);
    if(status.widgetSnapshot){engagementAnnouncements?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();}
    if(status.sources){
      const membership=broadcastMembership(sources);
      streamWidget?.retainSources(membership.active);
      pinWidget?.retainSources(membership.widgets);
      engagementWidget?.retainSources(membership.widgets);
      hypeWidget?.retainChannels(membership.twitchChannels);
    }
  },receiveLiveSignal,{endpoint:capability.websocketPath}));
});
// A source page is empty until actual input arrives. Only the studio iframes
// request synthetic preview fixtures; ordinary OBS pages display real events only.
if(preview && liveEnabled)seedPreview();
const applySettings=(next:OverlayOptions)=>{
  const previous=options;
  options=next;
  applyCrispKey(document.body,sourceCrisp(next),view!=='chat'||next.backgroundAlpha>0);
  configureAnnouncements(next);
  const previousInsets=sourceBroadcastInsets(previous,view),nextInsets=sourceBroadcastInsets(next,view);
  if(JSON.stringify(previousInsets)!==JSON.stringify(nextInsets))applyBroadcastInsets(document.body,nextInsets);
  if(next[emoteSafetyKey]!==previous[emoteSafetyKey]){consumer?.clear();chorus?.reset();chatAnnouncements?.clear();}
  if(sourcePalette(previous)!==sourcePalette(next)){paletteHandle.dispose();paletteHandle=applyColorway(document.body,sourcePalette(next));}
  const ignoredKey=view==='wall'?'wallIgnoredUsers':view==='avatars'?'avatarIgnoredUsers':'chatIgnoredUsers';
  if(next[ignoredKey]!==previous[ignoredKey])admission=createUserAdmissionFilter(next[ignoredKey]);
  if(next.chatHideCommands!==previous.chatHideCommands||next.chatHideEmoteOnly!==previous.chatHideEmoteOnly)chatDisplay=displayFilter(next);
  if(chatFeed){
    const patch=diffPreviewSettings(chatSettings(previous),chatSettings(next));
    if(Object.keys(patch).length){chatFeed.configure(patch);chatFeed.refreshAppearance();}
  } else if(wallFeed){
    const before=wallSettings(previous),after=wallSettings(next);
    const patch=diffPreviewSettings(before,after);
    if(JSON.stringify(before.safeZone)===JSON.stringify(after.safeZone))delete patch.safeZone;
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
    const milestonePatch=diffPreviewSettings(milestoneSettings(previous),milestoneSettings(next));if(Object.keys(milestonePatch).length)milestoneWidget?.configure(milestonePatch);
    const streamPatch=diffPreviewSettings(streamSettings(previous),streamSettings(next));if(Object.keys(streamPatch).length)streamWidget?.configure(streamPatch);
    const pinPatch=diffPreviewSettings(pinSettings(previous),pinSettings(next));if(Object.keys(pinPatch).length)pinWidget?.configure(pinPatch);
    const hypePatch=diffPreviewSettings(hypeSettings(previous),hypeSettings(next));
    if(Object.keys(hypePatch).length)hypeWidget?.configure(hypePatch);
    if(next.eventWidgetStyle!==previous.eventWidgetStyle||next.eventCrispKey!==previous.eventCrispKey)widgetMaterial?.configure(next.eventCrispKey?'soft':next.eventWidgetStyle);
  }
  syncChoreography();
  triggerPresentation?.syncClip();
  if(triggerView){
    const key=triggerView==='chat'?'chatTriggerRules':'wallTriggerRules';
    if(next[key]!==previous[key])triggerDirector?.configure(next[key]);
    else if(triggerDirector?.active()&&(next.wallStyle!==previous.wallStyle||next.motion!==previous.motion))
      applyTriggerStyle(triggerDirector.active()?.effect??null);
  }
};
const onPreviewSettings=(event:MessageEvent)=>{
  if(!preview||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-preview-settings')return;
  applySettings(normalizeOptions(event.data.settings));
};
window.addEventListener('message',onPreviewSettings);

let sourceProfile:{dispose():void}|null=null;
if(!portable&&!preview&&profileName&&profileKey(view,profileName)){
 root.dataset.profileName=profileName;root.dataset.profileState='waiting';
 const state=(value:'connected'|'waiting'|'disconnected')=>{root.dataset.profileState=value;};
 if(import.meta.env.VITE_OVERLAY_BROWSER_ONLY==='1'&&profileParams.get('profileMode')==='browser')
  sourceProfile=subscribeBrowserSourceProfile(view as OverlayEditorView,profileName,applySettings,state);
 else if(import.meta.env.VITE_OVERLAY_BROWSER_ONLY!=='1'&&location.hostname==='127.0.0.1'&&typeof EventSource!=='undefined')
  sourceProfile=subscribeSourceProfile(view as OverlayEditorView,profileName,applySettings,state);
}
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
  if(!preview || event.source!==window.parent || event.origin!==location.origin)return;
  if(avatarScene&&event.data?.type==='overlay-kit-avatar-celebration-preview'){
    if(!previewGate.isLive()&&event.data.signal?.source?.origin==='test')avatarScene.receiveSignal(event.data.signal,true);
    return;
  }
  if(!eventOverlay)return;
  if(event.data?.type==='overlay-kit-event-control'){
    switch(event.data.action){
      case 'pause':eventOverlay.pause();break;
      case 'resume':eventOverlay.resume();break;
      case 'skip':eventOverlay.skip();break;
      case 'replay':eventOverlay.replayLast();break;
      case 'replay-history':if(Number.isSafeInteger(event.data.id))eventOverlay.replayHistory(event.data.id);break;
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
  eventOverlay.receive(value);hypeWidget?.receive(value);engagementWidget?.receive(value);if(!previewGate.isLive())milestoneWidget?.receive(value,true);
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
  diagnostics?.dispose();chatAnnouncements?.dispose();eventAnnouncements?.dispose();engagementAnnouncements?.dispose();
  window.removeEventListener('message',onParentPacket);
  hostedFeeds?.dispose();window.removeEventListener('message',onPreviewSources);
  for(const feed of liveFeeds)feed.dispose(); bridge?.dispose();
  cueBus?.dispose();followerPresentation?.dispose();triggerDirector?.dispose();triggerPresentation?.dispose();
  window.removeEventListener('pointerdown',unlockEventAudio,true);window.removeEventListener('keydown',unlockEventAudio,true);
  sourceProfile?.dispose();
  consumer?.dispose(); eventOverlay?.dispose();hypeWidget?.dispose();engagementWidget?.dispose();pinWidget?.dispose();streamWidget?.dispose();milestoneWidget?.dispose();widgetMaterial?.dispose();widgetHost?.remove();paletteHandle.dispose();
  window.removeEventListener('message',onPreviewSignal);
  window.removeEventListener('message',onSimulatedChat);
  window.removeEventListener('message',onPreviewTrigger);
  window.removeEventListener('message',onPreviewSettings);
  window.removeEventListener('message',onPreviewAssetsReset);
}, { once: true });
