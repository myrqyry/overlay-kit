import {createConnectedTriggerArtwork} from '../src/trigger-artwork';
import {createVisualModerationBuffer} from '../src/visual-moderation-buffer';
import type {DisplayMessage} from '../src/chatbus';
import {normalizeFormationText} from '../src/wall-spectacle-formations';
import {createExternalThemePlayback} from '../src/external-theme-playback';
import {createWallAtlasPlayback} from '../src/wall-atlas-playback';
import {topicsForView} from '../src/live-topics';
import {bindProductionMorph} from '../src/production-morph';
import {bindSynapseLight} from '../src/synapse-browser';
import '../src/synapse-browser.css';
import {createAudienceGlow} from '../src/audience-envelope';
import {createLookReveal} from '../src/look-reveal';
import {parentPortableStageTransport} from '../src/portable-stage-transport';
import {createPlaybackHolds,subscribeLocalActions} from '../src/local-actions';
import {playalongReaction} from '../src/playalong-reaction';
import {subscribeObsSceneProfile} from '../src/obs-scene-profile';
import {projectTriggerAppearance} from '../src/trigger-appearance';
import {createEventChimes,type EventChimes} from '../src/event-chimes';
import {createSessionMilestoneWidget} from '../src/session-milestones';
import {applyCrispKey,crispChatOptions} from '../src/crisp-key';
import {createLiveAnnouncements,chatAnnouncement} from '../src/accessible-announcements';
import {applyBroadcastInsets,sourceBroadcastInsets} from '../src/broadcast-safe';
import {parentStageCueConstructor} from '../src/stage-cues';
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
import {subscribeParentStageRelay} from '../src/stage-relay';
import {createParentPreviewPackets} from '../src/browser-preview-packets';
import {getPreferredLiveCapability,type PreferredLiveCapability} from '../src/browser-live-client';
import { createOverlayBridge } from '../src/bridge';
import { createEmoteChorusDetector,type EmoteChorusCue } from '../src/emote-chorus';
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
import {createRaidShockwaveGate,wallEnvironmentApplicable} from '../src/wall-environment';
import { sampleSocialSignal,sampleTikTokAudience } from './sample-events';
import { normalizeOptions, readOptions, type OverlayOptions } from '../src/options';
import { sampleMessage } from './sample';
import {createPreviewAssetLibrary} from '../src/preview-asset-cache';
import {createTriggerDirector,parseTriggerRules,chorusThresholds,type TriggerCue} from '../src/overlay-triggers';
import {createTriggerPresentation} from '../src/trigger-presentation';
import {createRuntimeDiagnostics,diagnosticsRequested} from './runtime-diagnostics';
import './styles.css';
import { localKickArtwork } from './local-kick-artwork';

import type {SharedPacket} from '../src/shared-browser-transport';
import type {ChannelLike} from '../src/bridge';

export interface ManagedOverlaySource {
 subscribe?(receive:(packet:SharedPacket)=>void):{dispose():void};
 browser?:{capability:PreferredLiveCapability;open:(source:ViewerSource,receive:(packet:SharedPacket)=>void)=>{dispose():void}};
 cueConstructor?:new(name:string)=>ChannelLike;
}
export interface OverlaySourceMount {
 root:HTMLElement;
 surface:HTMLElement;
 view:OverlayEditorView;
 sourceSearch:string;
 managed?:ManagedOverlaySource;
}
/** Own one source's renderer, presentation and subscriptions. Managed mounts
 * accept only a trusted owner's normalized packets, not ambient page controls. */
export function mountOverlaySource({root,surface,view,sourceSearch,managed}:OverlaySourceMount){
 if(root.parentElement!==surface||root.ownerDocument!==document)throw Error('Invalid source root');
 const portable=import.meta.env.VITE_OVERLAY_PORTABLE==='1';
 const params=new URLSearchParams(sourceSearch);
 if(managed&&((portable&&!managed.browser)||['preview','profile','control','stageRehearsal','rulePreview','obsScene'].some(key=>params.has(key))||(params.has('live')&&!(portable&&managed.browser&&params.get('live')==='0'))))throw Error('Incompatible managed source query');
 let disposed=false;
 let options=readOptions(sourceSearch,view);
const preview = new URLSearchParams(sourceSearch).get('preview') === '1';
const disposeProductionMorph=!managed&&!preview&&window===window.top?bindProductionMorph(root):()=>{};
const disposeSynapse=!managed&&!preview&&window===window.top?bindSynapseLight(root):()=>{};
const liveEnabled = new URLSearchParams(sourceSearch).get('live') !== '0';
const isolatedRulePreview=preview&&!liveEnabled&&new URLSearchParams(sourceSearch).get('rulePreview')==='1';
const rehearsal=isolatedRulePreview&&new URLSearchParams(sourceSearch).get('stageRehearsal')==='1'&&(()=>{try{return window.parent!==window&&window.parent.location.origin===location.origin&&window.parent.location.pathname.endsWith('/stage.html')&&new URLSearchParams(window.parent.location.search).get('rehearsal')==='1';}catch{return false;}})();
applyBroadcastInsets(surface,sourceBroadcastInsets(options,view));
const sourceCrisp=(value:OverlayOptions)=>view==='chat'?value.chatCrispKey:view==='events'?value.eventCrispKey:false;
applyCrispKey(surface,sourceCrisp(options),view!=='chat'||options.backgroundAlpha>0);
const framePlayback=createExternalThemePlayback(surface);
const syncFrame=(value:OverlayOptions)=>framePlayback.configure(view==='chat'?value.chatFrame:view==='events'?value.eventFrame:'original');
syncFrame(options);
const profileParams=new URLSearchParams(sourceSearch),profileName=profileParams.get('profile');
const sourcePalette=(v:OverlayOptions)=>view==='chat'?v.chatPalette:view==='events'?v.eventPalette:view==='wall'?v.wallPalette:view==='avatars'?v.avatarPalette:'original';
let paletteHandle=applyColorway(surface,sourcePalette(options));
let admission=createUserAdmissionFilter(view==='wall'?options.wallIgnoredUsers
  :view==='avatars'?options.avatarIgnoredUsers:view==='chat'?options.chatIgnoredUsers:'');
const displayFilter=(value:OverlayOptions)=>createChatDisplayFilter({hideCommands:value.chatHideCommands,hideEmoteOnly:value.chatHideEmoteOnly});
let chatDisplay=displayFilter(options);
const emoteSafetyKey=view==='wall'?'wallEmoteSafety':view==='avatars'?'avatarEmoteSafety':'chatEmoteSafety';
const chatSettings=(saved:OverlayOptions)=>{const value=crispChatOptions(saved);return ({
  kickRoleArtwork:localKickArtwork,themeFrame:value.chatCrispKey?'original' as const:value.chatFrame,
  themeBackground:value.chatStyle==='plain'?findColorway(value.chatPalette)?.palette.dock.slice(0,7):undefined,
  maxActive:value.max,pacingRate:value.chatPacingRate,ttlMs:value.ttl*1000,fontSize:value.font,usernameSize:value.usernameSize,chatTextFit:value.chatTextFit,chatFitMin:value.chatFitMin,chatFitMax:value.chatFitMax,identityContrast:value.identityContrast,textColorSource:value.textColorSource,emoteSize:value.size,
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
  align:value.align,textAlign:value.textAlign,vertical:value.vertical,layout:value.chatLayout,danmakuSpeed:value.danmakuSpeed,nameplateStyle:value.nameplateStyle,newLineAfterUsername:value.newLineAfterUsername,stripRows:value.stripRows,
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
  wallMotionPath:value.wallMotionPath,wallDepthDirection:value.wallDepthDirection,wallMotionMaterial:value.wallMotionMaterial,wallSurfaceWarp:value.wallSurfaceWarp,wallDepthBlur:value.wallDepthBlur,wallFocusPlane:value.wallFocusPlane,wallDepthLight:value.wallDepthLight,wallMotionBlur:value.wallMotionBlur,wallImpact:value.wallImpact,wallApproachMs:value.wallApproachMs,wallMotionEase:value.wallMotionEase,wallContactMs:value.wallContactMs,wallRest:value.wallRest,
  safeZone:value.wallSafeZone?{x:value.wallSafeX,y:value.wallSafeY,width:value.wallSafeWidth,height:value.wallSafeHeight}:null,
  emojiService:value.wallEmojiService,wallGifs:value.wallGifs,wallEnter:value.wallEnter,wallExit:value.wallExit,
  wallEnterMs:value.wallEnterMs,wallExitMs:value.wallExitMs,wallField:value.wallField,wallFieldStrength:value.wallFieldStrength,wallFieldRadius:value.wallFieldRadius,wallWind:value.wallWind,wallGravity:value.wallGravity,wallRaidShockwave:value.wallRaidShockwave,wallShockwaveStrength:value.wallShockwaveStrength,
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
  maxActive:value.avatarsMax,size:value.avatarSize,activity:value.avatarActivity,showNames:value.avatarNames,expressive:value.avatarExpressive,species:value.avatarSpecies,mascot:value.avatarMascot,commands:value.avatarCommands,socialCelebrations:value.avatarSocialCelebrations,inactivityMinutes:value.avatarInactivityMinutes,roleAccessories:value.avatarRoleAccessories,viewerColors:value.avatarViewerColors,thoughtArtwork:value.avatarThoughtArtwork,speechBubbles:value.avatarSpeechBubbles,layeredDepth:value.avatarLayeredDepth,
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
const chatAnnouncements=view==='chat'?createLiveAnnouncements(surface,'Chat announcements'):null;
const eventAnnouncements=view==='events'?createLiveAnnouncements(surface,'Alert announcements',undefined,1000):null;
const engagementAnnouncements=view==='events'?createLiveAnnouncements(surface,'Engagement announcements'):null;
const configureAnnouncements=(value:OverlayOptions)=>{
  chatAnnouncements?.configure(!preview&&value.chatAccessibleLiveRegions);
  eventAnnouncements?.configure(!preview&&value.eventAccessibleLiveRegions);
  engagementAnnouncements?.configure(!preview&&value.eventAccessibleLiveRegions);
};
configureAnnouncements(options);
const eventOverlay = view==='events' ? createEventOverlay(root,{...eventSettings(options),audioEnabled:!preview,onAnnouncement:text=>text===null?eventAnnouncements?.clear():eventAnnouncements?.announce(()=>text),onStateChange:preview?state=>window.parent.postMessage({type:"overlay-kit-event-state",state},location.origin):profileKey(view,profileParams.get('control'))?state=>{root.dataset.controlPaused=String(state.paused);root.dataset.controlPending=String(state.pending);}:undefined}) : null;
const widgetHost=view==='events'?document.createElement('div'):null;
if(widgetHost){widgetHost.className='overlay-persistent-widgets';root.append(widgetHost);}
const widgetMotion=(v:OverlayOptions)=>({motion:v.eventCrispKey?'none' as const:v.eventWidgetMotion,motionMs:v.eventWidgetMotionMs,exit:v.eventCrispKey?'none' as const:v.eventWidgetExit,exitMs:v.eventWidgetExitMs});
const widgetMaterial=widgetHost?createEventMaterial(widgetHost):null;widgetMaterial?.configure(options.eventCrispKey?'soft':options.eventWidgetStyle);
const bannerSettings=(v:OverlayOptions)=>({compact:v.eventWidgetCompact,dimAfterSeconds:v.eventCrispKey?0:v.eventWidgetDimAfter});
const engagementSettings=(v:OverlayOptions)=>({...bannerSettings(v),countdown:v.eventWidgetCountdown,poll:v.eventPoll,prediction:v.eventPrediction,goal:v.eventGoal,charity:v.eventCharity,position:v.eventEngagementPosition,...widgetMotion(v)});
const hypeSettings=(v:OverlayOptions)=>({enabled:v.eventHypeTrain,countdown:v.eventWidgetCountdown,position:v.eventHypePosition,...widgetMotion(v)});
const engagementWidget=widgetHost?createEngagementWidget(widgetHost,{...engagementSettings(options),onAnnouncement:text=>engagementAnnouncements?.announce(()=>text)}):null;
const pinSettings=(v:OverlayOptions)=>({...bannerSettings(v),enabled:v.eventPinnedMessage,localCommands:v.eventLocalPins,inlineArtwork:v.eventInlineArtwork,emojiService:v.eventEmojiService,countdown:v.eventWidgetCountdown,position:v.eventEngagementPosition,...widgetMotion(v)});
const streamSettings=(v:OverlayOptions)=>({...bannerSettings(v),enabled:v.eventStreamStatus,position:v.eventEngagementPosition,...widgetMotion(v)});
const streamWidget=widgetHost?createStreamStatusWidget(widgetHost,streamSettings(options)):null;
const milestoneSettings=(v:OverlayOptions)=>({enabled:v.eventSessionMilestones,position:v.eventEngagementPosition,locale:v.eventLocale,...widgetMotion(v)});
const milestoneWidget=widgetHost?createSessionMilestoneWidget(widgetHost,{...milestoneSettings(options),preview}):null;

const pinWidget=widgetHost?createPinnedMessageWidget(widgetHost,pinSettings(options)):null;
const hypeWidget=widgetHost?createHypeTrainWidget(widgetHost,hypeSettings(options)):null;
const unlockEventAudio=(event:Event)=>{
  if(preview||!event.isTrusted)return;
  if(eventOverlay)void eventOverlay.unlockAudio(options.eventCueGroup>0);
  if(triggerView&&!wantsChoreography()&&parseTriggerRules(triggerView==='chat'?options.chatTriggerRules:options.wallTriggerRules,triggerView).rules.some(r=>r.sound&&r.sound!=='off'))void (triggerAudio??=createEventChimes()).unlock();
};
if(!preview&&(eventOverlay||view==='chat'||view==='wall')){
  window.addEventListener('pointerdown',unlockEventAudio,{capture:true});
  window.addEventListener('keydown',unlockEventAudio,{capture:true});
}
const chatFeed = view==='chat' ? createChatFeed(root,{...chatSettings(options),batching:!preview}) : null;
const visualBuffer=createVisualModerationBuffer<DisplayMessage>();
const atlasPlayback=view==='wall'?createWallAtlasPlayback(root):null;
const wallFeed = view==='wall' ? createEmoteWall(root,{...wallSettings(options),batching:!preview,renderArtwork:atlasPlayback?.renderArtwork}) : null;
atlasPlayback?.configure(options,()=>{visualBuffer.clear();wallFeed?.clear();});
const avatarScene = view==='avatars' ? createAvatarScene(root,avatarSettings(options)) : null;
const consumer = chatFeed ?? wallFeed ?? avatarScene;
const audienceGlow=wallFeed?createAudienceGlow(root):null;
// Debug instrumentation is deliberately outside the scene and only allocated on request.
const diagnostics=diagnosticsRequested(sourceSearch)?createRuntimeDiagnostics(surface,view??'overlay',()=>{
  if(consumer)return consumer.snapshot().length;
  const state=eventOverlay?.state();return state?Number(state.active)+state.pending:0;
}):null;
// Rule effects borrow existing style-pack lifecycles and restore the latest
// user-selected baseline, even if inspector settings change while active.
const triggerView=view==='chat'||view==='wall'?view:null;
let appearanceCue:TriggerCue|null=null;
const projected=(base:OverlayOptions,cue=appearanceCue)=>triggerView?projectTriggerAppearance(base,triggerView,cue):base;
const setEffectivePalette=(before:OverlayOptions,after:OverlayOptions)=>{
 if(sourcePalette(before)!==sourcePalette(after)){paletteHandle.dispose();paletteHandle=applyColorway(surface,sourcePalette(after));}
};
const applyTriggerAppearance=(cue:TriggerCue|null)=>{
 const before=projected(options),after=projected(options,cue);appearanceCue=cue;
 setEffectivePalette(before,after);
 if(chatFeed){
  const patch=diffPreviewSettings(chatSettings(before),chatSettings(after));
  if(Object.keys(patch).length){chatFeed.configure(patch);chatFeed.refreshAppearance();}
 }else if(wallFeed){
  const patch:Partial<ReturnType<typeof wallSettings>>={};
  if(before.wallStyle!==after.wallStyle)patch.wallStyle=after.wallStyle;
  if(before.motion!==after.motion)patch.motion=after.motion;
  if(Object.keys(patch).length)wallFeed.configure(patch);
 }
};
const triggerPresentation=triggerView?createTriggerPresentation(root):null;
let triggerAudio:EventChimes|undefined,localMuted=false;
// Audition rules have independent authorization, cooldown and lifetime state,
// but share the one existing canvas presentation and appearance lifecycle.
let normalCue:TriggerCue|null=null,normalDeadline=0,auditionCue:TriggerCue|null=null;
let auditionOwner:string|null=null;
let auditionDirector:ReturnType<typeof createTriggerDirector>|null=null;
const renderTriggerCue=(restoring=false)=>{
  const cue=auditionCue??(restoring&&normalCue?normalDeadline>Date.now()?{...normalCue,durationMs:Math.max(1,normalDeadline-Date.now())}:null:normalCue);
  applyTriggerAppearance(cue);triggerPresentation?.show(cue);
};
const stopAudition=(owner?:string)=>{
  if(owner!==undefined&&owner!==auditionOwner)return;
  const director=auditionDirector;auditionDirector=null;auditionOwner=null;
  const wasActive=!!auditionCue;auditionCue=null;director?.dispose();
  if(wasActive)renderTriggerCue(true);
};
const previewArtwork=preview&&triggerView?createConnectedTriggerArtwork():null;
const clearPreviewArtwork=()=>{previewArtwork?.clear();if(auditionCue?.artwork?.length)stopAudition();};
const syncPreviewArtwork=(rooms:Iterable<string>)=>{if(previewArtwork?.sync(rooms))stopAudition();};
const triggerDirector=triggerView
  ?createTriggerDirector(triggerView,
    triggerView==='chat'?options.chatTriggerRules:options.wallTriggerRules,
    {onChange:cue=>{
      normalCue=cue;normalDeadline=cue?Date.now()+cue.durationMs:0;
      if(!cue)triggerAudio?.stop();
      // Real activity wins over a test. Stopping a test never clears real rules.
      if(cue&&auditionDirector){stopAudition();return;}
      if(!auditionCue)renderTriggerCue();
    }}):null;

// Choreography has a distinct channel and a single configured publisher.
const cueView=(view==='wall'||view==='chat'||view==='avatars'||view==='events')?view:null;
const cueGroup=(o:OverlayOptions)=>view==='wall'?o.wallCueGroup:view==='chat'?o.chatCueGroup:view==='avatars'?o.avatarCueGroup:o.eventCueGroup;
const cueProfile=profileName??'';
const stageCueRequested=!!managed||profileParams.get('stageCues')==='1'&&window.parent!==window;
const stageCueConstructor=managed?managed.cueConstructor:parentStageCueConstructor(sourceSearch,portable);
const portableStageOpen=!managed&&portable&&stageCueRequested?parentPortableStageTransport():undefined;
const portableStage=portable&&stageCueRequested&&!!stageCueConstructor&&(!!portableStageOpen||!!managed?.browser);
const cueConstructor=stageCueRequested?stageCueConstructor:typeof BroadcastChannel!=='undefined'?BroadcastChannel:undefined;
const explicitRooms=readViewerSources(sourceSearch).map(sourceKey);
let cueRooms:string[]=[],cueScope='',cueBus:ReturnType<typeof createChoreographyBus>|null=null;
let followerPresentation:ReturnType<typeof createTriggerPresentation>|null=null;
const syncChoreography=()=>{
  const group=cueGroup(options);
  const rooms=[...new Set(cueRooms)].sort();
  const scope=(rehearsal||!preview&&(!portable||portableStage)&&liveEnabled)&&cueView&&group>0&&rooms.length&&
    (!profileName||profileKey(view,profileName))&&cueConstructor
    ?JSON.stringify([group,cueProfile,rooms]):'';
  if(scope===cueScope)return;
  triggerDirector?.clear();chorus?.reset();
  cueBus?.dispose();cueBus=null;delete root.dataset.cueTransport;followerPresentation?.dispose();followerPresentation=null;cueScope=scope;
  if(!scope||!cueView)return;
  if(cueView==='chat')triggerDirector?.clear();
  if(cueView==='avatars'||cueView==='events')followerPresentation=createTriggerPresentation(root);
  try{
    cueBus=createChoreographyBus({group,profile:cueProfile,rooms,view:cueView},cue=>{
      (triggerPresentation??followerPresentation)?.show(cue);
      if(cue){if(cue.kind!=='event'||cue.priority===2||!options.avatarSocialCelebrations)avatarScene?.celebrate();if(cue.sound!==undefined||cue.kind!=='event')eventOverlay?.playCueChime(cue.sound);}
    },cueConstructor,Date.now,!!stageCueConstructor);
    root.dataset.cueTransport=stageCueConstructor?'stage':'broadcast';
  }catch{followerPresentation?.dispose();followerPresentation=null;cueScope='';}
};
const setCueRooms=(rooms:string[])=>{
  if(JSON.stringify([...new Set(cueRooms)].sort())!==JSON.stringify([...new Set(rooms)].sort())){
    const removed=cueRooms.filter(room=>!rooms.includes(room));
    if(removed.length)visualBuffer.cancelWhere(message=>removed.some(room=>message.sourceId===room||messageRoom(message)===room));
    triggerDirector?.cancelArtwork();triggerDirector?.cancelChorus();chorus?.reset();
  }
  cueRooms=rooms;syncChoreography();
};
const publishCue=(room:string|null,kind:CueKind,id:unknown)=>{
  const identity=cueIdentity(kind,id),cue=triggerDirector?.active();
  if(room&&identity&&cue)cueBus?.publish(room,identity,kind,cue.effect==='morph'?{effect:'pulse',label:cue.label,key:cue.key,durationMs:cue.durationMs,priority:cue.priority,...(cue.sound!==undefined?{sound:cue.sound}:{})}:cue);
};
const messageRoom=(message:import('../src/chatbus').DisplayMessage)=>cueRoom(message.platform,message.channelName);
const wantsChoreography=()=> (rehearsal||!preview&&(!portable||portableStage)&&liveEnabled)&&cueGroup(options)>0;
const roomAllowed=(room:string|null)=>!!room&&cueRooms.includes(room);
const playTriggerSound=()=>{
  const sound=triggerDirector?.active()?.sound;
  if(!preview&&!localMuted&&!wantsChoreography()&&sound&&sound!=='off')(triggerAudio??=createEventChimes()).play(sound,35);
};
const configuredChorus=(o:OverlayOptions)=>triggerView?chorusThresholds(triggerView==='wall'?o.wallTriggerRules:o.chatTriggerRules,triggerView):[];
const chorusLevels=(o:OverlayOptions)=>[...new Set([...configuredChorus(o),...(view==='wall'&&o.wallChorus?[3]:[])])].sort((a,b)=>a-b);
const makeChorus=(o:OverlayOptions)=>{const thresholds=chorusLevels(o);return thresholds.length?createEmoteChorusDetector({thresholds}):null;};
let chorus=makeChorus(options);
let organicRules=configuredChorus(options);
const observeChorus=(event:OverlayLiveEvent,trustedLive:boolean)=>{
 if(event.type==='message'){
  if((organicRules.length||wantsChoreography())&&(!trustedLive||!messageRoom(event.message)))return null;
  if(wantsChoreography()&&(view!=='wall'||!roomAllowed(messageRoom(event.message))))return null;
 }
 return chorus?.observe(event)??null;
};
const handleChorus=(cue:EmoteChorusCue|null,trustedLive:boolean,commandFired:boolean)=>{
 if(!cue)return;
 const legacy=view==='wall'&&options.wallChorus&&cue.thresholds.includes(3);
 if(legacy)wallFeed?.reactToChant(cue.message,cue.art);
 if(commandFired)return;
 const triggered=trustedLive&&triggerDirector?.receiveChorus(cue,options[emoteSafetyKey]);
 if(triggered){playTriggerSound();if(view==='wall')publishCue(messageRoom(cue.message),'chorus',cue.message.id);}
 else if(legacy&&trustedLive&&cueBus&&view==='wall'&&(triggerDirector?.active()?.priority??1)<=2){
  const room=messageRoom(cue.message),id=cueIdentity('chorus',cue.message.id);
  if(room&&id)cueBus.publish(room,id,'chorus',{effect:'confetti',key:'chorus',label:'chorus',durationMs:4000});
 }
};
// A live message's visual effects are held, not its text row or its moderation event.
const messageEffects=(event:Extract<OverlayLiveEvent,{type:'message'}>,trustedLive:boolean):boolean=>{
  if(trustedLive&&!event.replay)previewArtwork?.observe(messageRoom(event.message),event.message,options[emoteSafetyKey]);
  if(!event.replay&&(!wantsChoreography()||(view==='wall'&&trustedLive&&roomAllowed(messageRoom(event.message))))){
    if(triggerDirector?.receiveMessage(event.message,trustedLive?options[emoteSafetyKey]:undefined)&&trustedLive){
      playTriggerSound();
      if(view==='wall')publishCue(messageRoom(event.message),'command',event.message.id);
      return true;
    }
  }
  return false;
};
const renderEvent=(event:OverlayLiveEvent,trustedLive:boolean,runEffects=true)=>{
  if(disposed||!admission.accept(event))return;
  if(event.type==='delete'||event.type==='clear'||event.type==='user-clear'){clearPreviewArtwork();triggerDirector?.cancelArtwork();triggerDirector?.cancelChorus();}
  let commandFired=false;
  if(event.type==='message'){
    if(event.replay&&view!=='chat')return;
    if(runEffects)commandFired=messageEffects(event,trustedLive);
    const filtered=filterEmoteArtwork(event.message,options[emoteSafetyKey]);
    if(chatFeed){
      if(runEffects)handleChorus(observeChorus({...event,message:filtered},trustedLive),trustedLive,commandFired);
      if(!chatDisplay.accept(event.message))return;
      // Filtering artwork can hide paid-cheer evidence; preserve original priority.
      const accepted=chatFeed.receive(filtered,filtered!==event.message&&options.chatPacingRate>0&&isPriorityChatMessage(event.message));
      if(accepted&&!event.replay)chatAnnouncements?.announce(()=>chatAnnouncement(filtered));
      return;
    }
    if(avatarScene&&filtered!==event.message){avatarScene.receive(filtered,false,false);return;}
    if(filtered!==event.message)event={...event,message:filtered};
  }
  const cue=observeChorus(event,trustedLive);
  if(consumer)applyLiveEvent(consumer,event);
  if(event.type==='delete'||event.type==='clear'||event.type==='user-clear')chatAnnouncements?.clear();
  handleChorus(cue,trustedLive,commandFired);
};
const cancelSourceVisuals=(sourceId:string)=>visualBuffer.cancelWhere(message=>message.sourceId===sourceId||messageRoom(message)===sourceId);
const receiveEvent=(event:OverlayLiveEvent,trustedLive=false)=>{
  if(disposed||!admission.accept(event))return;
  if(trustedLive)pinWidget?.observeLocal(event);
  if(event.type==='delete')visualBuffer.cancelWhere(message=>message.id===event.messageId);
  else if(event.type==='clear'){
    if(event.sourceId)cancelSourceVisuals(event.sourceId);else visualBuffer.clear();
  }else if(event.type==='user-clear'){
    visualBuffer.cancelWhere(message=>
      (!event.sourceId||message.sourceId===event.sourceId||messageRoom(message)===event.sourceId)&&Boolean(
        (event.userId&&message.user.id===event.userId)||
        (event.username&&message.user.username?.toLowerCase()===event.username.toLowerCase())
      ));
  }
  if(trustedLive&&event.type==='message'&&!event.replay){
    if(wallFeed||avatarScene){
      visualBuffer.hold(event.message,()=>renderEvent(event,true));
      return;
    }
    if(chatFeed){
      visualBuffer.hold(event.message,()=>{
        if(disposed||!admission.accept(event))return;
        const fired=messageEffects(event,true);
        const filtered=filterEmoteArtwork(event.message,options[emoteSafetyKey]);
        handleChorus(observeChorus({...event,message:filtered},true),true,fired);
      });
      renderEvent(event,true,false);
      return;
    }
  }
  renderEvent(event,trustedLive);
};
const bridge = managed||isolatedRulePreview||portable||view==='events' ? null : createOverlayBridge('myrqyry-overlay-kit-v1', event => {
  receiveEvent({type:'message',message:event.message});
});
const liveFeeds:{dispose():void}[]=[];
const sourceStates=new Map<string,WireLiveStatus['state']>();
const anyLiveIntent=()=>[...sourceStates.values()].some(hasLiveSourceIntent);
const syncHostedPreviewArtwork=()=>syncPreviewArtwork([...sourceStates].filter(([,state])=>state==='connected').map(([key])=>key));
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
  onEnter:()=>{visualBuffer.clear();chorus?.reset();triggerDirector?.clear();consumer?.clear();eventOverlay?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();milestoneWidget?.beginLive();},
  onLeave:()=>{visualBuffer.clear();chorus?.reset();triggerDirector?.clear();consumer?.clear();eventOverlay?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();milestoneWidget?.clear();seedPreview();},
});
const receiveLiveEvent=(event:OverlayLiveEvent)=>{
  if(event.type==='audience'){if(options.wallAudienceGlow)audienceGlow?.receive(event.envelope);return;}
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
const raidShockwaveGate=createRaidShockwaveGate();
const receiveRaidShockwave=(signal:Parameters<NonNullable<typeof eventOverlay>['receive']>[0],allowTest=false)=>{
  if(wallFeed&&options.wallRaidShockwave&&wallEnvironmentApplicable(options)&&raidShockwaveGate.accept(signal,allowTest))wallFeed.shockwave();
};
const receiveLiveSignal=(signal:Parameters<NonNullable<typeof eventOverlay>['receive']>[0])=>{
  if(!signal?.event||!signal.source)return;
  if(signal.event.type==='broadcast-state-reset'){
    clearPreviewArtwork();triggerDirector?.cancelArtwork();
    if(signal.source.channelName)invalidateSourceWidgets(signal.source.platform,signal.source.channelName,'none',signal.source.channelId);
    return;
  }
  if(signal.stream){previewGate.contentArrived();streamWidget?.receive(signal);}
  if(signal.pin){previewGate.contentArrived();pinWidget?.receive(signal);}
  if(signal.event.type==='reward-catalog'||signal.event.type==='reward-update'||signal.event.type==='subscription-end'||signal.event.type==='subscription-received')return;
  previewGate.contentArrived();
  receiveRaidShockwave(signal,rehearsal);
  milestoneWidget?.receive(signal);
  eventOverlay?.receive(signal);hypeWidget?.receive(signal);engagementWidget?.receive(signal);avatarScene?.receiveSignal(signal,rehearsal);
  if(!wantsChoreography()||(view==='wall'&&roomAllowed(cueRoom(signal.source.platform,signal.source.channelName))&&(rehearsal||signal.source.origin!=='test')&&signal.source.origin!=='replay')){
    const triggered=triggerDirector?.receiveSignal(signal,options[emoteSafetyKey]);
    if(triggered&&signal.source.origin==='live')playTriggerSound();
    if(triggered&&view==='wall'&&(rehearsal||signal.source.origin!=='test')&&signal.source.origin!=='replay'){
      const room=cueRoom(signal.source.platform,signal.source.channelName);
      const id=signal.event.id??JSON.stringify([signal.event.type,signal.event.occurredAtMs,signal.actor?.id??signal.actor?.username??'',signal.upstreamBatchId??'']);
      publishCue(room,'event',signal.event.type+':'+id);
    }
  }
};
let hostedFeeds:ReturnType<typeof createPreferredSourceSession>|null=null;
let pendingSources:ViewerSource[]|null=null;
const parentPackets=createParentPreviewPackets(window.parent,location.origin);
const onParentPacket=(event:MessageEvent)=>{if(!isolatedRulePreview&&preview&&window.parent!==window)parentPackets.receive(event);};
if(!managed)window.addEventListener('message',onParentPacket);
const onPreviewSources=(event:MessageEvent)=>{
  if(isolatedRulePreview||!preview||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-preview-sources'||!Array.isArray(event.data.sources))return;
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
if(!managed)window.addEventListener('message',onPreviewSources);
  const onLocalStatus=(status:WireLiveStatus)=>{
    const sources=status.sources??[];
    for(const source of sources.length?sources:[status]){
      if(source.state==='connected')continue;
      const room=cueRoom(source.platform,source.channel);
      if(room)cancelSourceVisuals(room);else if(!sources.length)visualBuffer.clear();
    }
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
    syncPreviewArtwork((sources.length?sources:[status]).flatMap(s=>{const room=cueRoom(s.platform,s.channel);return room&&s.state==='connected'?[room]:[];}));
    if(!shouldLive){triggerDirector?.cancelArtwork();triggerDirector?.cancelChorus();chorus?.reset();}
    previewGate.connectivityChanged(shouldLive);
    if(status.widgetSnapshot){engagementAnnouncements?.clear();hypeWidget?.clear();engagementWidget?.clear();pinWidget?.clear();streamWidget?.clear();}
    if(status.state!=='connected'&&!sources.length)pinWidget?.clearLocal();
    if(status.sources){
      pinWidget?.retainLocalSources(new Set(sources.filter(s=>s.state==='connected').flatMap(s=>{const ref=broadcastSourceRef(s.platform,s.channel);return ref?[ref.key]:[];})));
      const membership=broadcastMembership(sources);
      streamWidget?.retainSources(membership.active);
      pinWidget?.retainSources(membership.widgets);
      engagementWidget?.retainSources(membership.widgets);
      hypeWidget?.retainChannels(membership.twitchChannels);
    }
  };
const liveTopics=topicsForView(view,preview||!!managed||!!profileName||profileParams.get('stageChild')==='1'||options.eventLocalPins);
const startPreferredFeeds=(capability:PreferredLiveCapability|null)=>{
  if(disposed||!capability||(portable&&stageCueRequested&&!portableStage))return;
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
      topics:liveTopics,
      ...(managed?.browser?{previewOpen:managed.browser.open}:portableStageOpen?{previewOpen:portableStageOpen}:preview&&window.parent!==window?{previewOpen:parentPackets.open}:{}),
      receive:(source,packet)=>{
      const key=sourceKey(source);
      if(packet.type==='event')receiveLiveEvent(packet.value);
      else if(packet.type==='signal')receiveLiveSignal(packet.value);
      else{
        // The mixer may report aggregate "connecting" for an actual reconnect.
        const state=sourceConnectionState(source,packet.value);
        if(sourceStates.get(key)!==state){
          sourceStates.set(key,state);syncHostedPreviewArtwork();
          if(state!=='connected'){cancelSourceVisuals(key);pinWidget?.removeLocalSource(key);audienceGlow?.remove(key);}
          if(!hasLiveSourceIntent(state)){triggerDirector?.cancelArtwork();triggerDirector?.cancelChorus();chorus?.reset();}
          invalidateSourceWidgets(source.platform,source.channel,widgetRetention(source.platform,state));
          previewGate.connectivityChanged(anyLiveIntent());
        }
      }
    },onRemove:source=>{
      const key=sourceKey(source);cancelSourceVisuals(key);sourceStates.delete(key);syncHostedPreviewArtwork();audienceGlow?.remove(key);
      triggerDirector?.cancelArtwork();triggerDirector?.cancelChorus();chorus?.reset();consumer?.removeSource?.(key);invalidateSourceWidgets(source.platform,source.channel);
      previewGate.connectivityChanged(anyLiveIntent());
    }});
    hostedFeeds.sync(pendingSources??sources);
    if(preview&&window.parent!==window)window.parent.postMessage({type:'overlay-kit-preview-live-ready'},location.origin);
    return;
  }
  if(!liveEnabled)return;
  const stageRelay=subscribeParentStageRelay(packet=>{
   if(packet.type==='event')receiveLiveEvent(packet.value);else if(packet.type==='status')onLocalStatus(packet.value);else receiveLiveSignal(packet.value);
  });
  if(stageRelay)root.dataset.stageRelay='shared';
  liveFeeds.push(stageRelay??connectLiveSource(receiveLiveEvent,onLocalStatus,receiveLiveSignal,{endpoint:capability.websocketPath,topics:liveTopics}));
};
if(!managed&&!isolatedRulePreview&&(liveEnabled||(preview&&window.parent!==window)))void getPreferredLiveCapability().then(startPreferredFeeds);
// A source page is empty until actual input arrives. Only the studio iframes
// request synthetic preview fixtures; ordinary OBS pages display real events only.
if(preview && liveEnabled)seedPreview();
const applySettings=(next:OverlayOptions)=>{
  if(disposed)return;
  if(!next.wallAudienceGlow)audienceGlow?.reset();
  const previous=options;
  if(next[emoteSafetyKey]!==previous[emoteSafetyKey]){clearPreviewArtwork();triggerDirector?.cancelArtwork();}
  const previousAppearance=projected(previous),nextAppearance=projected(next);
  options=next;syncFrame(next);
  applyCrispKey(surface,sourceCrisp(next),view!=='chat'||next.backgroundAlpha>0);
  configureAnnouncements(next);
  const previousInsets=sourceBroadcastInsets(previous,view),nextInsets=sourceBroadcastInsets(next,view);
  if(JSON.stringify(previousInsets)!==JSON.stringify(nextInsets))applyBroadcastInsets(surface,nextInsets);
  if(next[emoteSafetyKey]!==previous[emoteSafetyKey]){visualBuffer.clear();triggerDirector?.cancelChorus();consumer?.clear();chorus?.reset();chatAnnouncements?.clear();}
  setEffectivePalette(previousAppearance,nextAppearance);
  const ignoredKey=view==='wall'?'wallIgnoredUsers':view==='avatars'?'avatarIgnoredUsers':'chatIgnoredUsers';
  if(next[ignoredKey]!==previous[ignoredKey]){clearPreviewArtwork();chorus?.reset();triggerDirector?.cancelChorus();triggerDirector?.cancelArtwork();admission=createUserAdmissionFilter(next[ignoredKey]);}
  if(next.chatHideCommands!==previous.chatHideCommands||next.chatHideEmoteOnly!==previous.chatHideEmoteOnly)chatDisplay=displayFilter(next);
  if(chatFeed){
    const patch=diffPreviewSettings(chatSettings(previousAppearance),chatSettings(nextAppearance));
    if(Object.keys(patch).length){chatFeed.configure(patch);chatFeed.refreshAppearance();}
  } else if(wallFeed){
    const before=wallSettings(previousAppearance),after=wallSettings(nextAppearance);
    const patch=diffPreviewSettings(before,after);
    if(JSON.stringify(before.safeZone)===JSON.stringify(after.safeZone))delete patch.safeZone;
    atlasPlayback?.configure(next,()=>wallFeed.clear());
    if(Object.keys(patch).length)wallFeed.configure(patch);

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
  if(JSON.stringify(chorusLevels(previous))!==JSON.stringify(chorusLevels(next))||JSON.stringify(configuredChorus(previous))!==JSON.stringify(configuredChorus(next))){chorus?.reset();triggerDirector?.cancelChorus();chorus=makeChorus(next);organicRules=configuredChorus(next);}
  syncChoreography();
  triggerPresentation?.syncClip();
  if(triggerView){
    const key=triggerView==='chat'?'chatTriggerRules':'wallTriggerRules';
    if(next[key]!==previous[key]){chorus?.reset();triggerDirector?.configure(next[key]);}

  }
};
const lookReveal=createLookReveal(surface);
const onPreviewSettings=(event:MessageEvent)=>{
  if(!preview||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-preview-settings')return;
  const next=normalizeOptions(event.data.settings);applySettings(next);
  lookReveal.play(event.data.reveal,Number.isInteger(event.data.revealIndex)?event.data.revealIndex:0,sourceCrisp(next));
};
if(!managed)window.addEventListener('message',onPreviewSettings);
// Only explicitly stage-owned, non-preview documents accept this narrow
// same-origin parent appearance channel. Transport and preview mode are fixed.
const stageChild=!managed&&!portable&&!preview&&location.hostname==='127.0.0.1'&&profileParams.get('stageChild')==='1'&&window.parent!==window;
const onStageAppearance=(event:MessageEvent)=>{
 if(!stageChild||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-stage-appearance'||typeof event.data.query!=='string'||event.data.query.length>32768)return;
 try{if(!window.parent.location.pathname.endsWith('/stage.html'))return;}catch{return;}
 if(view==='wall'||view==='chat'||view==='avatars'||view==='events'){const next=readOptions(event.data.query,view);applySettings(next);lookReveal.play(event.data.reveal,Number.isInteger(event.data.revealIndex)?event.data.revealIndex:0,sourceCrisp(next));}
};
if(stageChild)if(!managed)window.addEventListener('message',onStageAppearance);


const playbackHolds=eventOverlay?createPlaybackHolds(eventOverlay):null;
let sourceProfile:{dispose():void}|null=null;
if(!managed&&!portable&&!preview&&profileName&&profileKey(view,profileName)){
 root.dataset.profileName=profileName;root.dataset.profileState='waiting';
 const state=(value:'connected'|'waiting'|'disconnected')=>{root.dataset.profileState=value;};
 if(import.meta.env.VITE_OVERLAY_BROWSER_ONLY==='1'&&profileParams.get('profileMode')==='browser')
  sourceProfile=subscribeBrowserSourceProfile(view as OverlayEditorView,profileName,applySettings,state);
 else if(import.meta.env.VITE_OVERLAY_BROWSER_ONLY!=='1'&&location.hostname==='127.0.0.1'&&typeof EventSource!=='undefined'){
  if(profileParams.get('obsScene')==='1'){
   playbackHolds?.set('scene',true); // Hold queued alerts until the first local scene decision or stream error.
   sourceProfile=subscribeObsSceneProfile(view as OverlayEditorView,profileName,options,applySettings,value=>playbackHolds?.set('scene',value),(status,name,hasProfile)=>{
    root.dataset.obsSceneState=status;root.dataset.obsProfileName=name;
    state(status==='unavailable'?'disconnected':hasProfile?'connected':'waiting');
   });
  }else sourceProfile=subscribeSourceProfile(view as OverlayEditorView,profileName,applySettings,state);
 }
}
// A cache-clear action refreshes only synthetic fixtures. It cannot erase
// genuine live messages or alter ordinary OBS browser sources.
const onPreviewAssetsReset=(event:MessageEvent)=>{
  if(!preview||event.source!==window.parent||event.origin!==location.origin||
    event.data?.type!=='overlay-kit-preview-assets-reset'||previewGate.isLive()||!consumer)return;
  visualBuffer.clear();consumer.clear();chorus?.reset();seedPreview();
};
if(!managed)window.addEventListener('message',onPreviewAssetsReset);
// Synthetic button events are accepted only by preview iframes, never ordinary OBS sources.
const onPreviewSignal=(event:MessageEvent)=>{
  if(!preview || event.source!==window.parent || event.origin!==location.origin)return;
  if(avatarScene&&event.data?.type==='overlay-kit-avatar-celebration-preview'){
    if(!previewGate.isLive()&&event.data.signal?.source?.origin==='test')avatarScene.receiveSignal(event.data.signal,true);
    return;
  }
  if(wallFeed&&event.data?.type==='overlay-kit-wall-shockwave-preview'){
    if(!previewGate.isLive()&&event.data.signal?.source?.origin==='test')receiveRaidShockwave(event.data.signal,true);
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
if(!managed)window.addEventListener('message',onPreviewSignal);
// Paced test traffic stays in the owning preview iframe, never BroadcastChannel.
const onSimulatedChat=(event:MessageEvent)=>{
  if(!preview||!consumer||event.source!==window.parent||event.origin!==location.origin||
     event.data?.type!=='overlay-kit-simulated-chat')return;
  const message=event.data.message;
  if(!message||message.sourceId!=='preview:simulator'||typeof message.id!=='string'||!Array.isArray(message.parts)||!message.user)return;
  receiveEvent({type:'message',message});
};
if(!managed)window.addEventListener('message',onSimulatedChat);

// Explicitly synthetic manual trigger tests are accepted only from the owning
// same-origin control-room iframe, never from outside websites or live chat.
let syntheticTriggerId=0;
const testTrigger=(type:unknown,key:unknown,argument?:unknown,director=triggerDirector,ruleText?:string)=>{
  if(!director||(type!=='command'&&type!=='event')||typeof key!=='string')return;
  const configured=parseTriggerRules(ruleText??(triggerView==='chat'?options.chatTriggerRules:options.wallTriggerRules),
    triggerView==='chat'?'chat':'wall').rules;
  const selected=configured.find(rule=>rule.kind===type&&(rule.key===key||rule.key==='chorus'&&key==='chorus:'+rule.minCount));if(!selected)return;
  const id='synthetic-trigger-'+(++syntheticTriggerId);
  const art=()=>previewArtwork?.connected()
    ?previewArtwork.artwork(options[emoteSafetyKey]).map(emote=>({type:'emote' as const,emote}))
    :sampleMessage(0).parts.flatMap(p=>p.type==='emote'?[{...p,emote:{...p.emote,url:new URL(p.emote.url,location.href).href}}]:[]);

  if(selected.key==='chorus'){
    const message={...sampleMessage(0),id,sourceId:'preview:chorus'};
    const part=art()[0]??{type:'emote' as const,emote:{id:'preview-no-art',code:'',url:'',animated:false,overlays:[],modifiers:[]}};
    director.receiveChorus({message,art:part.emote,participants:selected.minCount!,thresholds:[selected.minCount!]},options[emoteSafetyKey]);
    return;
  }
  if(type==='command'){
    const lettering=preview&&selected.effect==='text'&&argument!==undefined?normalizeFormationText(argument):undefined;
    if(preview&&selected.effect==='text'&&argument!==undefined&&!lettering)return;
    director.receiveMessage({
      id,timestamp:Date.now(),sourceId:'preview:trigger',
      user:{name:preview&&selected.access==='broadcaster'?'Preview broadcaster':'Preview moderator',username:'preview_mod',roles:preview&&selected.access==='broadcaster'?['broadcaster']:['moderator'],badges:[]},
      parts:[{type:'text',text:key+(lettering?' '+lettering:'')},...(selected.emoteParticles?art():[])],
    },options[emoteSafetyKey]);
    return;
  }
  const sample=sampleSocialSignal(syntheticTriggerId);
  const count=selected.minCount??(configured.some(r=>r.key===key&&r.minCount!==undefined)?0:42);
  const activity=sampleTikTokAudience(key,count,id);
  if(activity){director.receiveSignal(activity);return;}
  const rewardKey=key.startsWith('reward-redemption:')?key.slice('reward-redemption:'.length):undefined;
  director.receiveSignal({...sample,
    ...(rewardKey?{reward:{id:rewardKey}}:{}),
    event:{...sample.event,id,type:(rewardKey?'reward-redemption':key) as typeof sample.event.type},
    ...(key==='cheer'?{measurements:{bits:count}}:key==='raid'||key==='gift-subscription'?{measurements:{count}}:key==='donation'&&selected.minCount!==undefined?{kickGift:{amount:count}}:{}),
    source:{...sample.source,...(key==='donation'&&selected.minCount!==undefined?{platform:'kick' as const}:{}),origin:'test'}});
};
const onPreviewTrigger=(event:MessageEvent)=>{
 if(!preview||event.source!==window.parent||event.origin!==location.origin)return;
 const data=event.data;
 if(data?.type==='overlay-kit-trigger-preview'){testTrigger(data.kind,data.key,data.argument);return;}
 if(data?.type!=='overlay-kit-trigger-audition'||!triggerView||isolatedRulePreview||!['command-tester','visual-builder'].includes(data.owner))return;
 if(data.action==='stop'){stopAudition(data.owner);return;}
 if(data.action!=='play'||typeof data.line!=='string')return;
 const parsed=parseTriggerRules(data.line,triggerView);
 if(parsed.errors.length||parsed.rules.length!==1)return;
 const rule=parsed.rules[0]!;
 if(data.owner==='command-tester'&&rule.kind!=='command')return;
 if(rule.effect==='text'&&data.argument!==undefined&&!normalizeFormationText(data.argument))return;
 stopAudition();
 auditionOwner=data.owner;
 const director=createTriggerDirector(triggerView,data.line,{onChange:cue=>{
   if(auditionDirector!==director)return;
   auditionCue=cue;
   if(!cue){auditionDirector=null;auditionOwner=null;director.dispose();}
   renderTriggerCue(!cue);
 }});
 auditionDirector=director;
 testTrigger(rule.kind,rule.key==='chorus'?'chorus:'+rule.minCount:rule.key,data.argument,director,data.line);
 if(!director.active())stopAudition();
};
if(!managed)window.addEventListener('message',onPreviewTrigger);
const onRehearsalPacket=(event:MessageEvent)=>{
 if(!rehearsal||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='overlay-kit-rehearsal-packet')return;
 const packet=event.data.packet;
 if(packet?.type==='event'&&packet.value?.type==='message'&&packet.value.message?.sourceId==='twitch:rehearsal')receiveLiveEvent(packet.value);
 else if(packet?.type==='signal'&&packet.value?.source?.origin==='test'&&packet.value.source.channelName==='rehearsal')receiveLiveSignal(packet.value);
};
if(rehearsal){setCueRooms(['twitch:rehearsal','kick:rehearsal','tiktok:rehearsal']);if(!managed)window.addEventListener('message',onRehearsalPacket);root.dataset.rehearsalReady='true';}
const actionTarget=profileParams.get('control');
let actionSubscription:{dispose():void}|undefined;
if(!managed&&!preview&&!portable&&import.meta.env.VITE_OVERLAY_BROWSER_ONLY!=='1'&&location.hostname==='127.0.0.1'&&profileKey(view,actionTarget)&&typeof EventSource!=='undefined'){
 root.dataset.controlTarget=actionTarget!;root.dataset.controlState='waiting';
 actionSubscription=subscribeLocalActions(view as OverlayEditorView,actionTarget!,action=>{
  switch(action.action){
   case 'pause':playbackHolds?.set('manual',true);break;
   case 'resume':playbackHolds?.set('manual',false);break;
   case 'skip':if(!playbackHolds?.held())eventOverlay?.skip();break;
   case 'replay':if(!playbackHolds?.held())eventOverlay?.replayLast();break;
   case 'mute':case 'unmute':localMuted=action.action==='mute';eventOverlay?.setMuted(localMuted);if(localMuted)triggerAudio?.stop();break;
   case 'clear':
    visualBuffer.clear();consumer?.clear();chorus?.reset();triggerDirector?.clear();triggerPresentation?.show(null);followerPresentation?.show(null);chatAnnouncements?.clear();
    if(eventOverlay){eventOverlay.clear();playbackHolds?.restore();}
    break;
   case 'playalong-reaction':{
    if(!wallFeed||profileParams.get('playalong')!=='1')break;
    const message=playalongReaction(action.key);
    if(message)wallFeed.receive(filterEmoteArtwork(message,options[emoteSafetyKey]));
    break;
   }
   case 'test-command':case 'test-event':testTrigger(action.action==='test-command'?'command':'event',action.key);break;
  }
 },state=>{root.dataset.controlState=state;});
}

const dispose=()=>{
  if(disposed)return;disposed=true;visualBuffer.clear();
  disposeProductionMorph();disposeSynapse();audienceGlow?.dispose();lookReveal.cancel();diagnostics?.dispose();chatAnnouncements?.dispose();eventAnnouncements?.dispose();engagementAnnouncements?.dispose();
  window.removeEventListener('message',onParentPacket);
  hostedFeeds?.dispose();window.removeEventListener('message',onPreviewSources);
  for(const feed of liveFeeds)feed.dispose(); bridge?.dispose();
  previewArtwork?.clear();stopAudition();cueBus?.dispose();followerPresentation?.dispose();triggerDirector?.dispose();triggerPresentation?.dispose();triggerAudio?.dispose();
  window.removeEventListener('pointerdown',unlockEventAudio,true);window.removeEventListener('keydown',unlockEventAudio,true);
  actionSubscription?.dispose();sourceProfile?.dispose();
  consumer?.dispose();atlasPlayback?.dispose(); eventOverlay?.dispose();hypeWidget?.dispose();engagementWidget?.dispose();pinWidget?.dispose();streamWidget?.dispose();milestoneWidget?.dispose();widgetMaterial?.dispose();widgetHost?.remove();paletteHandle.dispose();
  window.removeEventListener('message',onPreviewSignal);
  window.removeEventListener('message',onSimulatedChat);
  window.removeEventListener('message',onPreviewTrigger);window.removeEventListener('message',onRehearsalPacket);
  window.removeEventListener('message',onPreviewSettings);
  window.removeEventListener('message',onStageAppearance);
  window.removeEventListener('message',onPreviewAssetsReset);
  applyBroadcastInsets(surface,{top:0,right:0,bottom:0,left:0});
  applyCrispKey(surface,false);framePlayback.dispose();
  delete root.dataset.stageRelay;delete root.dataset.cueTransport;
};
if(managed){
 root.dataset.stageRelay='shared';
 try{if(managed.browser)startPreferredFeeds(managed.browser.capability);else if(managed.subscribe)liveFeeds.push(managed.subscribe(packet=>{
  if(disposed)return;
  if(packet.type==='event')receiveLiveEvent(packet.value);
  else if(packet.type==='signal')receiveLiveSignal(packet.value);
  else onLocalStatus(packet.value);
 }));}catch(error){dispose();throw error;}
}
return {applySettings,dispose,reveal(raw:unknown,index:number){if(!disposed)lookReveal.play(raw,index,sourceCrisp(options));}};
}
