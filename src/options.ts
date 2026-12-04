import {normalizeSpeechVoice} from './event-speech';
import {AVATAR_SPECIES,type AvatarSpeciesMode} from './avatar-species';
import {LOCALE_CHOICES,type TimestampLocale,type OverlayLocale} from './overlay-locale';
import type {BroadcastSafe} from './broadcast-safe';
import type {EmoteSafety} from './emote-safety';
import {COLORWAY_CHOICES,findColorway} from './colorway';
import {EVENT_SOUNDS,type EventSound} from './event-chimes';
import {serializeEventTemplates} from './event-templates';
import type {ChatTimestampFormat} from './chat-time';
/**
 * Single source of truth for the first Overlay Kit controls.
 * UI, presets, links, and renderer settings derive from this contract.
 * New options belong here only when a real consumer implements them.
 */
import { normalizeGoogleFontFamily } from './google-fonts';
import { EDGE_FADE_STYLES, EDGE_FADE_PATTERNS, type EdgeFadePattern, type EdgeFadeStyle, type EdgeFadeUnit } from './chat-edge-fade';
import type { ChatEntrance, ChatExit } from './chat-motion';
import type { ChatDeletionEffect } from './chat-deletion';
import type { WallEntrance, WallExit } from './wall-motion';
import type { BuiltinChatStyle } from './style-packs';
import { listWallStylePacks, type BuiltinWallStyle } from './wall-style-packs';
import { WALL_COLOR_CHOICES,WALL_FINISH_CHOICES,type WallColor,type WallFinish } from './wall-aesthetics';
import { normalizeIgnoredUsers } from './admission';
import {serializeTriggerRules} from './overlay-triggers';
import type { EmojiService, WallEmojiService } from './emoji-service';
import { EVENT_ACCENTS, EVENT_FAMILIES, EVENT_ENTRANCES, EVENT_EXITS, EVENT_STYLES, parseEventOverrides, serializeEventOverrides, type EventAccent, type EventEntrance, type EventExit, type EventFamily, type EventStyle } from './event-overrides';

export type OptionSection = 'Chat • Capacity' | 'Chat • Artwork' | 'Chat • Content' | 'Chat • Badges' | 'Chat • Typography' |
  'Chat • Layout' | 'Chat • Styling' | 'Chat • Animations' | 'Chat • Triggers' | 'Wall • Capacity' | 'Wall • Artwork' | 'Wall • Content' | 'Wall • Movement' | 'Wall • Recursive trails' | 'Wall • Placement' | 'Wall • Triggers' | 'Avatars • Population' | 'Avatars • Content' | 'Avatars • Behavior' | 'Events • Presentation' | 'Events • Triggers';

export interface OverlayOptions {
  chatCrispKey:boolean;eventCrispKey:boolean;
  chatTimestampLocale:TimestampLocale;eventLocale:OverlayLocale;
  chatAccessibleLiveRegions:boolean;eventAccessibleLiveRegions:boolean;
  chatBroadcastSafe:BroadcastSafe;chatBottomClearance:number;
  wallBroadcastSafe:BroadcastSafe;wallBottomClearance:number;
  avatarBroadcastSafe:BroadcastSafe;avatarBottomClearance:number;
  eventBroadcastSafe:BroadcastSafe;eventBottomClearance:number;
  chatPalette:string;
  wallPalette:string;
  avatarPalette:string;
  eventPalette:string;
  chatCueGroup:number;wallCueGroup:number;avatarCueGroup:number;eventCueGroup:number;
  chatTriggerRules:string;
  wallTriggerRules:string;
  eventDuration:number;
  eventPriority:boolean;
  eventMaxQueued:number;
  eventCoalesceMs:number;
  eventDedupeFollows:boolean;
  eventGapMs:number;
  eventMinCheerBits:number;
  eventMinRaidViewers:number;
  eventMinGiftCount:number;
  eventFont:number;
  eventPosition:'top'|'center'|'bottom';
  eventStyle:EventStyle;
  eventAccent:EventAccent;
  eventFamily:EventFamily;
  eventMotion:EventEntrance;
  eventMotionMs:number;
  eventExit:EventExit;
  eventExitMs:number;
  eventSound:EventSound;
  eventVolume:number;
  eventSpeechEnabled:boolean;
  eventSpeechVoice:string;
  eventSpeechRate:number;
  eventSpeechMinBits:number;
  eventOverrides:string;
  eventTemplates:string;
  eventShowQuote:boolean;
  eventInlineArtwork:boolean;
  eventEmojiService:EmojiService;
  eventShowProgress:boolean;
  eventHypeTrain:boolean;
  eventWidgetCountdown:boolean;
  eventWidgetCompact:boolean;
  eventWidgetDimAfter:number;
  eventSessionMilestones:boolean;
  eventWidgetStyle:EventStyle;
  eventWidgetMotion:EventEntrance;
  eventWidgetMotionMs:number;
  eventWidgetExit:EventExit;
  eventWidgetExitMs:number;
  eventPoll:boolean;
  eventPinnedMessage:boolean;
  eventStreamStatus:boolean;
  eventPrediction:boolean;
  eventGoal:boolean;
  eventCharity:boolean;
  eventCharityDonations:boolean;
  eventAutomaticRewards:boolean;
  eventPowerUps:boolean;
  eventEngagementPosition:'top'|'bottom';
  eventHypePosition:'top'|'bottom';
  eventRewards:boolean;
  eventShoutouts:boolean;
  eventAdBreaks:boolean;
  eventSubs:boolean;
  eventFollows:boolean;
  eventRaids:boolean;
  eventCheers:boolean;
  avatarIgnoredUsers:string;
  avatarEmoteSafety:EmoteSafety;
  chatEmoteSafety:EmoteSafety;
  wallEmoteSafety:EmoteSafety;
  avatarsMax: number;
  avatarSize: number;
  avatarActivity: 'calm' | 'playful';
  avatarNames: boolean;
  avatarExpressive:boolean;
  avatarSpecies:AvatarSpeciesMode;
  avatarCommands:boolean;
  avatarSocialCelebrations:boolean;
  avatarInactivityMinutes:number;
  avatarRoleAccessories:boolean;avatarViewerColors:boolean;
  avatarThoughtArtwork:boolean;
  avatarSpeechBubbles:boolean;
  avatarLayeredDepth:boolean;
  chatIgnoredUsers:string;
  chatHideCommands:boolean;
  chatHideEmoteOnly:boolean;
  chatPacingRate:number;
  max: number;
  ttl: number;
  size: number;
  wallMax: number;
  wallMaxPerMessage:number;
  wallMaxDuplicates:number;
  wallTtl: number;
  wallSize: number;
  wallEmojiService: WallEmojiService;
  wallGifs:boolean;
  wallIgnoredUsers:string;
  motion: 'still' | 'float' | 'bounce' | 'burst' | 'orbit' | 'sway' | 'flutter' | 'collide';
  wallEnter: WallEntrance;
  wallExit: WallExit;
  wallEnterMs: number;
  wallExitMs: number;
  wallField: 'none' | 'constellation' | 'recursion';
  wallTrailHalfLife:number; wallTrailTwist:number; wallTrailZoom:number; wallTrailOpacity:number;
  wallTrailDensity:number; wallTrailResolution:number; wallTrailSpin:number;
  wallChorus: boolean;
  wallStyle: BuiltinWallStyle;
  wallColor: WallColor;
  wallFinish: WallFinish;
  font: number;
  usernameSize: number;
  identityContrast:boolean;
  textColorSource: 'theme' | 'user-color' | 'name-paint';
  fontWeight:number;
  letterSpacing:number;
  fontFamily: 'system' | 'rounded' | 'mono' | 'serif';
  googleFont: string;
  chatEmojiService: EmojiService;
  showBadges: boolean;
  showPlatformBadges: boolean;
  badgeOrder: 'provider' | 'grouped';
  ffzBotPair: boolean;
  platformStripe: boolean;
  showSourceBadges: boolean;
  showViewerBadges: boolean;
  showRoleBadges: boolean;
  showSubscriberBadges: boolean;
  showGifterBadges: boolean;
  showCosmeticBadges: boolean;
  showNames: boolean;
  showTimestamp: boolean;
  timestampFormat:ChatTimestampFormat;
  showChannel:boolean;
  jumboEmotes:'off'|'1.5x'|'2x';
  showReplies:boolean;
  showMessageTraits:boolean;
  showCheerBits:boolean;
  /** Presentation only: compact URL labels are not clickable in OBS. */
  linkDisplay:'compact'|'domain'|'hidden'|'full';
  align: 'left' | 'center' | 'right';
  textAlign: 'left' | 'center' | 'right';
  vertical: 'top' | 'bottom';
  chatLayout: 'stack' | 'strip' | 'spotlight';
  repeatMode: 'off' | 'count' | 'refresh' | 'bump';
  repeatMatch: 'exact' | 'normalized' | 'near';
  repeatScope: 'sender' | 'channel';
  repeatWindow: number;
  repeatShowCount: boolean;
  repeatStackNames: boolean;
  repeatNameLimit: number;
  nameplateStyle: 'inline' | 'floating';
  newLineAfterUsername: boolean;
  /** Historical Horizontal Strip single/double choice, retained for migration. */
  stripRows: 'single' | 'double';
  chatStyle: BuiltinChatStyle;
  spacing: number;
  padding: number;
  /** A per-message pixel cap. Zero leaves the selected layout unchanged. */
  maxMessageWidth: number;
  /** Expand short bubbles to the positive width cap, within the layout. */
  uniformMessageWidth: boolean;
  lineHeight: number;
  backgroundAlpha: number;
  messageBackground: 'theme' | 'user-color' | 'name-paint';
  messagePaintBlur: number;
  messageOutline: number;
  radius: number;
  edgeFade: number;
  edgeFadeStyle: EdgeFadeStyle;
  edgeFadeUnit: EdgeFadeUnit;
  edgeFadePixels: number;
  edgeFadeOpacity: number;
  edgeFadeHold: number;
  edgeFadeSteps: number;
  edgeFadePattern: EdgeFadePattern;
  edgeFadePatternSize: number;
  stroke: number;
  shadow: 'none' | 'soft' | 'strong';
  enter: ChatEntrance;
  exit: ChatExit;
  enterMs: number;
  exitMs: number;
  deleteEffect: ChatDeletionEffect;
  deleteMs: number;
  letterEnter: 'none' | 'fade' | 'rise' | 'pop' | 'scramble' | 'slide' | 'drop' | 'flip' | 'twist' | 'wave' | 'spring' | 'drift' | 'soft-land' | 'typewriter' | 'split-flap' | 'stagger-fade' | 'blur-focus' | 'curtain-wipe' | 'glitch-split' | 'dissolve' | 'fold-collapse' | 'gravity-drop';
  letterEnterMs:number;
  letterExit: 'none' | 'fade' | 'sink' | 'scatter' | 'slide' | 'flip' | 'shrink' | 'twist';
  smoothReflow: boolean;
  reflowMs: number;
  wallSpeed: number;
  wallDistance: number;
  spawn: 'full' | 'top' | 'bottom' | 'edges';
  wallSafeZone:boolean;wallSafeX:number;wallSafeY:number;wallSafeWidth:number;wallSafeHeight:number;
}
export const OPTIONS_VERSION = 1 as const;
export const DEFAULT_OPTIONS: Readonly<OverlayOptions> = Object.freeze({
  chatCrispKey:false,eventCrispKey:false,
  chatTimestampLocale:'system',eventLocale:'en',
  chatAccessibleLiveRegions:false,eventAccessibleLiveRegions:false,
  chatBroadcastSafe:'off',chatBottomClearance:0,wallBroadcastSafe:'off',wallBottomClearance:0,avatarBroadcastSafe:'off',avatarBottomClearance:0,eventBroadcastSafe:'off',eventBottomClearance:0,
  chatCueGroup:0,wallCueGroup:0,avatarCueGroup:0,eventCueGroup:0,
  chatTriggerRules:'',wallTriggerRules:'',
  chatEmoteSafety:'off',wallEmoteSafety:'off',avatarEmoteSafety:'off',
  chatPalette:'theme',eventPalette:'theme',wallPalette:'theme',avatarPalette:'theme',eventDuration:6,eventFont:36,eventPosition:'center',eventStyle:'soft',eventAccent:'theme',eventFamily:'system',eventMotion:'rise',eventMotionMs:340,eventExit:'fade',eventExitMs:300,eventSound:'off',eventVolume:35,eventSpeechEnabled:false,eventSpeechVoice:'',eventSpeechRate:1,eventSpeechMinBits:500,eventOverrides:'',eventTemplates:'',eventShowQuote:false,eventInlineArtwork:false,eventEmojiService:'system',eventShowProgress:false,eventHypeTrain:false,eventWidgetCountdown:false,eventWidgetCompact:false,eventWidgetDimAfter:0,eventSessionMilestones:false,eventWidgetStyle:'soft',eventWidgetMotion:'none',eventWidgetMotionMs:340,eventWidgetExit:'none',eventWidgetExitMs:300,eventPoll:false,eventPinnedMessage:false,eventStreamStatus:false,eventPrediction:false,eventGoal:false,eventCharity:false,eventCharityDonations:true,eventAutomaticRewards:true,eventPowerUps:true,eventEngagementPosition:'bottom',eventHypePosition:'top',eventRewards:true,eventShoutouts:false,eventAdBreaks:false,
  eventPriority:false,eventMaxQueued:8,eventCoalesceMs:0,eventDedupeFollows:false,eventGapMs:0,eventMinCheerBits:0,eventMinRaidViewers:0,eventMinGiftCount:0,
  eventSubs:true,eventFollows:true,eventRaids:true,eventCheers:true,
  avatarsMax: 24, avatarSize: 54, avatarActivity: 'playful', avatarNames: true, avatarExpressive:false,avatarSpecies:'bunny',avatarCommands:false,avatarSocialCelebrations:false,avatarInactivityMinutes:0,avatarRoleAccessories:false,avatarViewerColors:false,avatarThoughtArtwork:false,avatarSpeechBubbles:false,avatarLayeredDepth:false, avatarIgnoredUsers:'',
  chatIgnoredUsers:'', chatHideCommands:false,chatHideEmoteOnly:false,chatPacingRate:0,wallMaxPerMessage:0,wallMaxDuplicates:0, max: 40, ttl: 15, size: 48, wallMax: 40, wallTtl: 15, wallSize: 48, wallIgnoredUsers:'',
  chatEmojiService:'system', wallEmojiService:'off', wallGifs:false, motion: 'float',
  font: 20, fontWeight:400,letterSpacing:0,usernameSize:0, identityContrast:false,textColorSource:'theme', fontFamily: 'system', googleFont: '', showBadges: true,
  showPlatformBadges:true,badgeOrder:'provider',ffzBotPair:false,platformStripe:false,showSourceBadges:true,showViewerBadges:true,showRoleBadges:true,
  showSubscriberBadges:true,showGifterBadges:true,showCosmeticBadges:true,showNames: true,
  showTimestamp: false, timestampFormat:'locale',showChannel:false,jumboEmotes:'off', showReplies:false,showMessageTraits:false,showCheerBits:false, linkDisplay:'compact', align: 'left', textAlign:'left', vertical: 'bottom', chatLayout: 'stack', repeatMode:'off',repeatMatch:'exact',repeatScope:'sender',repeatWindow:15,repeatShowCount:true,repeatStackNames:true,repeatNameLimit:4, nameplateStyle:'inline', newLineAfterUsername:true, stripRows: 'double', chatStyle: 'plain',
  spacing: 8, padding: 18, maxMessageWidth:0, uniformMessageWidth:false, lineHeight: 1.45,
  backgroundAlpha: 72, messageBackground:'theme', messagePaintBlur:0, messageOutline:0, radius: 12, edgeFade:0, edgeFadeStyle:'linear', edgeFadeUnit:'percent', edgeFadePixels:120, edgeFadeOpacity:0, edgeFadeHold:0, edgeFadeSteps:4, edgeFadePattern:'none', edgeFadePatternSize:6, stroke: 0, shadow: 'soft',
  enter: 'rise', exit: 'fade', enterMs: 320, exitMs: 260,
  deleteEffect: 'mixed', deleteMs: 350,
  letterEnter: 'none', letterEnterMs:320, letterExit: 'none',
  smoothReflow: false, reflowMs: 240,
  wallSpeed: 1, wallDistance: 24, spawn: 'full', wallSafeZone:false,wallSafeX:70,wallSafeY:70,wallSafeWidth:30,wallSafeHeight:30,
  wallEnter: 'none', wallExit: 'none', wallEnterMs: 340, wallExitMs: 260,
  wallField: 'none', wallTrailHalfLife:1.2,wallTrailTwist:8,wallTrailZoom:-8,wallTrailOpacity:70,wallTrailDensity:20,wallTrailResolution:50,wallTrailSpin:.6, wallChorus:false, wallStyle: 'original', wallColor:'original', wallFinish:'none',
});
type OptionKind = 'range' | 'toggle' | 'select' | 'font' | 'user-list' | 'overrides' | 'trigger-rules' | 'event-templates' | 'speech-voice';
export interface OptionDefinition<K extends keyof OverlayOptions = keyof OverlayOptions> {
  key: K;
  query: string;
  section: OptionSection;
  label: string;
  hint: string;
  kind: OptionKind;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  choices?: readonly { value: string; label: string }[];
}
const choices = (...options: string[]) =>
  options.map(text => ({ value: text, label: text.replace(/-/g, ' ').replace(/^./, s => s.toUpperCase()) }));
export const OPTION_DEFINITIONS: readonly OptionDefinition[] = [
  {key:'chatCrispKey',query:'chatCrispKey',section:'Chat • Styling',kind:'toggle',label:'Chroma-key crisp edges',hint:'Use flat opaque or transparent chat fills, hard outlines, and no soft motion, shadows or edge feathers. Temporarily overrides material and paint styling; original settings are retained.'},
  {key:'eventCrispKey',query:'eventCrispKey',section:'Events • Presentation',kind:'toggle',label:'Chroma-key crisp edges',hint:'Use opaque flat alert and widget cards with hard outlines and no entrance/exit fades, even for per-alert appearance overrides. Timing and sounds are preserved.'},
  {key:'chatTimestampLocale',query:'chatTimestampLocale',section:'Chat • Content',kind:'select',label:'Timestamp language',hint:'Choose a language for system-format clock time and relative ages. Explicit 12/24-hour numeric formats remain unchanged.',choices:[{value:'system',label:'System / legacy relative labels'},...LOCALE_CHOICES]},
  {key:'eventLocale',query:'eventLocale',section:'Events • Presentation',kind:'select',label:'Alert language',hint:'Localized default alert wording and integer template fields. Provider names, money amounts, quotes and custom template text remain unchanged.',choices:LOCALE_CHOICES},
  {key:'chatAccessibleLiveRegions',query:'chatAccessibleLiveRegions',section:'Chat • Content',kind:'toggle',label:'Accessible live announcements',hint:'Optional polite screen-reader updates on companion browser pages. Samples accepted new chat at most once every two seconds; does not announce replay or Studio previews.'},
  {key:'eventAccessibleLiveRegions',query:'eventAccessibleLiveRegions',section:'Events • Presentation',kind:'toggle',label:'Accessible live announcements',hint:'Optional polite screen-reader updates for displayed alerts and engagement phase changes on companion browser pages. Does not announce every progress update or Studio previews.'},
  {key:'chatBroadcastSafe',query:'chatBroadcastSafe',section:'Chat • Layout',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'chatBottomClearance',query:'chatBottomClearance',section:'Chat • Layout',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'wallBroadcastSafe',query:'wallBroadcastSafe',section:'Wall • Placement',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'wallBottomClearance',query:'wallBottomClearance',section:'Wall • Placement',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'avatarBroadcastSafe',query:'avatarBroadcastSafe',section:'Avatars • Behavior',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'avatarBottomClearance',query:'avatarBottomClearance',section:'Avatars • Behavior',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'eventBroadcastSafe',query:'eventBroadcastSafe',section:'Events • Presentation',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'eventBottomClearance',query:'eventBottomClearance',section:'Events • Presentation',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'eventDuration',query:'eventDuration',section:'Events • Presentation',kind:'range',label:'Alert duration',hint:'Seconds before the next notification starts.',min:1,max:30,step:1,unit:'s'},
  {key:'eventFont',query:'eventFont',section:'Events • Presentation',kind:'range',label:'Alert text size',hint:'Main notification text size in pixels.',min:16,max:80,step:1,unit:'px'},
  {key:'eventPosition',query:'eventPosition',section:'Events • Presentation',kind:'select',label:'Placement',hint:'Where notifications appear in the source.',choices:choices('top','center','bottom')},
  {key:'eventPalette',query:'eventPalette',section:'Events • Presentation',kind:'select',label:'Colorway palette',hint:'Use actual Colorway theme roles on Soft alerts and widgets. Material-specific styles retain their own colors.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'wallPalette',query:'wallPalette',section:'Wall • Artwork',kind:'select',label:'Colorway palette',hint:'Colorway accents for wall halo, triggers and cue particles. Emote artwork retains its actual source colors.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'avatarPalette',query:'avatarPalette',section:'Avatars • Population',kind:'select',label:'Colorway palette',hint:'Theme thought bubbles and viewer nameplates without replacing each viewer’s creature colors.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'chatPalette',query:'chatPalette',section:'Chat • Styling',kind:'select',label:'Colorway palette',hint:'Apply Colorway colors to chat bubbles; viewer paints retain their own appearance.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'eventStyle',query:'eventStyle',section:'Events • Presentation',kind:'select',label:'Appearance',hint:'Background and typography treatment.',choices:choices(...EVENT_STYLES)},
  {key:'eventAccent',query:'eventAccent',section:'Events • Presentation',kind:'select',label:'Accent',hint:'Heading, rim and glow color, independent of the appearance and event type.',choices:choices(...EVENT_ACCENTS)},
  {key:'eventFamily',query:'eventFamily',section:'Events • Presentation',kind:'select',label:'Typeface',hint:'Font family for both the heading and message, independent of text size.',choices:choices(...EVENT_FAMILIES)},
  {key:'eventMotion',query:'eventMotion',section:'Events • Presentation',kind:'select',label:'Entrance',hint:'Optional one-shot arrival; no continuous animation loops.',choices:choices(...EVENT_ENTRANCES)},
  {key:'eventMotionMs',query:'eventMotionMs',section:'Events • Presentation',kind:'range',label:'Entrance duration',hint:'How long each alert takes to arrive. None skips the entrance.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventExit',query:'eventExit',section:'Events • Presentation',kind:'select',label:'Exit',hint:'Animate out after each alert expires, even with nothing queued.',choices:choices(...EVENT_EXITS)},
  {key:'eventExitMs',query:'eventExitMs',section:'Events • Presentation',kind:'range',label:'Exit duration',hint:'Time to animate away before the next alert.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventTemplates',query:'eventTemplates',section:'Events • Presentation',kind:'event-templates',label:'Alert text templates',hint:'One rule per line: raid title = Welcome, {viewer}! or raid message = {viewer} brought {count} viewers. Fields: viewer, channel, platform, count, bits, amount, currency, tier, reward, cost, target, direction, duration, months, streak, kicks, gift, notifications (merged alerts). Missing values fall back to the original wording.'},
  {key:'eventSessionMilestones',query:'sessionMilestones',section:'Events • Presentation',kind:'toggle',label:'Session milestone counters',hint:'Observed live subscription notices, reported gifts, Bits, raids and reported raid viewers since enabled. Session-local; excludes replay and ambiguous batches.'},
  {key:'eventWidgetCompact',query:'widgetCompact',section:'Events • Presentation',kind:'toggle',label:'Compact persistent banners',hint:'Render goals, charity, stream status and pins as single-line banners. Long text can be visually shortened; polls and predictions retain their full layout.'},
  {key:'eventWidgetDimAfter',query:'widgetDimAfter',section:'Events • Presentation',kind:'range',label:'Dim persistent banners after',hint:'Zero disables dimming. Quiet goals, charity, stream status and pins fade to 65% opacity after 5–120 seconds; substantive updates restore full visibility. Crisp-key mode suppresses dimming.',min:0,max:120,step:5,unit:'s'},
  {key:'eventWidgetCountdown',query:'widgetCountdown',section:'Events • Presentation',kind:'toggle',label:'Widget countdowns',hint:'Show remaining time for polls, open predictions and Hype Trains when expiry is known, and display lease time for pinned messages.'},
  {key:'eventWidgetStyle',query:'widgetStyle',section:'Events • Presentation',kind:'select',label:'Persistent widget appearance',hint:'Apply the same local Chat and Wall material packs to Hype Train, poll, prediction and goal cards, independently of alerts.',choices:choices(...EVENT_STYLES)},
  {key:'eventWidgetMotion',query:'widgetMotion',section:'Events • Presentation',kind:'select',label:'Persistent widget entrance',hint:'One-shot animation for newly displayed widgets.',choices:choices(...EVENT_ENTRANCES)},
  {key:'eventWidgetMotionMs',query:'widgetMotionMs',section:'Events • Presentation',kind:'range',label:'Widget entrance duration',hint:'Time for the selected entrance.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventWidgetExit',query:'widgetExit',section:'Events • Presentation',kind:'select',label:'Persistent widget completion exit',hint:'One-shot exit at the end of the five-second completion hold.',choices:choices(...EVENT_EXITS)},
  {key:'eventWidgetExitMs',query:'widgetExitMs',section:'Events • Presentation',kind:'range',label:'Widget exit duration',hint:'Time for the selected completion exit.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventStreamStatus',query:'streamStatus',section:'Events • Presentation',kind:'toggle',label:'Stream status widget',hint:'Show the last reported live/offline state for connected Kick and Twitch sources.'},
  {key:'eventPinnedMessage',query:'pinnedMessage',section:'Events • Presentation',kind:'toggle',label:'Pinned message widget',hint:'Show native Kick pins and authorized Twitch pin observations in the persistent widget lane. Twitch requires broadcaster sign-in with pin-read permission.'},
  {key:'eventPoll',query:'poll',section:'Events • Presentation',kind:'toggle',label:'Poll widget',hint:'Display Twitch, Kick and official YouTube poll choices and reported vote totals.'},
  {key:'eventPrediction',query:'prediction',section:'Events • Presentation',kind:'toggle',label:'Prediction widget',hint:'Display Channel Points stakes, participants, lock and result.'},
  {key:'eventCharity',query:'charity',section:'Events • Presentation',kind:'toggle',label:'Charity campaign widget',hint:'Show campaign progress in the original currency; stays visible until the campaign stops.'},
  {key:'eventShoutouts',query:'eventShoutouts',section:'Events • Triggers',kind:'toggle',label:'Shoutouts',hint:'Show incoming and outgoing Twitch shoutouts. Requires broadcaster authorization.'},
  {key:'eventAdBreaks',query:'eventAdBreaks',section:'Events • Triggers',kind:'toggle',label:'Ad break starts',hint:'Show the reported start and duration, not a guarantee of what every viewer sees. Requires broadcaster authorization.'},
  {key:'eventCharityDonations',query:'charityDonations',section:'Events • Triggers',kind:'toggle',label:'Charity donations',hint:'Show Twitch charity donations independently of ordinary donations.'},
  {key:'eventAutomaticRewards',query:'automaticRewards',section:'Events • Triggers',kind:'toggle',label:'Automatic rewards',hint:'Show automatic Channel Points rewards when channel reward alerts are enabled.'},
  {key:'eventPowerUps',query:'powerUps',section:'Events • Triggers',kind:'toggle',label:'Power-ups',hint:'Show built-in paid and custom Twitch Power-ups when channel reward alerts are enabled.'},
  {key:'eventGoal',query:'goal',section:'Events • Presentation',kind:'toggle',label:'Creator goal widget',hint:'Display progress and actual goal completion.'},
  {key:'eventEngagementPosition',query:'engagementPosition',section:'Events • Presentation',kind:'select',label:'Engagement widget placement',hint:'Independent placement for polls, predictions, goals and charity campaigns.',choices:choices('top','bottom')},
  {key:'eventHypeTrain',query:'hypeTrain',section:'Events • Presentation',kind:'toggle',label:'Hype Train widget',hint:'Persistent progress by Twitch channel; updates in place and disappears at expiry or after completion. Requires broadcaster events.'},
  {key:'eventHypePosition',query:'hypePosition',section:'Events • Presentation',kind:'select',label:'Hype Train placement',hint:'Independent of alert placement.',choices:choices('top','bottom')},
  {key:'eventRewards',query:'eventRewards',section:'Events • Triggers',kind:'toggle',label:'Channel point rewards',hint:'Show provider-delivered channel reward redemptions.'},
  {key:'eventShowProgress',query:'eventProgress',section:'Events • Presentation',kind:'toggle',label:'Alert duration indicator',hint:'Show a thin countdown line for the remaining display time. Pauses with the queue and disappears during exit. Off by default.'},
  {key:'eventInlineArtwork',query:'eventInlineArtwork',section:'Events • Presentation',kind:'toggle',label:'Inline quote and pin artwork',hint:'Render explicitly supplied emotes in quotes and pins; hide known flagged artwork. Text-only messages remain text or use the selected Unicode artwork service.'},
  {key:'eventEmojiService',query:'eventEmoji',section:'Events • Presentation',kind:'select',label:'Event emoji artwork service',hint:'Used only when inline artwork is enabled. Hosted Unicode artwork falls back to native glyphs.',choices:[{value:'system',label:'System emoji (native)'},{value:'noto',label:'Google Noto Color Emoji'},{value:'twemoji',label:'Twemoji'},{value:'openmoji',label:'OpenMoji'}]},
  {key:'eventShowQuote',query:'eventQuote',section:'Events • Presentation',kind:'toggle',label:'Viewer message quote',hint:'Display a short excerpt of the actual event message when supplied by Chatbus. Off by default.'},
  {key:'eventSound',query:'eventSound',section:'Events • Presentation',kind:'select',label:'Alert chime',hint:'Locally synthesized notification sound. Auto selects a cue by event type. Off is silent. Preview audio only plays when you click Audition.',choices:choices(...EVENT_SOUNDS)},
  {key:'eventVolume',query:'eventVolume',section:'Events • Presentation',kind:'range',label:'Alert audio volume',hint:'Volume shared across every alert type, including overrides. Zero mutes chimes and speech.',min:0,max:100,step:1,unit:'%'},
  {key:'eventSpeechEnabled',query:'eventSpeech',section:'Events • Presentation',kind:'toggle',label:'Local speech readout',hint:'Speak the canonical summary of qualifying cheers, donations and channel rewards instead of their chime. Local voices only; no viewer quote or custom template text. Preview stays silent.'},
  {key:'eventSpeechVoice',query:'eventSpeechVoice',section:'Events • Presentation',kind:'speech-voice',label:'Local speech voice',hint:'Choose a device-local voice. Automatic uses a local voice matching the alert language. Missing voices fall back to the configured chime, never remote speech.'},
  {key:'eventSpeechRate',query:'eventSpeechRate',section:'Events • Presentation',kind:'range',label:'Speech rate',hint:'Rate for future alert speech.',min:.75,max:1.5,step:.05,unit:'×'},
  {key:'eventSpeechMinBits',query:'eventSpeechMinBits',section:'Events • Triggers',kind:'range',label:'Minimum Bits for speech',hint:'Only cheers with an explicit amount at or above this threshold are spoken.',min:1,max:10000,step:1,unit:' bits'},

  {key:'eventOverrides',query:'overrides',section:'Events • Presentation',kind:'overrides',label:'Type and tier overrides',hint:'Layer appearance, motion and chime settings over the base Events settings for one event type, or for one provider tier such as Twitch 3, Prime, or a YouTube member level. Optional minimum bits, raid viewers, gifts or Kicks and per-alert dwell. Highest qualifying threshold wins within its tier scope; later rules win ties.'},
  {key:'wallCueGroup',query:'wallCueGroup',section:'Wall • Triggers',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Publish authorized Wall rules and enabled emote chorus to matching live sources. Use one publishing Wall per group.',min:0,max:99,step:1},
  {key:'chatCueGroup',query:'chatCueGroup',section:'Chat • Triggers',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Receive synchronized spotlight cues instead of local live trigger rules.',min:0,max:99,step:1},
  {key:'avatarCueGroup',query:'avatarCueGroup',section:'Avatars • Behavior',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Celebrate with existing avatars when a matching Wall sends a cue.',min:0,max:99,step:1},
  {key:'eventCueGroup',query:'eventCueGroup',section:'Events • Triggers',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Show synchronized pulse cues; command and chorus cues can use the configured alert chime when idle.',min:0,max:99,step:1},
  {key:'chatTriggerRules',query:'chatTriggers',section:'Chat • Triggers',kind:'trigger-rules',label:'Commands and channel events',hint:'One rule per line: !hype -> confetti @mods 6s or raid -> spotlight 8s. Stream transitions: stream-online -> pulse 5s. Reward-specific syntax: reward-redemption:REWARD-ID -> pulse 5s. Click Load examples for ready-made recipes. Commands require moderator/broadcaster by default; @any explicitly allows everyone.'},
  {key:'wallTriggerRules',query:'wallTriggers',section:'Wall • Triggers',kind:'trigger-rules',label:'Commands and channel events',hint:'One rule per line: !hype -> confetti @mods 6s or subscription -> holo-foil 8s. Stream transitions: stream-online -> pulse 5s. Reward-specific syntax: reward-redemption:REWARD-ID -> pulse 5s. Click Load examples for ready-made recipes. Commands require moderator/broadcaster by default; @any explicitly allows everyone.'},
  {key:'eventPriority',query:'eventPriority',section:'Events • Triggers',kind:'toggle',label:'Prioritize milestone alerts',hint:'Raids, subscriptions, gifts and donations jump ahead of queued ordinary alerts, never interrupting the current card. Under pressure, ordinary alerts are discarded before milestones.'},
  {key:'eventDedupeFollows',query:'eventDedupeFollows',section:'Events • Triggers',kind:'toggle',label:'Suppress repeat follows',hint:'Remember up to 1,024 recently admitted identified followers per source session. Repeated follows from the same account and room do not create another alert.'},
  {key:'eventGapMs',query:'eventGapMs',section:'Events • Triggers',kind:'range',label:'Inter-alert quiet gap',hint:'Zero is off; positive values use at least 300ms. Starts after the outgoing card is gone. Explicit replay can bypass the gap.',min:0,max:1000,step:100,unit:'ms'},
  {key:'eventCoalesceMs',query:'eventCoalesceMs',section:'Events • Triggers',kind:'range',label:'Waiting alert merge window',hint:'0 is off. Merge consecutive waiting follow, cheer and gift notifications within this fixed window (ms). Active alerts are never interrupted. Gift summaries report the largest known batch, not a potentially duplicated total.',min:0,max:5000,step:250,unit:'ms'},
  {key:'eventMaxQueued',query:'eventMaxQueued',section:'Events • Triggers',kind:'range',label:'Maximum waiting alerts',hint:'Bound the waiting queue separately from the active alert. Oldest waiting alerts are dropped first within their priority group.',min:1,max:24,step:1},
  {key:'eventMinCheerBits',query:'eventMinCheerBits',section:'Events • Triggers',kind:'range',label:'Minimum cheer bits',hint:'Zero allows all cheers. A positive minimum requires a known provider-supplied amount.',min:0,max:10000,step:1,unit:' bits'},
  {key:'eventMinRaidViewers',query:'eventMinRaidViewers',section:'Events • Triggers',kind:'range',label:'Minimum raid viewers',hint:'Zero allows all raids. Positive minimums require a known viewer count.',min:0,max:1000,step:1},
  {key:'eventMinGiftCount',query:'eventMinGiftCount',section:'Events • Triggers',kind:'range',label:'Minimum gift subscriptions',hint:'Zero allows all gift-subscription alerts. Positive minimums require a known gift count; donations are unaffected.',min:0,max:100,step:1},
  {key:'eventSubs',query:'eventSubs',section:'Events • Triggers',kind:'toggle',label:'Subscriptions and gifts',hint:'New subscriptions and gift events when Chatbus receives them.'},
  {key:'eventFollows',query:'eventFollows',section:'Events • Triggers',kind:'toggle',label:'New follows',hint:'Requires Twitch authorization; anonymous chat alone cannot report follows.'},
  {key:'eventRaids',query:'eventRaids',section:'Events • Triggers',kind:'toggle',label:'Raids',hint:'Incoming raid signals from Chatbus.'},
  {key:'eventCheers',query:'eventCheers',section:'Events • Triggers',kind:'toggle',label:'Cheers and donations',hint:'Show cheers, Kicks gifts and donation events that Chatbus actually delivers.'},
  { key:'avatarsMax', query:'avatarsMax', section:'Avatars • Population', kind:'range', label:'Maximum viewers', hint:'Characters persist per viewer, with a bounded population.', min:1, max:80, step:1 },
  { key:'avatarSize', query:'avatarSize', section:'Avatars • Population', kind:'range', label:'Character size', hint:'Pixel creature scale in the browser source.', min:18, max:110, step:1, unit:'px' },
  { key:'avatarNames', query:'avatarNames', section:'Avatars • Population', kind:'toggle', label:'Viewer names', hint:'Draw the viewer name beneath each character.' },
  {key:'avatarEmoteSafety',query:'avatarEmoteSafety',section:'Avatars • Content',kind:'select',label:'Emote artwork filter',hint:'Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery.',choices:[{value:'off',label:'Off'},{value:'flagged',label:'Hide flagged artwork'},{value:'static-only',label:'Known static artwork only'}]},
  { key:'avatarIgnoredUsers', query:'avatarIgnore', section:'Avatars • Content', kind:'user-list', label:'Ignored usernames', hint:'Comma-separated usernames that should never create an avatar.' },
  {key:'avatarInactivityMinutes',query:'avatarInactivityMinutes',section:'Avatars • Behavior',kind:'range',label:'Inactivity timeout',hint:'Minutes since the last accepted message before resting and walking off-screen. Zero keeps creatures indefinitely (until capacity or moderation removes them).',min:0,max:60,step:1,unit:'min'},
  {key:'avatarSocialCelebrations',query:'avatarSocialCelebrations',section:'Avatars • Behavior',kind:'toggle',label:'Social event celebrations',hint:'Existing creatures hop, wave and sparkle for raids, subscriptions, cheers and Hype Train starts/completions. Direct event animations replace coordinated event hops; active viewer commands take priority.'},
  {key:'avatarCommands',query:'avatarCommands',section:'Avatars • Behavior',kind:'toggle',label:'Viewer avatar commands',hint:'Let viewers use !jump, !wave, !sleep, !dance, !greet @user and !species <name> (Mixed only). One accepted command per viewer every five seconds; no replay actions.'},
  {key:'avatarSpecies',query:'avatarSpecies',section:'Avatars • Behavior',kind:'select',label:'Creature species',hint:'Use a fixed procedural sprite or assign one of six species deterministically by viewer identity. Changing this does not reset movement.',choices:[{value:'mixed',label:'Mixed (by viewer)'},...AVATAR_SPECIES.map(value=>({value,label:value[0]!.toUpperCase()+value.slice(1)}))]},
  {key:'avatarRoleAccessories',query:'avatarRoleAccessories',section:'Avatars • Behavior',kind:'toggle',label:'Role accessories',hint:'Crown for channel owner, shield for moderator, gem for VIP, scarf for subscriber or member. Uses normalized viewer roles or native badge IDs, not cosmetic badges.'},
  {key:'avatarViewerColors',query:'avatarViewerColors',section:'Avatars • Behavior',kind:'toggle',label:'Viewer chat colors',hint:'Tint each creature with the viewer’s latest valid platform chat color. Missing colors use the original deterministic palette.'},
  {key:'avatarExpressive',query:'avatarExpressive',section:'Avatars • Behavior',kind:'toggle',label:'Expressive movement',hint:'Face the direction of travel, alternate footsteps, blink and close sleepy eyes. Names and thoughts stay readable.'},
  {key:'avatarLayeredDepth',query:'avatarLayeredDepth',section:'Avatars • Behavior',kind:'toggle',label:'Layered ground depth',hint:'Stagger creatures across a narrow ground band and draw active speakers and jumping creatures in front. Does not change world movement.'},
  {key:'avatarSpeechBubbles',query:'avatarSpeechBubbles',section:'Avatars • Behavior',kind:'toggle',label:'Mini speech bubbles',hint:'Show short word-wrapped chat snippets for up to four simulated seconds. Emotes retain their thought bubbles; command and media messages are excluded.'},
  {key:'avatarThoughtArtwork',query:'avatarThoughtArtwork',section:'Avatars • Behavior',kind:'toggle',label:'Emote thought artwork',hint:'Show the actual base emote in thought bubbles. Text remains the fallback while loading or when artwork fails.'},
  { key:'avatarActivity', query:'avatarActivity', section:'Avatars • Behavior', kind:'select', label:'Activity', hint:'Playful characters explore, greet, rest and hop more often. Calm mode slows them down.', choices:choices('calm','playful') },
  {key:'chatPacingRate',query:'chatPacingRate',section:'Chat • Capacity',kind:'range',label:'Readable message pace',hint:'0 is unlimited. Sample ordinary bursts at this rate (messages/sec), without buffering. Replies, channel mentions, highlighted/reward messages, paid cheers and moderator/broadcaster roles bypass pacing; other filters and capacity still apply.',min:0,max:30,step:1,unit:'/s'},
  { key:'max', query:'max', section:'Chat • Capacity', kind:'range', label:'Maximum chat messages', hint:'Oldest chat messages leave when the cap is reached.', min:1, max:300, step:1 },
  { key:'ttl', query:'ttl', section:'Chat • Capacity', kind:'range', label:'Chat message lifetime', hint:'Seconds before chat expires a message.', min:1, max:600, step:1, unit:'s' },
  { key:'chatEmojiService', query:'emoji', section:'Chat • Artwork', kind:'select', label:'Emoji artwork service', hint:'System uses native emoji (Apple artwork on Apple devices). Google Noto, Twemoji and OpenMoji use hosted images; distinct from channel emotes.', choices:[{value:'system',label:'System emoji (native)'},{value:'noto',label:'Google Noto Color Emoji'},{value:'twemoji',label:'Twemoji'},{value:'openmoji',label:'OpenMoji'}] },
  { key:'size', query:'size', section:'Chat • Artwork', kind:'range', label:'Chat emote height', hint:'Height of emotes inside chat messages.', min:12, max:180, step:1, unit:'px' },
  { key:'wallGifs', query:'wallGifs', section:'Wall • Artwork',kind:'toggle',label:'Twitch subscriber GIFs',hint:'Optional: let Twitch GIPHY subscriber GIFs float on the wall as bounded image items. Off by default. Does not promote pasted GIF links or media from other providers.' },
  { key:'wallEmojiService', query:'wallEmoji', section:'Wall • Artwork', kind:'select', label:'Unicode emoji on wall', hint:'Add Unicode emoji from chat text alongside emotes. System uses the host native font (Apple artwork only on Apple devices). Off preserves current behavior.', choices:[{value:'off',label:'Off'},{value:'system',label:'System emoji (native)'},{value:'noto',label:'Google Noto Color Emoji'},{value:'twemoji',label:'Twemoji'},{value:'openmoji',label:'OpenMoji'}] },
  { key:'wallStyle', query:'wallStyle', section:'Wall • Artwork', kind:'select', label:'Material', hint:'Unmodified, cut paper, ink wash, animated boiling ink, or silhouette-masked holo foil. Combines with color and edge treatments.', choices:listWallStylePacks().map(pack=>({value:pack.id,label:pack.name})) },
  { key:'wallColor', query:'wallColor', section:'Wall • Artwork', kind:'select', label:'Color treatment', hint:'Color treatment independent of the material and motion.', choices:WALL_COLOR_CHOICES },
  { key:'wallFinish', query:'wallFinish', section:'Wall • Artwork', kind:'select', label:'Edge finish', hint:'A separate soft halo or tactile rim. Mix with material and color.', choices:WALL_FINISH_CHOICES },
  {key:'wallMaxPerMessage',query:'wallMaxPerMessage',section:'Wall • Capacity',kind:'range',label:'Emotes per message',hint:'Zero is unlimited. Caps message-derived emotes, GIFs and Unicode artwork; optional chorus effects have their own budget.',min:0,max:20,step:1},
  {key:'wallMaxDuplicates',query:'wallMaxDuplicates',section:'Wall • Capacity',kind:'range',label:'Identical emotes per message',hint:'Zero is unlimited. Counts the same base emote even when its overlay layers differ.',min:0,max:20,step:1},
  { key:'wallMax', query:'wallMax', section:'Wall • Capacity', kind:'range', label:'Maximum wall emotes', hint:'Independent wall limit, unaffected by chat.', min:1, max:300, step:1 },
  { key:'wallTtl', query:'wallTtl', section:'Wall • Capacity', kind:'range', label:'Wall emote lifetime', hint:'Independent wall lifetime in seconds.', min:1, max:600, step:1, unit:'s' },
  { key:'wallSize', query:'wallSize', section:'Wall • Artwork', kind:'range', label:'Wall emote height', hint:'Independent rendered emote height.', min:12, max:180, step:1, unit:'px' },
  {key:'wallEmoteSafety',query:'wallEmoteSafety',section:'Wall • Content',kind:'select',label:'Emote artwork filter',hint:'Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery.',choices:[{value:'off',label:'Off'},{value:'flagged',label:'Hide flagged artwork'},{value:'static-only',label:'Known static artwork only'}]},
  { key:'wallIgnoredUsers', query:'wallIgnore', section:'Wall • Content', kind:'user-list', label:'Ignored usernames', hint:'Comma-separated usernames whose emotes should never enter the wall.' },

  { key:'showNames', query:'names', section:'Chat • Content', kind:'toggle', label:'Display usernames', hint:'Names can be hidden for minimal chat.' },
  { key:'showBadges', query:'badges', section:'Chat • Badges', kind:'toggle', label:'Display badges', hint:'Master switch for portraits, roles, gifts, and cosmetics. Platform icons have their own independent switch.' },
  { key:'showPlatformBadges', query:'platformBadges', section:'Chat • Badges', kind:'toggle', label:'Platform icons', hint:'Small Twitch, Kick, YouTube, or TikTok icon beside each message.' },
  {key:'badgeOrder',query:'badgeOrder',section:'Chat • Badges',kind:'select',label:'Badge order',hint:'Keep provider order or group portraits, roles, subscribers, gifts and cosmetics. Only presentation changes.',choices:[{value:'provider',label:'Provider order'},{value:'grouped',label:'Grouped by type'}]},
  {key:'ffzBotPair',query:'ffzBotPair',section:'Chat • Badges',kind:'toggle',label:'Pair FFZ bot with role',hint:'Group the original FFZ bot icon with a visible Twitch broadcaster, moderator or VIP badge without replacing either identity.'},
  {key:'platformStripe',query:'platformStripe',section:'Chat • Badges',kind:'toggle',label:'Platform color stripe',hint:'Show a slim color-and-pattern accent on the left edge: Twitch solid, Kick short marks, YouTube long dashes, TikTok twin lines. Independent of the platform icon.'},
  { key:'showSourceBadges', query:'sourceBadges', section:'Chat • Badges', kind:'toggle', label:'Streamer profile pictures', hint:'Channel-owner portrait identifying the source of each message.' },
  { key:'showViewerBadges', query:'viewerBadges', section:'Chat • Badges', kind:'toggle', label:'Chatter profile pictures', hint:'Individual Twitch viewer portraits when an image is available.' },
  { key:'showRoleBadges', query:'roleBadges', section:'Chat • Badges', kind:'toggle', label:'Role badges', hint:'Moderator, VIP, verified, broadcaster, and other non-subscription roles.' },
  { key:'showSubscriberBadges', query:'subscriberBadges', section:'Chat • Badges', kind:'toggle', label:'Subscriber badges', hint:'Channel subscriptions and founder milestones.' },
  { key:'showGifterBadges', query:'gifterBadges', section:'Chat • Badges', kind:'toggle', label:'Gift badges', hint:'Subscription gifter counts and milestones.' },
  { key:'showCosmeticBadges', query:'cosmeticBadges', section:'Chat • Badges', kind:'toggle', label:'Cosmetic badges', hint:'7TV, BTTV, FFZ, Chatterino, and Kick collectible/level cosmetics.' },
  {key:'showReplies',query:'replies',section:'Chat • Content',kind:'toggle',label:'Reply context',hint:'Show a compact quoted parent message when the provider supplies it. No additional fetch.'},
  {key:'showMessageTraits',query:'messageTraits',section:'Chat • Content',kind:'toggle',label:'Message traits',hint:'Mark first chats, highlighted messages and reward redemptions; italicize action messages. Only provider-supplied traits are shown.'},
  {key:'showCheerBits',query:'cheerBits',section:'Chat • Content',kind:'toggle',label:'Cheermote bit counts',hint:'Show the actual bit amount beside cheermote artwork.'},
  {key:'showChannel',query:'channelLabel',section:'Chat • Content',kind:'toggle',label:'Channel labels',hint:'Identify the originating chat room in multi-channel streams, using the provider-supplied channel name.'},
  {key:'timestampFormat',query:'timestampFormat',section:'Chat • Content',kind:'select',label:'Timestamp format',hint:'Local clock time or a live relative age. Enable Timestamps to display it.',choices:[{value:'locale',label:'System locale'},{value:'24h',label:'24-hour (HH:MM)'},{value:'12h',label:'12-hour (h:mm AM/PM)'},{value:'seconds',label:'24-hour with seconds'},{value:'relative',label:'Relative age'}]},
  {key:'jumboEmotes',query:'jumboEmotes',section:'Chat • Artwork',kind:'select',label:'Jumbo emote reactions',hint:'Enlarge messages containing only 1–3 ordinary channel emotes. Mixed text and paid cheers keep their original size.',choices:[{value:'off',label:'Off'},{value:'1.5x',label:'1.5×'},{value:'2x',label:'2×'}]},
  { key:'showTimestamp', query:'timestamps', section:'Chat • Content', kind:'toggle', label:'Timestamps', hint:'Show the original message time.' },
  { key:'linkDisplay', query:'links', section:'Chat • Content', kind:'select', label:'Link display',
    hint:'OBS viewers cannot click links. Compact shows the destination domain and short path without tracking query strings; Domain shows only the host; Hide shows a link marker; Full preserves every character. The actual URL stays in the DOM metadata.',
    choices:[{value:'compact',label:'Compact (domain + path)'},{value:'domain',label:'Domain only'},
      {value:'hidden',label:'Hide URL (link marker)'},{value:'full',label:'Full URL'}] },
  {key:'chatHideCommands',query:'hideCommands',section:'Chat • Content',kind:'toggle',label:'Hide bot commands',hint:'Hide leading !commands from chat display. Authorized overlay triggers still run.'},
  {key:'chatHideEmoteOnly',query:'hideEmoteOnly',section:'Chat • Content',kind:'toggle',label:'Hide emote-only messages',hint:'Hide messages containing only channel emotes and whitespace. Keep paid cheers, Unicode emoji, mentions and mixed text.'},
  {key:'chatEmoteSafety',query:'chatEmoteSafety',section:'Chat • Content',kind:'select',label:'Emote artwork filter',hint:'Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery.',choices:[{value:'off',label:'Off'},{value:'flagged',label:'Hide flagged artwork'},{value:'static-only',label:'Known static artwork only'}]},
  { key:'chatIgnoredUsers', query:'chatIgnore', section:'Chat • Content', kind:'user-list', label:'Ignored usernames', hint:'Comma-separated usernames whose messages should never appear.' },

  { key:'font', query:'font', section:'Chat • Typography', kind:'range', label:'Message text size', hint:'Message lettering in pixels; the existing font setting and OBS source link remain compatible.', min:9, max:64, step:1, unit:'px' },
  { key:'usernameSize', query:'usernameSize', section:'Chat • Typography', kind:'range', label:'Username size', hint:'Set independently in pixels. Zero keeps usernames matched to message text size, preserving old presets.', min:0, max:64, step:1, unit:'px' },
  {key:'identityContrast',query:'identityContrast',section:'Chat • Typography',kind:'toggle',label:'Readable identity colors',hint:'Adjust solid username and mention colors to 4.5:1 against known opaque fills; use a contrasting edge on transparent, textured or floating labels. Keeps name paints unchanged.'},
  { key:'textColorSource', query:'textColorSource', section:'Chat • Typography', kind:'select', label:'Message text color source', hint:'Theme keeps the style-pack color. User color follows the chatter; Name paint renders their safe 7TV paint colors/gradients with user-color fallback. Does not recolor usernames or emote images.', choices:[{value:'theme',label:'Theme'},{value:'user-color',label:'User color'},{value:'name-paint',label:'Name paint'}] },
  { key:'googleFont', query:'gfont', section:'Chat • Typography', kind:'font', label:'Google Font', hint:'Search the full Google Fonts catalog. Only the selected font is downloaded for the chat source.' },
  { key:'fontFamily', query:'family', section:'Chat • Typography', kind:'select', label:'Fallback typeface', hint:'Used when no Google Font is chosen or while it loads.', choices:choices('system','rounded','mono','serif') },
  {key:'fontWeight',query:'fontWeight',section:'Chat • Typography',kind:'range',label:'Font weight',hint:'Regular 400 through bold 700. Requests the selected Google Font weight when available; otherwise uses the browser fallback.',min:400,max:700,step:100},
  {key:'letterSpacing',query:'letterSpacing',section:'Chat • Typography',kind:'range',label:'Letter spacing',hint:'Extra space between letters in pixels. Zero preserves the original spacing.',min:0,max:4,step:.1,unit:'px'},
  { key:'lineHeight', query:'lineHeight', section:'Chat • Typography', kind:'range', label:'Line spacing', hint:'Vertical spacing within multiline messages.', min:1, max:2.5, step:0.05 },
  { key:'stroke', query:'stroke', section:'Chat • Typography', kind:'range', label:'Text outline', hint:'Increase readability over busy video.', min:0, max:4, step:0.5, unit:'px' },
  { key:'shadow', query:'shadow', section:'Chat • Typography', kind:'select', label:'Text shadow', hint:'Choose a subtle or strong text shadow.', choices:choices('none','soft','strong') },

  { key:'nameplateStyle', query:'nameplate', section:'Chat • Layout', kind:'select', label:'Username location', hint:'Inline keeps badges and username inside each bubble. Floating label places the same identity group across the bubble’s top border, like a field label; message text stays beneath it.', choices:[{value:'inline',label:'Inline'},{value:'floating',label:'Floating label'}] },
  { key:'newLineAfterUsername', query:'newLine', section:'Chat • Layout', kind:'toggle', label:'New line after username', hint:'On: badges and username above the message. Off: show badges, username and message together on the same flowing line. Only applies to Inline username location.' },
  { key:'chatLayout', query:'layout', section:'Chat • Layout', kind:'select', label:'Chat layout', hint:'Stack is classic vertical chat; Horizontal Strip lines up messages across the bottom; Latest Only is a single-message lower third.', choices:[{value:'stack',label:'Vertical Stack'},{value:'strip',label:'Horizontal Strip'},{value:'spotlight',label:'Latest Only'}] },
  { key:'repeatMode', query:'repeat', section:'Chat • Content', kind:'select', label:'Repeated messages', hint:'Compress repeated messages visually, without filtering the source. Counter stays in place; Refresh renews lifetime; Bump renews lifetime and moves the existing row to newest.', choices:[{value:'off',label:'Off'},{value:'count',label:'Counter'},{value:'refresh',label:'Refresh'},{value:'bump',label:'Bump to latest'}] },
  { key:'repeatMatch', query:'repeatMatch', section:'Chat • Content', kind:'select', label:'Repeat matching', hint:'Exact preserves capitalization. Normalized matches plain text case and spacing. Near additionally allows one edit in longer plain text. Emote and media identity remains exact.', choices:[{value:'exact',label:'Exact'},{value:'normalized',label:'Normalized'},{value:'near',label:'Near match'}] },
  { key:'repeatScope', query:'repeatScope', section:'Chat • Content', kind:'select', label:'Repeat participants', hint:'Same sender or everyone in the same source. Different sources are never merged.', choices:[{value:'sender',label:'Same sender'},{value:'channel',label:'Everyone in channel'}] },
  { key:'repeatWindow', query:'repeatWindow', section:'Chat • Content', kind:'range', label:'Repeat window', hint:'Seconds of inactivity before a new repeat group begins.', min:1,max:120,step:1,unit:'s' },
  { key:'repeatStackNames', query:'repeatNames', section:'Chat • Content', kind:'toggle', label:'Stack repeat usernames', hint:'For everyone-in-channel repeats, list additional distinct chatters beneath the shared message.' },
  { key:'repeatNameLimit', query:'repeatNameLimit', section:'Chat • Content', kind:'range', label:'Additional username limit', hint:'Maximum number of additional names under a repeated message. Remaining chatters appear as +N more.', min:1,max:50,step:1 },
  { key:'repeatShowCount', query:'repeatCount', section:'Chat • Content', kind:'toggle', label:'Show repeat badge', hint:'Show a large numeric message count on the repeated bubble. Additional chatters are shown separately.' },
  { key:'align', query:'align', section:'Chat • Layout', kind:'select', label:'Message alignment', hint:'Place the whole message bubble at the left, center, or right edge of the chat canvas. Independent of the text inside it.', choices:choices('left','center','right') },
  { key:'maxMessageWidth', query:'maxMessageWidth', section:'Chat • Layout', kind:'range', label:'Max message width', hint:'Cap the width of each message bubble in pixels. Zero uses the existing layout limit. Longer chat wraps instead of reducing text size; Horizontal Strip wraps when a cap is set.', min:0, max:1920, step:10, unit:'px' },
  { key:'uniformMessageWidth', query:'uniformMessageWidth', section:'Chat • Layout', kind:'toggle', label:'Uniform message width', hint:'Give every bubble the same width, using Max message width within the available canvas and layout limits. Set a positive maximum to activate; zero keeps natural sizing.' },
  { key:'textAlign', query:'textAlign', section:'Chat • Layout', kind:'select', label:'Text alignment', hint:'Align the username and its badges together with the message text inside each bubble. Independent of the message bubble position.', choices:choices('left','center','right') },
  { key:'vertical', query:'vertical', section:'Chat • Layout', kind:'select', label:'Vertical anchor', hint:'Top: latest message appears at the top, pushing older ones down. Bottom: latest appears at the bottom, pushing older ones up.', choices:choices('top','bottom') },
  { key:'spacing', query:'spacing', section:'Chat • Layout', kind:'range', label:'Between-message gap', hint:'Space between complete chat rows.', min:0, max:40, step:1, unit:'px' },
  { key:'padding', query:'padding', section:'Chat • Layout', kind:'range', label:'Canvas padding', hint:'Distance from screen edges.', min:0, max:90, step:1, unit:'px' },
  { key:'messageBackground', query:'messageBg', section:'Chat • Styling', kind:'select', label:'Message background source', hint:'Theme uses the selected style pack; User color follows each chatter; Name paint reuses their sanitized Chatbus/7TV paint with safe fallbacks.', choices:[{value:'theme',label:'Theme'},{value:'user-color',label:'User color'},{value:'name-paint',label:'Name paint'}] },
  { key:'messagePaintBlur', query:'messagePaintBlur', section:'Chat • Styling', kind:'range', label:'Name paint background blur', hint:'Soften the 7TV paint inside the message bubble only. Text, badges, emotes, outlines and the scene behind the bubble remain sharp. Zero preserves the existing paint.', min:0, max:48, step:.5, unit:'px' },
  { key:'backgroundAlpha', query:'background', section:'Chat • Styling', kind:'range', label:'Message background opacity', hint:'Applies to theme, user-color, and name-paint bubble backgrounds.', min:0, max:100, step:1, unit:'%' },
  { key:'messageOutline', query:'messageOutline', section:'Chat • Styling', kind:'range', label:'Message outline', hint:'Outline thickness (0 disables). A 7TV paint colors the rounded outline with its gradients and layers, independently of bubble background; otherwise uses the selected background color.', min:0, max:8, step:0.5, unit:'px' },
  { key:'radius', query:'radius', section:'Chat • Styling', kind:'range', label:'Bubble corners', hint:'Rounded versus square message backgrounds.', min:0, max:40, step:1, unit:'px' },
  { key:'edgeFadeStyle', query:'edgeFadeStyle', section:'Chat • Styling', kind:'select', label:'Exit edge fade style', hint:'Choose the spatial fade profile. Automatically follows the side older chat leaves from; separate from message exit animation.', choices:EDGE_FADE_STYLES.map(choice=>({...choice})) },
  { key:'edgeFadeUnit', query:'edgeFadeUnit', section:'Chat • Styling', kind:'select', label:'Exit edge fade units', hint:'Relative distance adapts to canvas size; pixel distance stays fixed up to the size of the canvas.', choices:[{value:'percent',label:'Percent of canvas'},{value:'pixels',label:'Pixels'}] },
  { key:'edgeFade', query:'edgeFade', section:'Chat • Styling', kind:'range', label:'Exit edge fade', hint:'Fade distance as a percentage of the canvas along the exit direction. Zero disables the mask.', min:0, max:40, step:1, unit:'%' },
  { key:'edgeFadePixels', query:'edgeFadePixels', section:'Chat • Styling', kind:'range', label:'Exit edge fade distance', hint:'Fixed fade distance in pixels. Zero disables the mask; a narrow canvas clamps the full distance.', min:0, max:1200, step:10, unit:'px' },
  { key:'edgeFadeOpacity', query:'edgeFadeOpacity', section:'Chat • Styling', kind:'range', label:'Exit edge opacity', hint:'How visible chat remains at the departing edge. Zero is transparent; 100 leaves all chat visible.', min:0, max:100, step:1, unit:'%' },
  { key:'edgeFadeHold', query:'edgeFadeHold', section:'Chat • Styling', kind:'range', label:'Exit edge fade hold', hint:'Keep the edge opacity constant across this fraction of the fade distance before recovering to full opacity.', min:0, max:90, step:1, unit:'%' },
  { key:'edgeFadeSteps', query:'edgeFadeSteps', section:'Chat • Styling', kind:'range', label:'Exit edge fade steps', hint:'Number of discrete opacity bands in Terraced mode.', min:2, max:12, step:1 },
  { key:'edgeFadePattern', query:'edgeFadePattern', section:'Chat • Styling', kind:'select', label:'Exit edge texture', hint:'Break up the departing edge with transparent pixels, scattered grain or a torn-paper contour. Combine with the fade profile, or set edge opacity to 100% for the texture alone. Requires a positive fade distance.', choices:EDGE_FADE_PATTERNS.map(choice=>({...choice})) },
  { key:'edgeFadePatternSize', query:'edgeFadePatternSize', section:'Chat • Styling', kind:'range', label:'Exit edge texture scale', hint:'Pattern spacing across the edge, in pixels. Pattern depth stretches with the fade distance.', min:2, max:24, step:1, unit:'px' },
  { key:'enter', query:'enter', section:'Chat • Animations', kind:'select', label:'Message entrance', hint:'Compositor-only transforms and opacity; never animates row size.', choices:choices('none','rise','slide','slide-right','drop','scale','pop','flip','drift','unfurl','soft-land','wave','twist','blur-focus','curtain-wipe','glitch-split','dissolve','split-flap','fold-collapse') },
  { key:'enterMs', query:'enterMs', section:'Chat • Animations', kind:'range', label:'Entrance duration', hint:'How long each new message animates.', min:120, max:1200, step:20, unit:'ms' },
  { key:'exit', query:'exit', section:'Chat • Animations', kind:'select', label:'Message exit', hint:'Natural lifetime expiry only; deleted chat is removed immediately.', choices:choices('none','fade','slide-left','slide-right','sink','shrink','flip','float-away','tuck','wave','twist','spring','blur-out','curtain-close','glitch-split','dissolve','split-flap','fold-collapse') },
  { key:'exitMs', query:'exitMs', section:'Chat • Animations', kind:'range', label:'Exit duration', hint:'Keeps its normal layout slot during the exit; releases it afterward.', min:100, max:1000, step:20, unit:'ms' },
  { key:'deleteEffect', query:'deleteEffect', section:'Chat • Animations', kind:'select', label:'Deleted message effect', hint:'Scribble or crumple the empty afterimage; original content is removed immediately.', choices:choices('mixed','scribble','crumple','none') },
  { key:'deleteMs', query:'deleteMs', section:'Chat • Animations', kind:'range', label:'Deletion duration', hint:'Short animation on the content-free afterimage only.', min:120, max:700, step:10, unit:'ms' },
  { key:'letterEnter', query:'letterEnter', section:'Chat • Animations', kind:'select', label:'Letter entrance', hint:'Optional staggered grapheme entrance within the message bubble. Both letter and message entrances can animate together.', choices:choices('none','fade','rise','pop','scramble','slide','drop','flip','twist','wave','spring','drift','soft-land','typewriter','split-flap','stagger-fade','blur-focus','curtain-wipe','glitch-split','dissolve','fold-collapse','gravity-drop') },
  { key:'letterEnterMs', query:'letterEnterMs', section:'Chat • Animations', kind:'range', label:'Letter entrance duration', hint:'Duration per animated letter, independent of the whole-message entrance. Letters still stagger after one another.', min:120,max:1200,step:20,unit:'ms' },
  { key:'letterExit', query:'letterExit', section:'Chat • Animations', kind:'select', label:'Letter exit', hint:'Optional staggered grapheme exit for natural expiry, not moderation deletion.', choices:choices('none','fade','sink','scatter','slide','flip','shrink','twist') },
  { key:'smoothReflow', query:'smoothReflow', section:'Chat • Animations', kind:'toggle', label:'Smooth message movement', hint:'Glide existing rows after insertions or removals. Batched once per frame, not layout animation.' },
  { key:'reflowMs', query:'reflowMs', section:'Chat • Animations', kind:'range', label:'Movement duration', hint:'Duration of existing-row movement when smooth movement is enabled.', min:100, max:1000, step:20, unit:'ms' },

  { key:'motion', query:'motion', section:'Wall • Movement', kind:'select', label:'Motion path', hint:'Movement path independent of entrance and exit. Collision makes emotes rebound from each other and the canvas edges; Burst is a one-shot motion.', choices:[...choices('still','float','bounce','burst','orbit','sway','flutter'),{value:'collide',label:'Collision'}] },
  { key:'wallSpeed', query:'speed', section:'Wall • Movement', kind:'range', label:'Motion speed', hint:'Multiplier for the selected path.', min:0.25, max:4, step:0.05, unit:'×' },
  { key:'wallDistance', query:'distance', section:'Wall • Movement', kind:'range', label:'Travel distance', hint:'Travel range for the looping paths; Collision uses speed instead.', min:0, max:160, step:1, unit:'px' },
  { key:'wallEnter', query:'wallEnter', section:'Wall • Movement', kind:'select', label:'Emote entrance', hint:'How artwork appears, independently of ongoing movement.', choices:choices('none','fade','pop','drop','slide','spin','unfurl','spring','echo-print','impact','assemble','comet','color-bloom','prism-reveal','pigment-wash','blur-focus','curtain-wipe','glitch-split','dissolve','split-flap','fold-collapse') },
  { key:'wallEnterMs', query:'wallEnterMs', section:'Wall • Movement', kind:'range', label:'Entrance duration', hint:'Time for each emote to appear.', min:100, max:1500, step:20, unit:'ms' },
  { key:'wallExit', query:'wallExit', section:'Wall • Movement', kind:'select', label:'Emote exit', hint:'How emotes disappear on natural expiry; moderation remains immediate.', choices:choices('none','fade','shrink','drift','sink','spin','lift','tumble','flip','spring','shatter','vortex','fold-away','color-drain','prism-dissolve','afterglow','blur-out','curtain-close','glitch-split','dissolve','split-flap','fold-collapse') },
  { key:'wallExitMs', query:'wallExitMs', section:'Wall • Movement', kind:'range', label:'Exit duration', hint:'Time before expired artwork is detached.', min:100, max:1500, step:20, unit:'ms' },
  { key:'wallField', query:'wallField', section:'Wall • Movement', kind:'select', label:'Interactive field', hint:'Constellation connects emotes; Recursive trails creates flying, spinning emotes with image feedback. Either replaces the individual looping motion.', choices:[...choices('none','constellation'),{value:'recursion',label:'Recursive trails'}] },
  { key:'wallChorus', query:'chorus', section:'Wall • Movement', kind:'toggle', label:'Emote chorus reactions', hint:'Opt-in: when 3 different chatters send the same emote within 8 seconds, add up to 6 extra copies. Cooldown and moderation apply.' },
  {key:'wallTrailHalfLife',query:'wallTrailHalfLife',section:'Wall • Recursive trails',kind:'range',label:'Trail half-life',hint:'Time for the previous image to fade to half its opacity.',min:.2,max:3,step:.1,unit:'s'},
  {key:'wallTrailTwist',query:'wallTrailTwist',section:'Wall • Recursive trails',kind:'range',label:'Feedback rotation',hint:'Rotate previous frames around the canvas center, in degrees per second.',min:-40,max:40,step:1,unit:'°/s'},
  {key:'wallTrailZoom',query:'wallTrailZoom',section:'Wall • Recursive trails',kind:'range',label:'Feedback zoom',hint:'Negative shrinks history inward; positive expands it outward, per second.',min:-30,max:30,step:1,unit:'%'},
  {key:'wallTrailOpacity',query:'wallTrailOpacity',section:'Wall • Recursive trails',kind:'range',label:'Trail opacity',hint:'Opacity of each new artwork impression, independent of the live head.',min:0,max:100,step:1,unit:'%'},
  {key:'wallTrailDensity',query:'wallTrailDensity',section:'Wall • Recursive trails',kind:'range',label:'Trail density',hint:'Maximum artwork impressions per second.',min:5,max:30,step:1,unit:'/s'},
  {key:'wallTrailResolution',query:'wallTrailResolution',section:'Wall • Recursive trails',kind:'range',label:'Feedback resolution',hint:'Percentage of canvas size, capped at 921600 pixels and 1280 per side.',min:25,max:100,step:5,unit:'%'},
  {key:'wallTrailSpin',query:'wallTrailSpin',section:'Wall • Recursive trails',kind:'range',label:'Emote spin',hint:'Turns per second; negative spins in the opposite direction.',min:-2,max:2,step:.1,unit:'rev/s'},
  {key:'wallSafeZone',query:'wallSafeZone',section:'Wall • Placement',kind:'toggle',label:'Reserve camera / HUD region',hint:'Keep a rectangular region transparent and relocate emotes outside it. Collision mode rebounds off the region.'},
  {key:'wallSafeX',query:'wallSafeX',section:'Wall • Placement',kind:'range',label:'Reserved region left',hint:'Left edge as a percentage of the source width.',min:0,max:100,step:1,unit:'%'},
  {key:'wallSafeY',query:'wallSafeY',section:'Wall • Placement',kind:'range',label:'Reserved region top',hint:'Top edge as a percentage of the source height.',min:0,max:100,step:1,unit:'%'},
  {key:'wallSafeWidth',query:'wallSafeWidth',section:'Wall • Placement',kind:'range',label:'Reserved region width',hint:'Width as a percentage of source; clipped at the right edge.',min:1,max:100,step:1,unit:'%'},
  {key:'wallSafeHeight',query:'wallSafeHeight',section:'Wall • Placement',kind:'range',label:'Reserved region height',hint:'Height as a percentage of source; clipped at the bottom edge.',min:1,max:100,step:1,unit:'%'},
  { key:'spawn', query:'spawn', section:'Wall • Placement', kind:'select', label:'Spawn region', hint:'Distribute emotes across the screen or near an edge.', choices:choices('full','top','bottom','edges') },
] as const;

function isObject(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}
function parseBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 1 || value === 'true' || value === '1') return true;
  if (value === false || value === 0 || value === 'false' || value === '0') return false;
  return undefined;
}
export function normalizeOptions(input: unknown): OverlayOptions {
  if (isObject(input) && 'version' in input && input.version !== OPTIONS_VERSION) {
    throw new Error('Unsupported overlay preset version');
  }
  const data = isObject(input) && isObject(input.settings) ? input.settings : isObject(input) ? input : {};
  const result: Record<string, string | boolean | number> = { ...DEFAULT_OPTIONS };
  for (const def of OPTION_DEFINITIONS) {
    const value = data[def.key];
    if (value === undefined || value === null) continue;
    if(def.kind==='speech-voice'){
      result[def.key]=normalizeSpeechVoice(value);
    } else if (def.kind === 'font') {
      result[def.key]=normalizeGoogleFontFamily(value);
    } else if (def.kind === 'user-list') {
      result[def.key]=normalizeIgnoredUsers(value);
    } else if (def.kind === 'overrides') {
      result[def.key] = serializeEventOverrides(parseEventOverrides(value));
    } else if(def.kind==='event-templates'){
      result[def.key]=serializeEventTemplates(value);
    } else if(def.kind==='trigger-rules'){
      result[def.key]=serializeTriggerRules(value,def.key==='chatTriggerRules'?'chat':'wall');
    } else if (def.kind === 'toggle') {
      const parsed = parseBoolean(value);
      if (parsed !== undefined) result[def.key] = parsed;
    } else if (def.kind === 'range') {
      const parsed = typeof value === 'number' ? value :
        typeof value === 'string' && value.trim() ? Number(value) : Number.NaN;
      if (!Number.isFinite(parsed)) continue;
      const limited = Math.min(def.max!, Math.max(def.min!, parsed));
      const step = def.step ?? 1;
      const snapped = Math.round(limited / step) * step;
      result[def.key] = def.key==='eventGapMs'&&snapped>0?Math.max(300,snapped):Number(snapped.toFixed(5));
    } else if (typeof value === 'string' && def.choices?.some(choice => choice.value === value)) {
      result[def.key] = value;
    }
  }
  // Restore the retired Horizontal Strip single-row preference in old saved
  // presets. An explicit new toggle always wins over the legacy field.
  if(!Object.hasOwn(data,'newLineAfterUsername') && data.stripRows==='single')
    result.newLineAfterUsername=false;
  // Previous versions used the message entrance duration for the letter
  // entrance as well. Carry that value forward when importing an old OBS
  // link/preset, so selecting a separate duration does not silently speed
  // up (or slow down) a previously configured letter entrance.
  if(!Object.hasOwn(data,'letterEnterMs'))result.letterEnterMs=result.enterMs!;
  return result as unknown as OverlayOptions;
}
export function readOptions(search: string, view?: OverlayEditorView): OverlayOptions {
  const params = new URLSearchParams(search);
  const found: Record<string, string> = {};
  for (const def of OPTION_DEFINITIONS) {
    if (view && !def.section.startsWith(viewSection(view))) continue;
    const value = params.get(def.query);
    if (value !== null) found[def.key] = value;
  }
  // Historical Horizontal Strip links had ?rows=single|double before the
  // per-chat line-break setting was retired. Preserve their intended flow.
  if((!view || view==='chat') && !params.has('newLine')){
    if(params.get('rows')==='single')found.newLineAfterUsername='false';
    if(params.get('rows')==='double')found.newLineAfterUsername='true';
  }
  // Support older Wall URLs, whose capacity values used to be shared with Chat.
  if (view === 'wall') {
    for (const [oldKey,newKey] of [['max','wallMax'],['ttl','wallTtl'],['size','wallSize']] as const) {
      if (!params.has(newKey) && params.has(oldKey)) found[newKey] = params.get(oldKey)!;
    }
  }
  return normalizeOptions(found);
}
export function writeOptions(settings: OverlayOptions, view?: OverlayEditorView): string {
  const clean = normalizeOptions(settings);
  const params = new URLSearchParams();
  for (const def of OPTION_DEFINITIONS) {
    if (view && !def.section.startsWith(viewSection(view))) continue;
    const value = clean[def.key];
    // Old chat links treated enterMs as the letter timing whenever a
    // letter-specific value was absent. Encode an explicit default letter
    // duration when it differs from a customized message entrance so that
    // saving a new independent choice round-trips without legacy inference.
    const disambiguateLetterTiming=def.key==='letterEnterMs'
      && clean.letterEnterMs!==clean.enterMs
      && clean.enterMs!==DEFAULT_OPTIONS.enterMs;
    if (value !== DEFAULT_OPTIONS[def.key] || disambiguateLetterTiming)
      params.set(def.query, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  }
  return params.toString();
}
export type OverlayEditorView = 'wall' | 'chat' | 'avatars' | 'events';
const paletteKeys={chat:'chatPalette',wall:'wallPalette',avatars:'avatarPalette',events:'eventPalette'} as const;
export function overlayPaletteKey(view:OverlayEditorView){return paletteKeys[view];}
/** Keep inheritance in editor settings; resolve only at the source boundary.
 * A snapshot must work in a separate OBS browser storage context. */
export function resolveOverlayPalette(settings:OverlayOptions,view:OverlayEditorView,studioPalette:string):OverlayOptions{
  const key=paletteKeys[view];
  return settings[key]==='theme'?{...settings,[key]:findColorway(studioPalette)?studioPalette:'original'}:settings;
}
/** Earlier builds stored Original automatically on every normalized record.
 * Legacy records cannot distinguish that default from an explicit choice. */
export function migratePaletteInheritance(input:unknown):OverlayOptions{
  const value=normalizeOptions(input);
  for(const key of Object.values(paletteKeys))if(value[key]==='original')value[key]='theme';
  return value;
}
const viewSection=(view:OverlayEditorView) => view==='chat'?'Chat •':view==='wall'?'Wall •':view==='avatars'?'Avatars •':'Events •';
/** Reusable panel scope: every option belongs to exactly one overlay.
 * All settings are visible by default; search only narrows within the selected editor.
 * The legacy boolean argument is intentionally ignored so older callers remain compatible. */
export function optionsForEditor(view: OverlayEditorView, _legacyAdvanced: boolean, query = ''): OptionDefinition[] {
  const term = query.trim().toLocaleLowerCase();
  return OPTION_DEFINITIONS.filter(def => {
    const own = def.section.startsWith(viewSection(view));
    const matching = !term ||
      (def.section + ' ' + def.label + ' ' + def.hint).toLocaleLowerCase().includes(term);
    return own && matching;
  });
}

/** Editor visibility only; hidden controls remain in saved presets and OBS
 * links so switching between Inline and Floating never discards a choice. */
export function isOptionApplicable(
  key:keyof OverlayOptions,
  settings:Pick<OverlayOptions,
    'nameplateStyle'|'messageBackground'|'enter'|'letterEnter'|'smoothReflow'> &
    Partial<Pick<OverlayOptions,'chatLayout'|'edgeFadeUnit'|'edgeFadeStyle'|'edgeFadePattern'|'eventMotion'|'wallField'|'wallSafeZone'>>,
):boolean {
  if(key.startsWith('wallSafe')&&key!=='wallSafeZone')return settings.wallSafeZone===true;
  if(key.startsWith('wallTrail'))return settings.wallField==='recursion';
  if(key.startsWith('edgeFade')){
    if(settings.chatLayout==='spotlight')return false;
    if(key==='edgeFade')return settings.edgeFadeUnit!=='pixels';
    if(key==='edgeFadePixels')return settings.edgeFadeUnit==='pixels';
    if(key==='edgeFadePatternSize')return !!settings.edgeFadePattern&&settings.edgeFadePattern!=='none';
    if(key==='edgeFadeSteps')return settings.edgeFadeStyle==='steps';
    if(key==='edgeFadeHold')return settings.edgeFadeStyle!=='cut';
  }
  if(key==='newLineAfterUsername')return settings.nameplateStyle!=='floating';
  if(key==='messagePaintBlur')return settings.messageBackground==='name-paint';
  if(key==='enterMs')return settings.enter!=='none';
  if(key==='letterEnterMs')return settings.letterEnter!=='none';
  if(key==='eventMotionMs')return settings.eventMotion!=='none';
  if(key==='reflowMs')return settings.smoothReflow;
  return true;
}

/** Shipped styles are full typed settings; custom files use {version,settings}. */
export const PRESETS: Readonly<Record<'classic'|'minimal'|'expressive', OverlayOptions>> = {
  classic: normalizeOptions(DEFAULT_OPTIONS),
  minimal: normalizeOptions({ ...DEFAULT_OPTIONS, font: 23, backgroundAlpha: 0, shadow:'strong',
    radius:0, spacing:3, showBadges:false, enter:'none', exit:'none', wallSpeed:0.7, motion:'float' }),
  expressive: normalizeOptions({ ...DEFAULT_OPTIONS, fontFamily:'rounded', font:24, backgroundAlpha:85,
    stroke:0.5, radius:20, enter:'pop', exit:'shrink', size:65, wallSize:65,
    motion:'bounce', wallSpeed:1.4, wallDistance:55,
    showTimestamp:true }),
};
