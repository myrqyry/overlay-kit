import {SHARED_VISUAL_ENTRANCES,SHARED_VISUAL_EXITS} from './shared-visual-motion';
import {BROADCAST_FRAME_CHOICES,type BroadcastFrame} from './broadcast-frames';
import {isPhysicalWallField,type WallField} from './wall-force-fields';
import {wallEnvironmentApplicable,type WallEnvironment} from './wall-environment';
import type {WallMotionModifiers} from './wall-motion-modifiers';
import {DEFAULT_WALL_MOTION_MODIFIERS} from './wall-motion-modifiers';
import {normalizeSpeechVoice} from './event-speech';
import {BUILTIN_MASCOT_PACKS} from './avatar-mascots';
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
import { EVENT_ACCENTS, EVENT_FAMILIES, EVENT_ENTRANCES, EVENT_EXITS, EVENT_STYLES, EVENT_WIDGET_STYLES, parseEventOverrides, serializeEventOverrides, type EventAccent, type EventEntrance, type EventExit, type EventFamily, type EventStyle } from './event-overrides';

export type OptionSection = 'Chat • Capacity' | 'Chat • Artwork' | 'Chat • Content' | 'Chat • Badges' | 'Chat • Typography' |
  'Chat • Layout' | 'Chat • Styling' | 'Chat • Animations' | 'Chat • Triggers' | 'Wall • Capacity' | 'Wall • Artwork' | 'Wall • Content' | 'Wall • Movement' | 'Wall • Recursive trails' | 'Wall • Placement' | 'Wall • Triggers' | 'Avatars • Population' | 'Avatars • Content' | 'Avatars • Behavior' | 'Events • Presentation' | 'Events • Triggers';

export interface OverlayOptions extends Required<WallMotionModifiers>,WallEnvironment {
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
  eventFrame:BroadcastFrame;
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
  eventLocalPins:boolean;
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
  avatarMascot:string;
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
  wallAnimationQuality: "original" | "atlas" | "half" | "static" | "auto-half";
  wallIgnoredUsers:string;
  motion: 'still' | 'float' | 'bounce' | 'burst' | 'orbit' | 'sway' | 'flutter' | 'collide' | 'figure-eight' | 'pendulum' | 'zigzag' | 'gravity' | 'fling-stick' | 'fling-away' | 'custom';
  wallEnter: WallEntrance;
  wallExit: WallExit;
  wallEnterMs: number;
  wallExitMs: number;
  wallField:WallField;
  wallFieldStrength:number;
  wallFieldRadius:number;
  wallTrailHalfLife:number; wallTrailTwist:number; wallTrailZoom:number; wallTrailOpacity:number;
  wallTrailDensity:number; wallTrailResolution:number; wallTrailSpin:number;
  wallChorus: boolean;
  wallAudienceGlow: boolean;
  wallStyle: BuiltinWallStyle;
  wallColor: WallColor;
  wallFinish: WallFinish;
  font: number;
  usernameSize: number;
  chatTextFit: 'off'|'shrink'|'grow'|'both';
  chatFitMin:number;
  chatFitMax:number;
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
  chatLayout: 'stack' | 'strip' | 'spotlight' | 'danmaku';
  danmakuSpeed: number;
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
  chatFrame:BroadcastFrame;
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
  letterEnter: 'none' | 'fade' | 'rise' | 'pop' | 'scramble' | 'slide' | 'drop' | 'flip' | 'twist' | 'wave' | 'spring' | 'drift' | 'soft-land' | 'typewriter' | 'split-flap' | 'stagger-fade' | 'blur-focus' | 'curtain-wipe' | 'glitch-split' | 'dissolve' | 'fold-collapse' | 'gravity-drop' | 'domino' | 'elastic';
  letterEnterMs:number;
  letterExit: 'none' | 'fade' | 'sink' | 'scatter' | 'slide' | 'flip' | 'shrink' | 'twist' | 'domino' | 'elastic';
  smoothReflow: boolean;
  reflowMs: number;
  wallSpeed: number;
  wallDistance: number;
  spawn: 'full' | 'top' | 'bottom' | 'edges';
  wallSafeZone:boolean;wallSafeX:number;wallSafeY:number;wallSafeWidth:number;wallSafeHeight:number;
}
export const OPTIONS_VERSION = 1 as const;
type OptionKind = 'range' | 'toggle' | 'select' | 'font' | 'user-list' | 'overrides' | 'trigger-rules' | 'event-templates' | 'speech-voice';
type ApplicabilitySettings = Pick<OverlayOptions,
    'nameplateStyle'|'messageBackground'|'enter'|'letterEnter'|'smoothReflow'> &
    Partial<Pick<OverlayOptions,'chatTextFit'|'chatLayout'|'edgeFadeUnit'|'edgeFadeStyle'|'edgeFadePattern'|'eventMotion'|'wallField'|'wallSafeZone'|'motion'|'wallImpact'|'wallRaidShockwave'|'wallMotionMaterial'|'wallDepthBlur'>>;
export type OptionPreviewMode = 'live-range' | 'commit-visual' | 'commit-structural';
export interface OptionDefinition<K extends keyof OverlayOptions = keyof OverlayOptions> {
  key: K;
  defaultValue: OverlayOptions[K];
  when?: (settings: ApplicabilitySettings) => boolean;
  /** Commit-only unless explicitly safe for transient range previews. */
  previewMode?: OptionPreviewMode;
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
const definitions = [
  {key:'chatCrispKey', defaultValue:false,query:'chatCrispKey',section:'Chat • Styling',kind:'toggle',label:'Chroma-key crisp edges',hint:'Use flat opaque or transparent chat fills, hard outlines, and no soft motion, shadows or edge feathers. Temporarily overrides material and paint styling; original settings are retained.'},
  {key:'eventCrispKey', defaultValue:false,query:'eventCrispKey',section:'Events • Presentation',kind:'toggle',label:'Chroma-key crisp edges',hint:'Use opaque flat alert and widget cards with hard outlines and no entrance/exit fades, even for per-alert appearance overrides. Timing and sounds are preserved.'},
  {key:'chatTimestampLocale', defaultValue:'system', previewMode:'commit-visual',query:'chatTimestampLocale',section:'Chat • Content',kind:'select',label:'Timestamp language',hint:'Choose a language for system-format clock time and relative ages. Explicit 12/24-hour numeric formats remain unchanged.',choices:[{value:'system',label:'System / legacy relative labels'},...LOCALE_CHOICES]},
  {key:'eventLocale', defaultValue:'en',query:'eventLocale',section:'Events • Presentation',kind:'select',label:'Alert language',hint:'Localized default alert wording and integer template fields. Provider names, money amounts, quotes and custom template text remain unchanged.',choices:LOCALE_CHOICES},
  {key:'chatAccessibleLiveRegions', defaultValue:false,query:'chatAccessibleLiveRegions',section:'Chat • Content',kind:'toggle',label:'Accessible live announcements',hint:'Optional polite screen-reader updates on companion browser pages. Samples accepted new chat at most once every two seconds; does not announce replay or Studio previews.'},
  {key:'eventAccessibleLiveRegions', defaultValue:false,query:'eventAccessibleLiveRegions',section:'Events • Presentation',kind:'toggle',label:'Accessible live announcements',hint:'Optional polite screen-reader updates for displayed alerts and engagement phase changes on companion browser pages. Does not announce every progress update or Studio previews.'},
  {key:'chatBroadcastSafe', defaultValue:'off',query:'chatBroadcastSafe',section:'Chat • Layout',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'chatBottomClearance', defaultValue:0,query:'chatBottomClearance',section:'Chat • Layout',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'wallBroadcastSafe', defaultValue:'off',query:'wallBroadcastSafe',section:'Wall • Placement',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'wallBottomClearance', defaultValue:0,query:'wallBottomClearance',section:'Wall • Placement',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'avatarBroadcastSafe', defaultValue:'off',query:'avatarBroadcastSafe',section:'Avatars • Behavior',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'avatarBottomClearance', defaultValue:0,query:'avatarBottomClearance',section:'Avatars • Behavior',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'eventBroadcastSafe', defaultValue:'off',query:'eventBroadcastSafe',section:'Events • Presentation',kind:'select',label:'Broadcast safe area',hint:'Inset the actual browser source content. Action-safe reserves 5% per edge; title-safe reserves 10%. Relative to this source, not the complete OBS scene.',choices:[{value:'off',label:'Off'},{value:'action',label:'Action-safe (5%)'},{value:'title',label:'Title-safe (10%)'}]},
  {key:'eventBottomClearance', defaultValue:0,query:'eventBottomClearance',section:'Events • Presentation',kind:'range',label:'Extra bottom clearance',hint:'Additional percentage of the source height reserved for captions or player controls. Adjust to your actual scene; does not detect player chrome.',min:0,max:30,step:1,unit:'%'},
  {key:'eventDuration', defaultValue:6,query:'eventDuration',section:'Events • Presentation',kind:'range',label:'Alert duration',hint:'Seconds before the next notification starts.',min:1,max:30,step:1,unit:'s'},
  {key:'eventFont', defaultValue:36, previewMode:'live-range',query:'eventFont',section:'Events • Presentation',kind:'range',label:'Alert text size',hint:'Main notification text size in pixels.',min:16,max:80,step:1,unit:'px'},
  {key:'eventPosition', defaultValue:'center',query:'eventPosition',section:'Events • Presentation',kind:'select',label:'Placement',hint:'Where notifications appear in the source.',choices:choices('top','center','bottom')},
  {key:'eventPalette', defaultValue:'theme',query:'eventPalette',section:'Events • Presentation',kind:'select',label:'Colorway palette',hint:'Use actual Colorway theme roles on Soft alerts and widgets. Material-specific styles retain their own colors.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'wallPalette', defaultValue:'theme',query:'wallPalette',section:'Wall • Artwork',kind:'select',label:'Colorway palette',hint:'Colorway accents for wall halo, triggers and cue particles. Emote artwork retains its actual source colors.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'avatarPalette', defaultValue:'theme',query:'avatarPalette',section:'Avatars • Population',kind:'select',label:'Colorway palette',hint:'Theme thought bubbles and viewer nameplates without replacing each viewer’s creature colors.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'chatPalette', defaultValue:'theme', previewMode:'commit-visual',query:'chatPalette',section:'Chat • Styling',kind:'select',label:'Colorway palette',hint:'Apply Colorway colors to chat bubbles; viewer paints retain their own appearance.',choices:[{value:"theme",label:"Use control room theme"},...COLORWAY_CHOICES]},
  {key:'eventFrame',defaultValue:'original',query:'eventFrame',section:'Events • Presentation',kind:'select',label:'Theme frame',hint:'Decorate soft alert and widget surfaces. Other event materials and crisp-key retain precedence. On-demand libraries download directly in this browser and cache a verified copy.',choices:BROADCAST_FRAME_CHOICES},
  {key:'eventStyle', defaultValue:'soft',query:'eventStyle',section:'Events • Presentation',kind:'select',label:'Appearance',hint:'Background and typography treatment. Editorial Print selects a ticket, newspaper or postal letter for subscriptions, raids and gifts.',choices:choices(...EVENT_STYLES)},
  {key:'eventAccent', defaultValue:'theme',query:'eventAccent',section:'Events • Presentation',kind:'select',label:'Accent',hint:'Heading, rim and glow color, independent of the appearance and event type.',choices:choices(...EVENT_ACCENTS)},
  {key:'eventFamily', defaultValue:'system',query:'eventFamily',section:'Events • Presentation',kind:'select',label:'Typeface',hint:'Font family for both the heading and message, independent of text size.',choices:choices(...EVENT_FAMILIES)},
  {key:'eventMotion', defaultValue:'rise',query:'eventMotion',section:'Events • Presentation',kind:'select',label:'Entrance',hint:'Optional one-shot arrival; no continuous animation loops.',choices:choices(...EVENT_ENTRANCES)},
  {key:'eventMotionMs', defaultValue:340, when:s => s.eventMotion!=='none',query:'eventMotionMs',section:'Events • Presentation',kind:'range',label:'Entrance duration',hint:'How long each alert takes to arrive. None skips the entrance.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventExit', defaultValue:'fade',query:'eventExit',section:'Events • Presentation',kind:'select',label:'Exit',hint:'Animate out after each alert expires, even with nothing queued.',choices:choices(...EVENT_EXITS)},
  {key:'eventExitMs', defaultValue:300,query:'eventExitMs',section:'Events • Presentation',kind:'range',label:'Exit duration',hint:'Time to animate away before the next alert.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventTemplates', defaultValue:'',query:'eventTemplates',section:'Events • Presentation',kind:'event-templates',label:'Alert text templates',hint:'One rule per line: raid title = Welcome, {viewer}! or raid message = {viewer} brought {count} viewers. Fields: viewer, channel, platform, count, bits, amount, currency, tier, reward, cost, target, direction, duration, months, streak, kicks, gift, notifications (merged alerts). Missing values fall back to the original wording.'},
  {key:'eventSessionMilestones', defaultValue:false,query:'sessionMilestones',section:'Events • Presentation',kind:'toggle',label:'Session milestone counters',hint:'Observed live subscription notices, reported gifts, Bits, raids and reported raid viewers since enabled. Session-local; excludes replay and ambiguous batches.'},
  {key:'eventWidgetCompact', defaultValue:false,query:'widgetCompact',section:'Events • Presentation',kind:'toggle',label:'Compact persistent banners',hint:'Render goals, charity, stream status and pins as single-line banners. Long text can be visually shortened; polls and predictions retain their full layout.'},
  {key:'eventWidgetDimAfter', defaultValue:0,query:'widgetDimAfter',section:'Events • Presentation',kind:'range',label:'Dim persistent banners after',hint:'Zero disables dimming. Quiet goals, charity, stream status and pins fade to 65% opacity after 5–120 seconds; substantive updates restore full visibility. Crisp-key mode suppresses dimming.',min:0,max:120,step:5,unit:'s'},
  {key:'eventWidgetCountdown', defaultValue:false,query:'widgetCountdown',section:'Events • Presentation',kind:'toggle',label:'Widget countdowns',hint:'Show remaining time for polls, open predictions and Hype Trains when expiry is known, and display lease time for pinned messages.'},
  {key:'eventWidgetStyle', defaultValue:'soft',query:'widgetStyle',section:'Events • Presentation',kind:'select',label:'Persistent widget appearance',hint:'Apply the same local Chat and Wall material packs to Hype Train, poll, prediction and goal cards, independently of alerts.',choices:choices(...EVENT_WIDGET_STYLES)},
  {key:'eventWidgetMotion', defaultValue:'none',query:'widgetMotion',section:'Events • Presentation',kind:'select',label:'Persistent widget entrance',hint:'One-shot animation for newly displayed widgets.',choices:choices(...EVENT_ENTRANCES)},
  {key:'eventWidgetMotionMs', defaultValue:340,query:'widgetMotionMs',section:'Events • Presentation',kind:'range',label:'Widget entrance duration',hint:'Time for the selected entrance.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventWidgetExit', defaultValue:'none',query:'widgetExit',section:'Events • Presentation',kind:'select',label:'Persistent widget completion exit',hint:'One-shot exit at the end of the five-second completion hold.',choices:choices(...EVENT_EXITS)},
  {key:'eventWidgetExitMs', defaultValue:300,query:'widgetExitMs',section:'Events • Presentation',kind:'range',label:'Widget exit duration',hint:'Time for the selected completion exit.',min:100,max:1500,step:20,unit:'ms'},
  {key:'eventStreamStatus', defaultValue:false,query:'streamStatus',section:'Events • Presentation',kind:'toggle',label:'Stream status widget',hint:'Show the last reported live/offline state for connected Kick and Twitch sources.'},
  {key:'eventPinnedMessage', defaultValue:false,query:'pinnedMessage',section:'Events • Presentation',kind:'toggle',label:'Pinned message widget',hint:'Show native Kick pins and authorized Twitch pin observations in the persistent widget lane. Twitch requires broadcaster sign-in with pin-read permission.'},
  {key:'eventLocalPins', defaultValue:false,query:'localPins',section:'Events • Presentation',kind:'toggle',label:'Local moderator pin commands',hint:'With the pinned message widget enabled, accept live staff !pin text / !unpin commands. Local five-minute pins never replace native pins.'},
  {key:'eventPoll', defaultValue:false,query:'poll',section:'Events • Presentation',kind:'toggle',label:'Poll widget',hint:'Display Twitch, Kick and official YouTube poll choices and reported vote totals.'},
  {key:'eventPrediction', defaultValue:false,query:'prediction',section:'Events • Presentation',kind:'toggle',label:'Prediction widget',hint:'Display Channel Points stakes, participants, lock and result.'},
  {key:'eventCharity', defaultValue:false,query:'charity',section:'Events • Presentation',kind:'toggle',label:'Charity campaign widget',hint:'Show campaign progress in the original currency; stays visible until the campaign stops.'},
  {key:'eventShoutouts', defaultValue:false,query:'eventShoutouts',section:'Events • Triggers',kind:'toggle',label:'Shoutouts',hint:'Show incoming and outgoing Twitch shoutouts. Requires broadcaster authorization.'},
  {key:'eventAdBreaks', defaultValue:false,query:'eventAdBreaks',section:'Events • Triggers',kind:'toggle',label:'Ad break starts',hint:'Show the reported start and duration, not a guarantee of what every viewer sees. Requires broadcaster authorization.'},
  {key:'eventCharityDonations', defaultValue:true,query:'charityDonations',section:'Events • Triggers',kind:'toggle',label:'Charity donations',hint:'Show Twitch charity donations independently of ordinary donations.'},
  {key:'eventAutomaticRewards', defaultValue:true,query:'automaticRewards',section:'Events • Triggers',kind:'toggle',label:'Automatic rewards',hint:'Show automatic Channel Points rewards when channel reward alerts are enabled.'},
  {key:'eventPowerUps', defaultValue:true,query:'powerUps',section:'Events • Triggers',kind:'toggle',label:'Power-ups',hint:'Show built-in paid and custom Twitch Power-ups when channel reward alerts are enabled.'},
  {key:'eventGoal', defaultValue:false,query:'goal',section:'Events • Presentation',kind:'toggle',label:'Creator goal widget',hint:'Display progress and actual goal completion.'},
  {key:'eventEngagementPosition', defaultValue:'bottom',query:'engagementPosition',section:'Events • Presentation',kind:'select',label:'Engagement widget placement',hint:'Independent placement for polls, predictions, goals and charity campaigns.',choices:choices('top','bottom')},
  {key:'eventHypeTrain', defaultValue:false,query:'hypeTrain',section:'Events • Presentation',kind:'toggle',label:'Hype Train widget',hint:'Persistent progress by Twitch channel; updates in place and disappears at expiry or after completion. Requires broadcaster events.'},
  {key:'eventHypePosition', defaultValue:'top',query:'hypePosition',section:'Events • Presentation',kind:'select',label:'Hype Train placement',hint:'Independent of alert placement.',choices:choices('top','bottom')},
  {key:'eventRewards', defaultValue:true,query:'eventRewards',section:'Events • Triggers',kind:'toggle',label:'Channel point rewards',hint:'Show provider-delivered channel reward redemptions.'},
  {key:'eventShowProgress', defaultValue:false,query:'eventProgress',section:'Events • Presentation',kind:'toggle',label:'Alert duration indicator',hint:'Show a thin countdown line for the remaining display time. Pauses with the queue and disappears during exit. Off by default.'},
  {key:'eventInlineArtwork', defaultValue:false,query:'eventInlineArtwork',section:'Events • Presentation',kind:'toggle',label:'Inline quote and pin artwork',hint:'Render explicitly supplied emotes in quotes and pins; hide known flagged artwork. Text-only messages remain text or use the selected Unicode artwork service.'},
  {key:'eventEmojiService', defaultValue:'system',query:'eventEmoji',section:'Events • Presentation',kind:'select',label:'Event emoji artwork service',hint:'Used only when inline artwork is enabled. Hosted Unicode artwork falls back to native glyphs.',choices:[{value:'system',label:'System emoji (native)'},{value:'noto',label:'Google Noto Color Emoji'},{value:'twemoji',label:'Twemoji'},{value:'openmoji',label:'OpenMoji'}]},
  {key:'eventShowQuote', defaultValue:false,query:'eventQuote',section:'Events • Presentation',kind:'toggle',label:'Viewer message quote',hint:'Display a short excerpt of the actual event message when supplied by Chatbus. Off by default.'},
  {key:'eventSound', defaultValue:'off',query:'eventSound',section:'Events • Presentation',kind:'select',label:'Alert chime',hint:'Locally synthesized notification sound. Auto selects a cue by event type. Off is silent. Preview audio only plays when you click Audition.',choices:choices(...EVENT_SOUNDS)},
  {key:'eventVolume', defaultValue:35,query:'eventVolume',section:'Events • Presentation',kind:'range',label:'Alert audio volume',hint:'Volume shared across every alert type, including overrides. Zero mutes chimes and speech.',min:0,max:100,step:1,unit:'%'},
  {key:'eventSpeechEnabled', defaultValue:false,query:'eventSpeech',section:'Events • Presentation',kind:'toggle',label:'Local speech readout',hint:'Speak the canonical summary of qualifying cheers, donations and channel rewards instead of their chime. Local voices only; no viewer quote or custom template text. Preview stays silent.'},
  {key:'eventSpeechVoice', defaultValue:'',query:'eventSpeechVoice',section:'Events • Presentation',kind:'speech-voice',label:'Local speech voice',hint:'Choose a device-local voice. Automatic uses a local voice matching the alert language. Missing voices fall back to the configured chime, never remote speech.'},
  {key:'eventSpeechRate', defaultValue:1,query:'eventSpeechRate',section:'Events • Presentation',kind:'range',label:'Speech rate',hint:'Rate for future alert speech.',min:.75,max:1.5,step:.05,unit:'×'},
  {key:'eventSpeechMinBits', defaultValue:500,query:'eventSpeechMinBits',section:'Events • Triggers',kind:'range',label:'Minimum Bits for speech',hint:'Only cheers with an explicit amount at or above this threshold are spoken.',min:1,max:10000,step:1,unit:' bits'},

  {key:'eventOverrides', defaultValue:'',query:'overrides',section:'Events • Presentation',kind:'overrides',label:'Type and tier overrides',hint:'Layer appearance, motion and chime settings over the base Events settings for one event type, or for one provider tier such as Twitch 3, Prime, or a YouTube member level. Optional minimum bits, raid viewers, gifts or Kicks and per-alert dwell. Highest qualifying threshold wins within its tier scope; later rules win ties.'},
  {key:'wallCueGroup', defaultValue:0,query:'wallCueGroup',section:'Wall • Triggers',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Publish authorized Wall rules and enabled emote chorus to matching live sources. Use one publishing Wall per group.',min:0,max:99,step:1},
  {key:'chatCueGroup', defaultValue:0,query:'chatCueGroup',section:'Chat • Triggers',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Receive synchronized spotlight cues instead of local live trigger rules.',min:0,max:99,step:1},
  {key:'avatarCueGroup', defaultValue:0,query:'avatarCueGroup',section:'Avatars • Behavior',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Celebrate with existing avatars when a matching Wall sends a cue.',min:0,max:99,step:1},
  {key:'eventCueGroup', defaultValue:0,query:'eventCueGroup',section:'Events • Triggers',kind:'range',label:'Choreography group',hint:'0 is off. Match group, profile name and live room across sources. Show synchronized pulse cues; command and chorus cues can use the configured alert chime when idle.',min:0,max:99,step:1},
  {key:'chatTriggerRules', defaultValue:'',query:'chatTriggers',section:'Chat • Triggers',kind:'trigger-rules',label:'Commands and channel events',hint:'One rule per line: !hype -> confetti @mods 6s or raid -> spotlight 8s. Stream transitions: stream-online -> pulse 5s. Reward-specific syntax: reward-redemption:REWARD-ID -> pulse 5s. Click Load examples for ready-made recipes. Optional clauses: cheer >= 500 -> confetti cd:20s sound:arcade 8s; commands accept @vip, @subs, @mods, @broadcaster or @any. Use chorus:5 for five distinct viewers sharing an emote. Use art:emotes with confetti/rain for actual message emote particles. Sound is opt-in; preview is silent. Temporary style:paper, style:phosphor or palette:Synthwave84 restore the latest base.'},
  {key:'wallTriggerRules', defaultValue:'',query:'wallTriggers',section:'Wall • Triggers',kind:'trigger-rules',label:'Commands and channel events',hint:'One rule per line: !hype -> confetti @mods 6s or subscription -> holo-foil 8s. Stream transitions: stream-online -> pulse 5s. Reward-specific syntax: reward-redemption:REWARD-ID -> pulse 5s. Click Load examples for ready-made recipes. Optional clauses: cheer >= 500 -> confetti cd:20s sound:arcade 8s; commands accept @vip, @subs, @mods, @broadcaster or @any. Use chorus:5 for five distinct viewers sharing an emote. Wall spectacles include fireworks, pyramids, spiral, wave, heart, code-lines, coaster, stampede, cube, gg, domino, march, pyramid-collapse, pinball, dance, orbit and text. Use !text HI for a 1–4 character A–Z/0–9 emote formation. Load Wall Command Actions (silent) to enable all twenty-two moderator commands. Use art:emotes with particle effects for actual message emote particles. Sound is opt-in; preview is silent. Temporary palette:Synthwave84 restores the latest base.'},
  {key:'eventPriority', defaultValue:false,query:'eventPriority',section:'Events • Triggers',kind:'toggle',label:'Prioritize milestone alerts',hint:'Raids, subscriptions, gifts and donations jump ahead of queued ordinary alerts, never interrupting the current card. Under pressure, ordinary alerts are discarded before milestones.'},
  {key:'eventDedupeFollows', defaultValue:false,query:'eventDedupeFollows',section:'Events • Triggers',kind:'toggle',label:'Suppress repeat follows',hint:'Remember up to 1,024 recently admitted identified followers per source session. Repeated follows from the same account and room do not create another alert.'},
  {key:'eventGapMs', defaultValue:0,query:'eventGapMs',section:'Events • Triggers',kind:'range',label:'Inter-alert quiet gap',hint:'Zero is off; positive values use at least 300ms. Starts after the outgoing card is gone. Explicit replay can bypass the gap.',min:0,max:1000,step:100,unit:'ms'},
  {key:'eventCoalesceMs', defaultValue:0,query:'eventCoalesceMs',section:'Events • Triggers',kind:'range',label:'Waiting alert merge window',hint:'0 is off. Merge consecutive waiting follow, cheer and gift notifications within this fixed window (ms). Active alerts are never interrupted. Gift summaries report the largest known batch, not a potentially duplicated total.',min:0,max:5000,step:250,unit:'ms'},
  {key:'eventMaxQueued', defaultValue:8,query:'eventMaxQueued',section:'Events • Triggers',kind:'range',label:'Maximum waiting alerts',hint:'Bound the waiting queue separately from the active alert. Oldest waiting alerts are dropped first within their priority group.',min:1,max:24,step:1},
  {key:'eventMinCheerBits', defaultValue:0,query:'eventMinCheerBits',section:'Events • Triggers',kind:'range',label:'Minimum cheer bits',hint:'Zero allows all cheers. A positive minimum requires a known provider-supplied amount.',min:0,max:10000,step:1,unit:' bits'},
  {key:'eventMinRaidViewers', defaultValue:0,query:'eventMinRaidViewers',section:'Events • Triggers',kind:'range',label:'Minimum raid viewers',hint:'Zero allows all raids. Positive minimums require a known viewer count.',min:0,max:1000,step:1},
  {key:'eventMinGiftCount', defaultValue:0,query:'eventMinGiftCount',section:'Events • Triggers',kind:'range',label:'Minimum gift subscriptions',hint:'Zero allows all gift-subscription alerts. Positive minimums require a known gift count; donations are unaffected.',min:0,max:100,step:1},
  {key:'eventSubs', defaultValue:true,query:'eventSubs',section:'Events • Triggers',kind:'toggle',label:'Subscriptions and gifts',hint:'New subscriptions and gift events when Chatbus receives them.'},
  {key:'eventFollows', defaultValue:true,query:'eventFollows',section:'Events • Triggers',kind:'toggle',label:'New follows',hint:'Requires Twitch authorization; anonymous chat alone cannot report follows.'},
  {key:'eventRaids', defaultValue:true,query:'eventRaids',section:'Events • Triggers',kind:'toggle',label:'Raids',hint:'Incoming raid signals from Chatbus.'},
  {key:'eventCheers', defaultValue:true,query:'eventCheers',section:'Events • Triggers',kind:'toggle',label:'Cheers and donations',hint:'Show cheers, Kicks gifts and donation events that Chatbus actually delivers.'},
  { key:'avatarsMax', defaultValue:24, query:'avatarsMax', section:'Avatars • Population', kind:'range', label:'Maximum viewers', hint:'Characters persist per viewer, with a bounded population.', min:1, max:80, step:1 },
  { key:'avatarSize', defaultValue:54, previewMode:'live-range', query:'avatarSize', section:'Avatars • Population', kind:'range', label:'Character size', hint:'Pixel creature scale in the browser source.', min:18, max:110, step:1, unit:'px' },
  { key:'avatarNames', defaultValue:true, query:'avatarNames', section:'Avatars • Population', kind:'toggle', label:'Viewer names', hint:'Draw the viewer name beneath each character.' },
  {key:'avatarEmoteSafety', defaultValue:'off',query:'avatarEmoteSafety',section:'Avatars • Content',kind:'select',label:'Emote artwork filter',hint:'Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery.',choices:[{value:'off',label:'Off'},{value:'flagged',label:'Hide flagged artwork'},{value:'static-only',label:'Known static artwork only'}]},
  { key:'avatarIgnoredUsers', defaultValue:'', query:'avatarIgnore', section:'Avatars • Content', kind:'user-list', label:'Ignored usernames', hint:'Comma-separated usernames that should never create an avatar.' },
  {key:'avatarInactivityMinutes', defaultValue:0,query:'avatarInactivityMinutes',section:'Avatars • Behavior',kind:'range',label:'Inactivity timeout',hint:'Minutes since the last accepted message before resting and walking off-screen. Zero keeps creatures indefinitely (until capacity or moderation removes them).',min:0,max:60,step:1,unit:'min'},
  {key:'avatarSocialCelebrations', defaultValue:false,query:'avatarSocialCelebrations',section:'Avatars • Behavior',kind:'toggle',label:'Social event celebrations',hint:'Existing creatures hop, wave and sparkle for raids, subscriptions, cheers and Hype Train starts/completions. Direct event animations replace coordinated event hops; active viewer commands take priority.'},
  {key:'avatarCommands', defaultValue:false,query:'avatarCommands',section:'Avatars • Behavior',kind:'toggle',label:'Viewer avatar commands',hint:'Let viewers use !jump, !wave, !sleep, !dance, !greet @user and !species <name> (Mixed only). One accepted command per viewer every five seconds; no replay actions.'},
  {key:'avatarSpecies', defaultValue:'bunny',query:'avatarSpecies',section:'Avatars • Behavior',kind:'select',label:'Creature species',hint:'Use a fixed procedural sprite or assign one of six species deterministically by viewer identity. Changing this does not reset movement.',choices:[{value:'mixed',label:'Mixed (by viewer)'},...AVATAR_SPECIES.map(value=>({value,label:value[0]!.toUpperCase()+value.slice(1)}))]},
  {key:'avatarMascot',defaultValue:'builtin',query:'avatarMascot',section:'Avatars • Behavior',kind:'select',label:'Mascot body',hint:'Choose a shipped pixel mascot or keep the original procedural species. No external code is loaded.',choices:BUILTIN_MASCOT_PACKS.map(pack=>({value:pack.id,label:pack.name}))},
  {key:'avatarRoleAccessories', defaultValue:false,query:'avatarRoleAccessories',section:'Avatars • Behavior',kind:'toggle',label:'Role accessories',hint:'Crown for channel owner, shield for moderator, gem for VIP, scarf for subscriber or member. Uses normalized viewer roles or native badge IDs, not cosmetic badges.'},
  {key:'avatarViewerColors', defaultValue:false,query:'avatarViewerColors',section:'Avatars • Behavior',kind:'toggle',label:'Viewer chat colors',hint:'Tint each creature with the viewer’s latest valid platform chat color. Missing colors use the original deterministic palette.'},
  {key:'avatarExpressive', defaultValue:false,query:'avatarExpressive',section:'Avatars • Behavior',kind:'toggle',label:'Expressive movement',hint:'Face the direction of travel, alternate footsteps, blink and close sleepy eyes. Names and thoughts stay readable.'},
  {key:'avatarLayeredDepth', defaultValue:false,query:'avatarLayeredDepth',section:'Avatars • Behavior',kind:'toggle',label:'Layered ground depth',hint:'Stagger creatures across a narrow ground band and draw active speakers and jumping creatures in front. Does not change world movement.'},
  {key:'avatarSpeechBubbles', defaultValue:false,query:'avatarSpeechBubbles',section:'Avatars • Behavior',kind:'toggle',label:'Mini speech bubbles',hint:'Show short word-wrapped chat snippets for up to four simulated seconds. Emotes retain their thought bubbles; command and media messages are excluded.'},
  {key:'avatarThoughtArtwork', defaultValue:false,query:'avatarThoughtArtwork',section:'Avatars • Behavior',kind:'toggle',label:'Emote thought artwork',hint:'Show the actual base emote in thought bubbles. Text remains the fallback while loading or when artwork fails.'},
  { key:'avatarActivity', defaultValue:'playful', query:'avatarActivity', section:'Avatars • Behavior', kind:'select', label:'Activity', hint:'Playful characters explore, greet, rest and hop more often. Calm mode slows them down.', choices:choices('calm','playful') },
  {key:'chatPacingRate', defaultValue:0,query:'chatPacingRate',section:'Chat • Capacity',kind:'range',label:'Readable message pace',hint:'0 is unlimited. Sample ordinary bursts at this rate (messages/sec), without buffering. Replies, channel mentions, highlighted/reward messages, paid cheers and moderator/broadcaster roles bypass pacing; other filters and capacity still apply.',min:0,max:30,step:1,unit:'/s'},
  { key:'max', defaultValue:40, query:'max', section:'Chat • Capacity', kind:'range', label:'Maximum chat messages', hint:'Oldest chat messages leave when the cap is reached.', min:1, max:300, step:1 },
  { key:'ttl', defaultValue:15, query:'ttl', section:'Chat • Capacity', kind:'range', label:'Chat message lifetime', hint:'Seconds before chat expires a message.', min:1, max:600, step:1, unit:'s' },
  {key:'chatFrame',defaultValue:'original',query:'chatFrame',section:'Chat • Artwork',kind:'select',label:'Theme frame',hint:'CSS decoration for theme-colored chat cards. On-demand libraries download directly in this browser and cache a verified copy. Preserves transparent and custom-colored cards and crisp-key.',choices:BROADCAST_FRAME_CHOICES},
  { key:'chatEmojiService', defaultValue:'system', query:'emoji', section:'Chat • Artwork', kind:'select', label:'Emoji artwork service', hint:'System uses native emoji (Apple artwork on Apple devices). Google Noto, Twemoji and OpenMoji use hosted images; distinct from channel emotes.', choices:[{value:'system',label:'System emoji (native)'},{value:'noto',label:'Google Noto Color Emoji'},{value:'twemoji',label:'Twemoji'},{value:'openmoji',label:'OpenMoji'}] },
  { key:'size', defaultValue:48, previewMode:'live-range', query:'size', section:'Chat • Artwork', kind:'range', label:'Chat emote height', hint:'Height of emotes inside chat messages.', min:12, max:180, step:1, unit:'px' },
  {key:'wallAnimationQuality',defaultValue:'original',query:'wallAnimationQuality',section:'Wall • Artwork',kind:'select',label:'Animation playback',hint:'Browser half frames prepares supported incoming animated emotes on demand. Prepared modes require the local host cache. Unsupported artwork retains original playback.',choices:[{value:'original',label:'Original animation'},{value:'atlas',label:'Prepared atlas'},{value:'half',label:'Half-frame atlas'},{value:'auto-half',label:'Browser half frames'},{value:'static',label:'Prepared first frame'}]},
  { key:'wallGifs', defaultValue:false, query:'wallGifs', section:'Wall • Artwork',kind:'toggle',label:'Twitch subscriber GIFs',hint:'Optional: let Twitch GIPHY subscriber GIFs float on the wall as bounded image items. Off by default. Does not promote pasted GIF links or media from other providers.' },
  { key:'wallEmojiService', defaultValue:'off', query:'wallEmoji', section:'Wall • Artwork', kind:'select', label:'Unicode emoji on wall', hint:'Add Unicode emoji from chat text alongside emotes. System uses the host native font (Apple artwork only on Apple devices). Off preserves current behavior.', choices:[{value:'off',label:'Off'},{value:'system',label:'System emoji (native)'},{value:'noto',label:'Google Noto Color Emoji'},{value:'twemoji',label:'Twemoji'},{value:'openmoji',label:'OpenMoji'}] },
  { key:'wallStyle', defaultValue:'original', query:'wallStyle', section:'Wall • Artwork', kind:'select', label:'Material', hint:'Unmodified, cut paper, ink wash, animated boiling ink, or silhouette-masked holo foil. Combines with color and edge treatments.', choices:listWallStylePacks().map(pack=>({value:pack.id,label:pack.name})) },
  { key:'wallColor', defaultValue:'original', query:'wallColor', section:'Wall • Artwork', kind:'select', label:'Color treatment', hint:'Color treatment independent of the material and motion.', choices:WALL_COLOR_CHOICES },
  { key:'wallFinish', defaultValue:'none', query:'wallFinish', section:'Wall • Artwork', kind:'select', label:'Edge finish', hint:'A separate soft halo or tactile rim. Mix with material and color.', choices:WALL_FINISH_CHOICES },
  {key:'wallAudienceGlow', defaultValue:false,query:'audienceGlow',section:'Wall • Artwork',kind:'toggle',label:'Audience glow',hint:'Use the armed Timeline Crowd Conductor signal from the paired Chatterino channel to add a soft glow to emote artwork. Idle or unavailable input is neutral.'},
  {key:'wallMaxPerMessage', defaultValue:0,query:'wallMaxPerMessage',section:'Wall • Capacity',kind:'range',label:'Emotes per message',hint:'Zero is unlimited. Caps message-derived emotes, GIFs and Unicode artwork; optional chorus effects have their own budget.',min:0,max:20,step:1},
  {key:'wallMaxDuplicates', defaultValue:0,query:'wallMaxDuplicates',section:'Wall • Capacity',kind:'range',label:'Identical emotes per message',hint:'Zero is unlimited. Counts the same base emote even when its overlay layers differ.',min:0,max:20,step:1},
  { key:'wallMax', defaultValue:40, query:'wallMax', section:'Wall • Capacity', kind:'range', label:'Maximum wall emotes', hint:'Independent wall limit, unaffected by chat.', min:1, max:300, step:1 },
  { key:'wallTtl', defaultValue:15, query:'wallTtl', section:'Wall • Capacity', kind:'range', label:'Wall emote lifetime', hint:'Independent wall lifetime in seconds.', min:1, max:600, step:1, unit:'s' },
  { key:'wallSize', defaultValue:48, previewMode:'live-range', query:'wallSize', section:'Wall • Artwork', kind:'range', label:'Wall emote height', hint:'Independent rendered emote height.', min:12, max:180, step:1, unit:'px' },
  {key:'wallEmoteSafety', defaultValue:'off',query:'wallEmoteSafety',section:'Wall • Content',kind:'select',label:'Emote artwork filter',hint:'Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery.',choices:[{value:'off',label:'Off'},{value:'flagged',label:'Hide flagged artwork'},{value:'static-only',label:'Known static artwork only'}]},
  { key:'wallIgnoredUsers', defaultValue:'', query:'wallIgnore', section:'Wall • Content', kind:'user-list', label:'Ignored usernames', hint:'Comma-separated usernames whose emotes should never enter the wall.' },

  { key:'showNames', defaultValue:true, query:'names', section:'Chat • Content', kind:'toggle', label:'Display usernames', hint:'Names can be hidden for minimal chat.' },
  { key:'showBadges', defaultValue:true, query:'badges', section:'Chat • Badges', kind:'toggle', label:'Display badges', hint:'Master switch for portraits, roles, gifts, and cosmetics. Platform icons have their own independent switch.' },
  { key:'showPlatformBadges', defaultValue:true, query:'platformBadges', section:'Chat • Badges', kind:'toggle', label:'Platform icons', hint:'Small Twitch, Kick, YouTube, or TikTok icon beside each message.' },
  {key:'badgeOrder', defaultValue:'provider', previewMode:'commit-visual',query:'badgeOrder',section:'Chat • Badges',kind:'select',label:'Badge order',hint:'Keep provider order or group portraits, roles, subscribers, gifts and cosmetics. Only presentation changes.',choices:[{value:'provider',label:'Provider order'},{value:'grouped',label:'Grouped by type'}]},
  {key:'ffzBotPair', defaultValue:false, previewMode:'commit-visual',query:'ffzBotPair',section:'Chat • Badges',kind:'toggle',label:'Pair FFZ bot with role',hint:'Group the original FFZ bot icon with a visible Twitch broadcaster, moderator or VIP badge without replacing either identity.'},
  {key:'platformStripe', defaultValue:false, previewMode:'commit-visual',query:'platformStripe',section:'Chat • Badges',kind:'toggle',label:'Platform color stripe',hint:'Show a slim color-and-pattern accent on the left edge: Twitch solid, Kick short marks, YouTube long dashes, TikTok twin lines. Independent of the platform icon.'},
  { key:'showSourceBadges', defaultValue:true, query:'sourceBadges', section:'Chat • Badges', kind:'toggle', label:'Streamer profile pictures', hint:'Channel-owner portrait identifying the source of each message.' },
  { key:'showViewerBadges', defaultValue:true, query:'viewerBadges', section:'Chat • Badges', kind:'toggle', label:'Chatter profile pictures', hint:'Individual Twitch viewer portraits when an image is available.' },
  { key:'showRoleBadges', defaultValue:true, query:'roleBadges', section:'Chat • Badges', kind:'toggle', label:'Role badges', hint:'Moderator, VIP, verified, broadcaster, and other non-subscription roles.' },
  { key:'showSubscriberBadges', defaultValue:true, query:'subscriberBadges', section:'Chat • Badges', kind:'toggle', label:'Subscriber badges', hint:'Channel subscriptions and founder milestones.' },
  { key:'showGifterBadges', defaultValue:true, query:'gifterBadges', section:'Chat • Badges', kind:'toggle', label:'Gift badges', hint:'Subscription gifter counts and milestones.' },
  { key:'showCosmeticBadges', defaultValue:true, query:'cosmeticBadges', section:'Chat • Badges', kind:'toggle', label:'Cosmetic badges', hint:'7TV, BTTV, FFZ, Chatterino, and Kick collectible/level cosmetics.' },
  {key:'showReplies', defaultValue:false, previewMode:'commit-visual',query:'replies',section:'Chat • Content',kind:'toggle',label:'Reply context',hint:'Show a compact quoted parent message when the provider supplies it. No additional fetch.'},
  {key:'showMessageTraits', defaultValue:false, previewMode:'commit-visual',query:'messageTraits',section:'Chat • Content',kind:'toggle',label:'Message traits',hint:'Mark first chats, highlighted messages and reward redemptions; italicize action messages. Only provider-supplied traits are shown.'},
  {key:'showCheerBits', defaultValue:false, previewMode:'commit-visual',query:'cheerBits',section:'Chat • Content',kind:'toggle',label:'Cheermote bit counts',hint:'Show the actual bit amount beside cheermote artwork.'},
  {key:'showChannel', defaultValue:false, previewMode:'commit-visual',query:'channelLabel',section:'Chat • Content',kind:'toggle',label:'Channel labels',hint:'Identify the originating chat room in multi-channel streams, using the provider-supplied channel name.'},
  {key:'timestampFormat', defaultValue:'locale', previewMode:'commit-visual',query:'timestampFormat',section:'Chat • Content',kind:'select',label:'Timestamp format',hint:'Local clock time or a live relative age. Enable Timestamps to display it.',choices:[{value:'locale',label:'System locale'},{value:'24h',label:'24-hour (HH:MM)'},{value:'12h',label:'12-hour (h:mm AM/PM)'},{value:'seconds',label:'24-hour with seconds'},{value:'relative',label:'Relative age'}]},
  {key:'jumboEmotes', defaultValue:'off', previewMode:'commit-visual',query:'jumboEmotes',section:'Chat • Artwork',kind:'select',label:'Jumbo emote reactions',hint:'Enlarge messages containing only 1–3 ordinary channel emotes. Mixed text and paid cheers keep their original size.',choices:[{value:'off',label:'Off'},{value:'1.5x',label:'1.5×'},{value:'2x',label:'2×'}]},
  { key:'showTimestamp', defaultValue:false, previewMode:'commit-visual', query:'timestamps', section:'Chat • Content', kind:'toggle', label:'Timestamps', hint:'Show the original message time.' },
  { key:'linkDisplay', defaultValue:'compact', query:'links', section:'Chat • Content', kind:'select', label:'Link display',
    hint:'OBS viewers cannot click links. Compact shows the destination domain and short path without tracking query strings; Domain shows only the host; Hide shows a link marker; Full preserves every character. The actual URL stays in the DOM metadata.',
    choices:[{value:'compact',label:'Compact (domain + path)'},{value:'domain',label:'Domain only'},
      {value:'hidden',label:'Hide URL (link marker)'},{value:'full',label:'Full URL'}] },
  {key:'chatHideCommands', defaultValue:false,query:'hideCommands',section:'Chat • Content',kind:'toggle',label:'Hide bot commands',hint:'Hide leading !commands from chat display. Authorized overlay triggers still run.'},
  {key:'chatHideEmoteOnly', defaultValue:false,query:'hideEmoteOnly',section:'Chat • Content',kind:'toggle',label:'Hide emote-only messages',hint:'Hide messages containing only channel emotes and whitespace. Keep paid cheers, Unicode emoji, mentions and mixed text.'},
  {key:'chatEmoteSafety', defaultValue:'off',query:'chatEmoteSafety',section:'Chat • Content',kind:'select',label:'Emote artwork filter',hint:'Hide provider-tagged sexual, edgy or flashing emotes; Known static also hides animated or unknown-animation emotes, animated modifiers and inline media. Changing mode clears this view. Not a guarantee of safe imagery.',choices:[{value:'off',label:'Off'},{value:'flagged',label:'Hide flagged artwork'},{value:'static-only',label:'Known static artwork only'}]},
  { key:'chatIgnoredUsers', defaultValue:'', query:'chatIgnore', section:'Chat • Content', kind:'user-list', label:'Ignored usernames', hint:'Comma-separated usernames whose messages should never appear.' },

  { key:'font', defaultValue:20, previewMode:'live-range', query:'font', section:'Chat • Typography', kind:'range', label:'Message text size', hint:'Message lettering in pixels; the existing font setting and OBS source link remain compatible.', min:9, max:64, step:1, unit:'px' },
  {key:'chatTextFit',defaultValue:'off',previewMode:'commit-visual',when:s=>s.chatLayout!=='danmaku',query:'chatTextFit',section:'Chat • Typography',kind:'select',label:'Adaptive text fit',hint:'Adjust each message slightly to avoid unnecessary wrapping; longer messages retain normal wrapping. Explicit line breaks and artwork sizes are preserved.',choices:[{value:'off',label:'Off'},{value:'shrink',label:'Shrink to fit'},{value:'grow',label:'Grow to fill'},{value:'both',label:'Shrink and grow'}]},
  {key:'chatFitMin',defaultValue:90,previewMode:'live-range',when:s=>s.chatLayout!=='danmaku'&&(s.chatTextFit==='shrink'||s.chatTextFit==='both'),query:'chatFitMin',section:'Chat • Typography',kind:'range',label:'Minimum text scale',hint:'If the message cannot fit at this size, retain normal wrapping at the original font size.',min:75,max:100,step:1,unit:'%'},
  {key:'chatFitMax',defaultValue:110,previewMode:'live-range',when:s=>s.chatLayout!=='danmaku'&&(s.chatTextFit==='grow'||s.chatTextFit==='both'),query:'chatFitMax',section:'Chat • Typography',kind:'range',label:'Maximum text scale',hint:'Limit the size increase of short messages.',min:100,max:125,step:1,unit:'%'},
  { key:'usernameSize', defaultValue:0, previewMode:'live-range', query:'usernameSize', section:'Chat • Typography', kind:'range', label:'Username size', hint:'Set independently in pixels. Zero keeps usernames matched to message text size, preserving old presets.', min:0, max:64, step:1, unit:'px' },
  {key:'identityContrast', defaultValue:false, previewMode:'commit-visual',query:'identityContrast',section:'Chat • Typography',kind:'toggle',label:'Readable identity colors',hint:'Adjust solid username and mention colors to 4.5:1 against known opaque fills; use a contrasting edge on transparent, textured or floating labels. Keeps name paints unchanged.'},
  { key:'textColorSource', defaultValue:'theme', previewMode:'commit-visual', query:'textColorSource', section:'Chat • Typography', kind:'select', label:'Message text color source', hint:'Theme keeps the style-pack color. User color follows the chatter; Name paint renders their safe 7TV paint colors/gradients with user-color fallback. Does not recolor usernames or emote images.', choices:[{value:'theme',label:'Theme'},{value:'user-color',label:'User color'},{value:'name-paint',label:'Name paint'}] },
  { key:'googleFont', defaultValue:'', previewMode:'commit-visual', query:'gfont', section:'Chat • Typography', kind:'font', label:'Google Font', hint:'Search the full Google Fonts catalog. Only the selected font is downloaded for the chat source.' },
  { key:'fontFamily', defaultValue:'system', previewMode:'commit-visual', query:'family', section:'Chat • Typography', kind:'select', label:'Fallback typeface', hint:'Used when no Google Font is chosen or while it loads.', choices:choices('system','rounded','mono','serif') },
  {key:'fontWeight', defaultValue:400, previewMode:'commit-visual',query:'fontWeight',section:'Chat • Typography',kind:'range',label:'Font weight',hint:'Regular 400 through bold 700. Requests the selected Google Font weight when available; otherwise uses the browser fallback.',min:400,max:700,step:100},
  {key:'letterSpacing', defaultValue:0, previewMode:'commit-visual',query:'letterSpacing',section:'Chat • Typography',kind:'range',label:'Letter spacing',hint:'Extra space between letters in pixels. Zero preserves the original spacing.',min:0,max:4,step:.1,unit:'px'},
  { key:'lineHeight', defaultValue:1.45, previewMode:'live-range', query:'lineHeight', section:'Chat • Typography', kind:'range', label:'Line spacing', hint:'Vertical spacing within multiline messages.', min:1, max:2.5, step:0.05 },
  { key:'stroke', defaultValue:0, previewMode:'live-range', query:'stroke', section:'Chat • Typography', kind:'range', label:'Text outline', hint:'Increase readability over busy video.', min:0, max:4, step:0.5, unit:'px' },
  { key:'shadow', defaultValue:'soft', previewMode:'commit-visual', query:'shadow', section:'Chat • Typography', kind:'select', label:'Text shadow', hint:'Choose a subtle or strong text shadow.', choices:choices('none','soft','strong') },

  { key:'nameplateStyle', defaultValue:'inline', query:'nameplate', section:'Chat • Layout', kind:'select', label:'Username location', hint:'Inline keeps badges and username inside each bubble. Floating label places the same identity group across the bubble’s top border, like a field label; message text stays beneath it.', choices:[{value:'inline',label:'Inline'},{value:'floating',label:'Floating label'}] },
  { key:'newLineAfterUsername', defaultValue:true, when:s => s.nameplateStyle!=='floating', query:'newLine', section:'Chat • Layout', kind:'toggle', label:'New line after username', hint:'On: badges and username above the message. Off: show badges, username and message together on the same flowing line. Only applies to Inline username location.' },
  { key:'chatLayout', defaultValue:'stack', query:'layout', section:'Chat • Layout', kind:'select', label:'Chat layout', hint:'Stack is classic vertical chat; Horizontal Strip lines up messages across the bottom; Latest Only is a single-message lower third; Danmaku sends messages across measured lanes from right to left.', choices:[{value:'stack',label:'Vertical Stack'},{value:'strip',label:'Horizontal Strip'},{value:'spotlight',label:'Latest Only'},{value:'danmaku',label:'Danmaku'}] },
  { key:'danmakuSpeed', defaultValue:1, when:s=>s.chatLayout==='danmaku', previewMode:'live-range', query:'danmakuSpeed', section:'Chat • Layout', kind:'range', label:'Danmaku speed', hint:'All moving messages share a speed; 1× crosses the canvas in about eight seconds. Messages wait for a clear lane.', min:.5,max:4,step:.25,unit:'×' },
  { key:'repeatMode', defaultValue:'off', query:'repeat', section:'Chat • Content', kind:'select', label:'Repeated messages', hint:'Compress repeated messages visually, without filtering the source. Counter stays in place; Refresh renews lifetime; Bump renews lifetime and moves the existing row to newest.', choices:[{value:'off',label:'Off'},{value:'count',label:'Counter'},{value:'refresh',label:'Refresh'},{value:'bump',label:'Bump to latest'}] },
  { key:'repeatMatch', defaultValue:'exact', query:'repeatMatch', section:'Chat • Content', kind:'select', label:'Repeat matching', hint:'Exact preserves capitalization. Normalized matches plain text case and spacing. Near additionally allows one edit in longer plain text. Emote and media identity remains exact.', choices:[{value:'exact',label:'Exact'},{value:'normalized',label:'Normalized'},{value:'near',label:'Near match'}] },
  { key:'repeatScope', defaultValue:'sender', query:'repeatScope', section:'Chat • Content', kind:'select', label:'Repeat participants', hint:'Same sender or everyone in the same source. Different sources are never merged.', choices:[{value:'sender',label:'Same sender'},{value:'channel',label:'Everyone in channel'}] },
  { key:'repeatWindow', defaultValue:15, query:'repeatWindow', section:'Chat • Content', kind:'range', label:'Repeat window', hint:'Seconds of inactivity before a new repeat group begins.', min:1,max:120,step:1,unit:'s' },
  { key:'repeatStackNames', defaultValue:true, query:'repeatNames', section:'Chat • Content', kind:'toggle', label:'Stack repeat usernames', hint:'For everyone-in-channel repeats, list additional distinct chatters beneath the shared message.' },
  { key:'repeatNameLimit', defaultValue:4, query:'repeatNameLimit', section:'Chat • Content', kind:'range', label:'Additional username limit', hint:'Maximum number of additional names under a repeated message. Remaining chatters appear as +N more.', min:1,max:50,step:1 },
  { key:'repeatShowCount', defaultValue:true, query:'repeatCount', section:'Chat • Content', kind:'toggle', label:'Show repeat badge', hint:'Show an accent-tinted combo counter with milestones at 5, 10 and 25 repeats. Additional chatters are shown separately.' },
  { key:'align', defaultValue:'left', query:'align', section:'Chat • Layout', kind:'select', label:'Message alignment', hint:'Place the whole message bubble at the left, center, or right edge of the chat canvas. Independent of the text inside it.', choices:choices('left','center','right') },
  { key:'maxMessageWidth', defaultValue:0, previewMode:'live-range', query:'maxMessageWidth', section:'Chat • Layout', kind:'range', label:'Max message width', hint:'Cap the width of each message bubble in pixels. Zero uses the existing layout limit. Longer chat wraps instead of reducing text size; Horizontal Strip wraps when a cap is set.', min:0, max:1920, step:10, unit:'px' },
  { key:'uniformMessageWidth', defaultValue:false, query:'uniformMessageWidth', section:'Chat • Layout', kind:'toggle', label:'Uniform message width', hint:'Give every bubble the same width, using Max message width within the available canvas and layout limits. Set a positive maximum to activate; zero keeps natural sizing.' },
  { key:'textAlign', defaultValue:'left', previewMode:'commit-visual', query:'textAlign', section:'Chat • Layout', kind:'select', label:'Text alignment', hint:'Align the username and its badges together with the message text inside each bubble. Independent of the message bubble position.', choices:choices('left','center','right') },
  { key:'vertical', defaultValue:'bottom', query:'vertical', section:'Chat • Layout', kind:'select', label:'Vertical anchor', hint:'Top: latest message appears at the top, pushing older ones down. Bottom: latest appears at the bottom, pushing older ones up.', choices:choices('top','bottom') },
  { key:'spacing', defaultValue:8, previewMode:'live-range', query:'spacing', section:'Chat • Layout', kind:'range', label:'Between-message gap', hint:'Space between complete chat rows.', min:0, max:40, step:1, unit:'px' },
  { key:'padding', defaultValue:18, previewMode:'live-range', query:'padding', section:'Chat • Layout', kind:'range', label:'Canvas padding', hint:'Distance from screen edges.', min:0, max:90, step:1, unit:'px' },
  { key:'messageBackground', defaultValue:'theme', previewMode:'commit-visual', query:'messageBg', section:'Chat • Styling', kind:'select', label:'Message background source', hint:'Theme uses the selected style pack; User color follows each chatter; Name paint reuses their sanitized Chatbus/7TV paint with safe fallbacks.', choices:[{value:'theme',label:'Theme'},{value:'user-color',label:'User color'},{value:'name-paint',label:'Name paint'}] },
  { key:'messagePaintBlur', defaultValue:0, when:s => s.messageBackground==='name-paint', previewMode:'live-range', query:'messagePaintBlur', section:'Chat • Styling', kind:'range', label:'Name paint background blur', hint:'Soften the 7TV paint inside the message bubble only. Text, badges, emotes, outlines and the scene behind the bubble remain sharp. Zero preserves the existing paint.', min:0, max:48, step:.5, unit:'px' },
  { key:'backgroundAlpha', defaultValue:72, previewMode:'live-range', query:'background', section:'Chat • Styling', kind:'range', label:'Message background opacity', hint:'Applies to theme, user-color, and name-paint bubble backgrounds.', min:0, max:100, step:1, unit:'%' },
  { key:'messageOutline', defaultValue:0, previewMode:'live-range', query:'messageOutline', section:'Chat • Styling', kind:'range', label:'Message outline', hint:'Outline thickness (0 disables). A 7TV paint colors the rounded outline with its gradients and layers, independently of bubble background; otherwise uses the selected background color.', min:0, max:8, step:0.5, unit:'px' },
  { key:'radius', defaultValue:12, previewMode:'live-range', query:'radius', section:'Chat • Styling', kind:'range', label:'Bubble corners', hint:'Rounded versus square message backgrounds.', min:0, max:40, step:1, unit:'px' },
  { key:'edgeFadeStyle', defaultValue:'linear', when:s => s.chatLayout!=='spotlight', query:'edgeFadeStyle', section:'Chat • Styling', kind:'select', label:'Exit edge fade style', hint:'Choose the spatial fade profile. Automatically follows the side older chat leaves from; separate from message exit animation.', choices:EDGE_FADE_STYLES.map(choice=>({...choice})) },
  { key:'edgeFadeUnit', defaultValue:'percent', when:s => s.chatLayout!=='spotlight', query:'edgeFadeUnit', section:'Chat • Styling', kind:'select', label:'Exit edge fade units', hint:'Relative distance adapts to canvas size; pixel distance stays fixed up to the size of the canvas.', choices:[{value:'percent',label:'Percent of canvas'},{value:'pixels',label:'Pixels'}] },
  { key:'edgeFade', defaultValue:0, when:s => s.chatLayout!=='spotlight' && s.edgeFadeUnit!=='pixels', previewMode:'live-range', query:'edgeFade', section:'Chat • Styling', kind:'range', label:'Exit edge fade', hint:'Fade distance as a percentage of the canvas along the exit direction. Zero disables the mask.', min:0, max:40, step:1, unit:'%' },
  { key:'edgeFadePixels', defaultValue:120, when:s => s.chatLayout!=='spotlight' && s.edgeFadeUnit==='pixels', previewMode:'live-range', query:'edgeFadePixels', section:'Chat • Styling', kind:'range', label:'Exit edge fade distance', hint:'Fixed fade distance in pixels. Zero disables the mask; a narrow canvas clamps the full distance.', min:0, max:1200, step:10, unit:'px' },
  { key:'edgeFadeOpacity', defaultValue:0, when:s => s.chatLayout!=='spotlight', previewMode:'live-range', query:'edgeFadeOpacity', section:'Chat • Styling', kind:'range', label:'Exit edge opacity', hint:'How visible chat remains at the departing edge. Zero is transparent; 100 leaves all chat visible.', min:0, max:100, step:1, unit:'%' },
  { key:'edgeFadeHold', defaultValue:0, when:s => s.chatLayout!=='spotlight' && s.edgeFadeStyle!=='cut', previewMode:'live-range', query:'edgeFadeHold', section:'Chat • Styling', kind:'range', label:'Exit edge fade hold', hint:'Keep the edge opacity constant across this fraction of the fade distance before recovering to full opacity.', min:0, max:90, step:1, unit:'%' },
  { key:'edgeFadeSteps', defaultValue:4, when:s => s.chatLayout!=='spotlight' && s.edgeFadeStyle==='steps', previewMode:'live-range', query:'edgeFadeSteps', section:'Chat • Styling', kind:'range', label:'Exit edge fade steps', hint:'Number of discrete opacity bands in Terraced mode.', min:2, max:12, step:1 },
  { key:'edgeFadePattern', defaultValue:'none', when:s => s.chatLayout!=='spotlight', query:'edgeFadePattern', section:'Chat • Styling', kind:'select', label:'Exit edge texture', hint:'Break up the departing edge with transparent pixels, scattered grain or a torn-paper contour. Combine with the fade profile, or set edge opacity to 100% for the texture alone. Requires a positive fade distance.', choices:EDGE_FADE_PATTERNS.map(choice=>({...choice})) },
  { key:'edgeFadePatternSize', defaultValue:6, when:s => s.chatLayout!=='spotlight' && !!s.edgeFadePattern && s.edgeFadePattern!=='none', previewMode:'live-range', query:'edgeFadePatternSize', section:'Chat • Styling', kind:'range', label:'Exit edge texture scale', hint:'Pattern spacing across the edge, in pixels. Pattern depth stretches with the fade distance.', min:2, max:24, step:1, unit:'px' },
  { key:'enter', defaultValue:'rise', query:'enter', section:'Chat • Animations', kind:'select', label:'Message entrance', hint:'Compositor-only transforms and opacity; never animates row size.', choices:choices(...new Set(['none','rise','slide','slide-right','drop','scale','pop','flip','drift','unfurl','soft-land','wave','twist','blur-focus','curtain-wipe','glitch-split','dissolve','split-flap','fold-collapse','iris-open','diagonal-reveal','rubber-stamp',...SHARED_VISUAL_ENTRANCES])) },
  { key:'enterMs', defaultValue:320, when:s => s.enter!=='none', query:'enterMs', section:'Chat • Animations', kind:'range', label:'Entrance duration', hint:'How long each new message animates.', min:120, max:1200, step:20, unit:'ms' },
  { key:'exit', defaultValue:'fade', query:'exit', section:'Chat • Animations', kind:'select', label:'Message exit', hint:'Natural lifetime expiry only; deleted chat is removed immediately.', choices:choices(...new Set(['none','fade','slide-left','slide-right','sink','shrink','flip','float-away','tuck','wave','twist','spring','blur-out','curtain-close','glitch-split','dissolve','split-flap','fold-collapse','iris-close','diagonal-wipe','rubber-peel',...SHARED_VISUAL_EXITS])) },
  { key:'exitMs', defaultValue:260, query:'exitMs', section:'Chat • Animations', kind:'range', label:'Exit duration', hint:'Keeps its normal layout slot during the exit; releases it afterward.', min:100, max:1000, step:20, unit:'ms' },
  { key:'deleteEffect', defaultValue:'mixed', query:'deleteEffect', section:'Chat • Animations', kind:'select', label:'Deleted message effect', hint:'Scribble or crumple the empty afterimage; original content is removed immediately.', choices:choices('mixed','scribble','crumple','none') },
  { key:'deleteMs', defaultValue:350, query:'deleteMs', section:'Chat • Animations', kind:'range', label:'Deletion duration', hint:'Short animation on the content-free afterimage only.', min:120, max:700, step:10, unit:'ms' },
  { key:'letterEnter', defaultValue:'none', query:'letterEnter', section:'Chat • Animations', kind:'select', label:'Letter entrance', hint:'Optional staggered grapheme entrance within the message bubble. Both letter and message entrances can animate together.', choices:choices('none','fade','rise','pop','scramble','slide','drop','flip','twist','wave','spring','drift','soft-land','typewriter','split-flap','stagger-fade','blur-focus','curtain-wipe','glitch-split','dissolve','fold-collapse','gravity-drop','domino','elastic') },
  { key:'letterEnterMs', defaultValue:320, when:s => s.letterEnter!=='none', query:'letterEnterMs', section:'Chat • Animations', kind:'range', label:'Letter entrance duration', hint:'Duration per animated letter, independent of the whole-message entrance. Letters still stagger after one another.', min:120,max:1200,step:20,unit:'ms' },
  { key:'letterExit', defaultValue:'none', query:'letterExit', section:'Chat • Animations', kind:'select', label:'Letter exit', hint:'Optional staggered grapheme exit for natural expiry, not moderation deletion.', choices:choices('none','fade','sink','scatter','slide','flip','shrink','twist','domino','elastic') },
  { key:'smoothReflow', defaultValue:false, query:'smoothReflow', section:'Chat • Animations', kind:'toggle', label:'Smooth message movement', hint:'Glide existing rows after insertions or removals. Batched once per frame, not layout animation.' },
  { key:'reflowMs', defaultValue:240, when:s => s.smoothReflow, query:'reflowMs', section:'Chat • Animations', kind:'range', label:'Movement duration', hint:'Duration of existing-row movement when smooth movement is enabled.', min:100, max:1000, step:20, unit:'ms' },

  { key:'motion', defaultValue:'float', query:'motion', section:'Wall • Movement', kind:'select', label:'Motion path', hint:'Movement path independent of entrance and exit. Physical modes rebound, fall or fly toward or away from the camera; Burst is a one-shot motion.', choices:[...choices('still','float','bounce','burst','orbit','sway','flutter','figure-eight','pendulum','zigzag'),{value:'collide',label:'Collision'},{value:'gravity',label:'Gravity & bounce'},{value:'fling-stick',label:'Fling & stick (toward viewer)'},{value:'fling-away',label:'Fling & stick (away from viewer)'},{value:'custom',label:'Custom depth motion'}] },
  { key:'wallSpeed', defaultValue:1, previewMode:'live-range', query:'speed', section:'Wall • Movement', kind:'range', label:'Motion speed', hint:'Multiplier for the selected path.', min:0.25, max:4, step:0.05, unit:'×' },
  { key:'wallDistance', defaultValue:24, when:s=>s.motion!=='custom', previewMode:'live-range', query:'distance', section:'Wall • Movement', kind:'range', label:'Travel distance', hint:'Travel range for the looping paths; Physical paths use speed instead.', min:0, max:160, step:1, unit:'px' },
  {key:'wallMotionPath',defaultValue:DEFAULT_WALL_MOTION_MODIFIERS.wallMotionPath,when:s=>s.motion==='custom',query:'wallMotionPath',section:'Wall • Movement',kind:'select',label:'Trajectory',hint:'Straight travel, corkscrew, curved arc or zigzag around the depth axis.',choices:choices('straight','corkscrew','arc','zigzag')},
  {key:'wallDepthDirection',defaultValue:DEFAULT_WALL_MOTION_MODIFIERS.wallDepthDirection,when:s=>s.motion==='custom',query:'wallDepthDirection',section:'Wall • Movement',kind:'select',label:'Depth direction',hint:'Toward the foreground lens or away toward the back plane.',choices:choices('toward','away')},
  {key:'wallMotionMaterial',defaultValue:DEFAULT_WALL_MOTION_MODIFIERS.wallMotionMaterial,when:s=>s.motion==='custom',query:'wallMotionMaterial',section:'Wall • Movement',kind:'select',label:'Motion material',hint:'Rigid, elastic rubber, wobbling gelatin, permanently flattened clay or compact crumpled paper. Independent of artwork style.',choices:[...choices('rigid','rubber','gelatin','clay'),{value:'paper',label:'Crumpled paper'}]},
  {key:'wallDepthBlur',defaultValue:0,when:s=>s.motion==='custom'&&(!s.wallField||s.wallField==='none'),query:'wallDepthBlur',section:'Wall • Movement',kind:'range',label:'Depth of field',hint:'Defocus artwork away from the focal plane. Zero keeps all depths sharp.',min:0,max:100,step:5,unit:'%'},
  {key:'wallFocusPlane',defaultValue:100,when:s=>s.motion==='custom'&&(!s.wallField||s.wallField==='none')&&(s.wallDepthBlur??0)>0,query:'wallFocusPlane',section:'Wall • Movement',kind:'range',label:'Focus plane',hint:'0 focuses the distant plane, 100 focuses the foreground lens.',min:0,max:100,step:5,unit:'%'},
  {key:'wallDepthLight',defaultValue:0,when:s=>s.motion==='custom'&&(!s.wallField||s.wallField==='none'),query:'wallDepthLight',section:'Wall • Movement',kind:'range',label:'Depth lighting',hint:'Distant emotes become darker and less saturated; foreground emotes become brighter.',min:0,max:100,step:5,unit:'%'},
  {key:'wallMotionBlur',defaultValue:0,when:s=>s.motion==='custom'&&(!s.wallField||s.wallField==='none'),query:'wallMotionBlur',section:'Wall • Movement',kind:'range',label:'Motion softness',hint:'Approximate motion blur from projected movement and changes in size. Resting art stays sharp unless defocused.',min:0,max:100,step:5,unit:'%'},
  {key:'wallSurfaceWarp',defaultValue:0,when:s=>s.motion==='custom'&&(!s.wallField||s.wallField==='none')&&(s.wallMotionMaterial==='gelatin'||s.wallMotionMaterial==='clay'||s.wallMotionMaterial==='paper'),query:'wallSurfaceWarp',section:'Wall • Movement',kind:'range',label:'Surface deformation',hint:'Optional image distortion responding to flight and impact. Up to 24 emotes at once; zero preserves the original surface.',min:0,max:100,step:5,unit:'%'},
  {key:'wallImpact',defaultValue:DEFAULT_WALL_MOTION_MODIFIERS.wallImpact,when:s=>s.motion==='custom',query:'wallImpact',section:'Wall • Movement',kind:'select',label:'Impact behavior',hint:'Stick, hold and slide down, or rebound along depth and settle.',choices:choices('stick','bounce')},
  {key:'wallApproachMs',defaultValue:0,when:s=>s.motion==='custom',query:'wallApproachMs',section:'Wall • Movement',kind:'range',label:'Travel duration',hint:'0 = automatic duration for the path. The speed multiplier applies to all physical phases.',min:0,max:3000,step:50,unit:'ms'},
  {key:'wallMotionEase',defaultValue:'linear',when:s=>s.motion==='custom',query:'wallMotionEase',section:'Wall • Movement',kind:'select',label:'Travel pacing',hint:'Constant speed, accelerate, decelerate or ease in and out along the depth path.',choices:choices('linear','accelerate','decelerate','smooth')},
  {key:'wallContactMs',defaultValue:360,when:s=>s.motion==='custom'&&s.wallImpact==='stick',query:'wallContactMs',section:'Wall • Movement',kind:'range',label:'Contact duration',hint:'Hold at the impact plane before the resting behavior. Bounce uses its own damped recovery.',min:0,max:2000,step:20,unit:'ms'},
  {key:'wallRest',defaultValue:'auto',when:s=>s.motion==='custom',query:'wallRest',section:'Wall • Movement',kind:'select',label:'After impact',hint:'Auto keeps the original behavior; adhere stays attached, slide drifts down even after a rebound.',choices:choices('auto','adhere','slide')},
  { key:'wallEnter', defaultValue:'none', query:'wallEnter', section:'Wall • Movement', kind:'select', label:'Emote entrance', hint:'How artwork appears, independently of ongoing movement.', choices:choices(...new Set(['none','fade','pop','drop','slide','spin','unfurl','spring','echo-print','impact','assemble','comet','color-bloom','prism-reveal','pigment-wash','blur-focus','curtain-wipe','glitch-split','dissolve','split-flap','fold-collapse','iris-open','diagonal-reveal','rubber-stamp',...SHARED_VISUAL_ENTRANCES])) },
  { key:'wallEnterMs', defaultValue:340, query:'wallEnterMs', section:'Wall • Movement', kind:'range', label:'Entrance duration', hint:'Time for each emote to appear.', min:100, max:1500, step:20, unit:'ms' },
  { key:'wallExit', defaultValue:'none', query:'wallExit', section:'Wall • Movement', kind:'select', label:'Emote exit', hint:'How emotes disappear on natural expiry; moderation remains immediate.', choices:choices(...new Set(['none','fade','shrink','drift','sink','spin','lift','tumble','flip','spring','shatter','vortex','fold-away','color-drain','prism-dissolve','afterglow','blur-out','curtain-close','glitch-split','dissolve','split-flap','fold-collapse','iris-close','diagonal-wipe','rubber-peel',...SHARED_VISUAL_EXITS])) },
  { key:'wallExitMs', defaultValue:260, query:'wallExitMs', section:'Wall • Movement', kind:'range', label:'Exit duration', hint:'Time before expired artwork is detached.', min:100, max:1500, step:20, unit:'ms' },
  { key:'wallField', defaultValue:'none', query:'wallField', section:'Wall • Movement', kind:'select', label:'Interactive field', hint:'Replaces individual motion. Constellation links emotes; Recursive trails creates feedback; physical fields use shared attraction, repulsion, vortex or cohesion forces.', choices:[...choices('none','constellation'),{value:'recursion',label:'Recursive trails'},{value:'magnetic',label:'Magnetic attraction'},{value:'repel',label:'Repulsion'},{value:'vortex',label:'Vortex'},{value:'cohesion',label:'Liquid-like cohesion'}] },
  {key:'wallFieldStrength',defaultValue:1,when:s=>isPhysicalWallField(s.wallField),query:'wallFieldStrength',section:'Wall • Movement',kind:'range',label:'Field strength',hint:'Multiplier for physical field forces. Does not change artwork or spawn rate.',min:.25,max:3,step:.05,unit:'×'},
  {key:'wallFieldRadius',defaultValue:240,when:s=>isPhysicalWallField(s.wallField),query:'wallFieldRadius',section:'Wall • Movement',kind:'range',label:'Neighbor radius',hint:'Interaction distance between emote centers. Vortex also rotates around the stage center.',min:60,max:600,step:10,unit:'px'},
  {key:'wallWind',defaultValue:0,when:wallEnvironmentApplicable,query:'wallWind',section:'Wall • Movement',kind:'range',label:'Wind',hint:'Horizontal acceleration: negative blows left, positive right. Shared-plane physics only.',min:-400,max:400,step:20,unit:'px/s²'},
  {key:'wallGravity',defaultValue:0,when:wallEnvironmentApplicable,query:'wallGravity',section:'Wall • Movement',kind:'range',label:'Extra gravity',hint:'Additional vertical acceleration: negative lifts, positive falls. Zero preserves the selected motion’s own gravity.',min:-600,max:600,step:20,unit:'px/s²'},
  {key:'wallRaidShockwave',defaultValue:false,when:wallEnvironmentApplicable,query:'wallRaidShockwave',section:'Wall • Movement',kind:'toggle',label:'Raid shockwave',hint:'Opt-in: a live raid pushes existing emotes out from the stage center. Replay ignored; cooldown applies.'},
  {key:'wallShockwaveStrength',defaultValue:1,when:s=>wallEnvironmentApplicable(s)&&s.wallRaidShockwave===true,query:'wallShockwaveStrength',section:'Wall • Movement',kind:'range',label:'Shockwave strength',hint:'Radial impulse multiplier; does not spawn emotes.',min:.25,max:2,step:.05,unit:'×'},
  { key:'wallChorus', defaultValue:false, query:'chorus', section:'Wall • Movement', kind:'toggle', label:'Emote chorus reactions', hint:'Opt-in: when 3 different chatters send the same emote within 8 seconds, add up to 6 extra copies. Cooldown and moderation apply.' },
  {key:'wallTrailHalfLife', defaultValue:1.2, when:s => s.wallField==='recursion',query:'wallTrailHalfLife',section:'Wall • Recursive trails',kind:'range',label:'Trail half-life',hint:'Time for the previous image to fade to half its opacity.',min:.2,max:3,step:.1,unit:'s'},
  {key:'wallTrailTwist', defaultValue:8, when:s => s.wallField==='recursion',query:'wallTrailTwist',section:'Wall • Recursive trails',kind:'range',label:'Feedback rotation',hint:'Rotate previous frames around the canvas center, in degrees per second.',min:-40,max:40,step:1,unit:'°/s'},
  {key:'wallTrailZoom', defaultValue:-8, when:s => s.wallField==='recursion',query:'wallTrailZoom',section:'Wall • Recursive trails',kind:'range',label:'Feedback zoom',hint:'Negative shrinks history inward; positive expands it outward, per second.',min:-30,max:30,step:1,unit:'%'},
  {key:'wallTrailOpacity', defaultValue:70, when:s => s.wallField==='recursion',query:'wallTrailOpacity',section:'Wall • Recursive trails',kind:'range',label:'Trail opacity',hint:'Opacity of each new artwork impression, independent of the live head.',min:0,max:100,step:1,unit:'%'},
  {key:'wallTrailDensity', defaultValue:20, when:s => s.wallField==='recursion',query:'wallTrailDensity',section:'Wall • Recursive trails',kind:'range',label:'Trail density',hint:'Maximum artwork impressions per second.',min:5,max:30,step:1,unit:'/s'},
  {key:'wallTrailResolution', defaultValue:50, when:s => s.wallField==='recursion',query:'wallTrailResolution',section:'Wall • Recursive trails',kind:'range',label:'Feedback resolution',hint:'Percentage of canvas size, capped at 921600 pixels and 1280 per side.',min:25,max:100,step:5,unit:'%'},
  {key:'wallTrailSpin', defaultValue:.6, when:s => s.wallField==='recursion',query:'wallTrailSpin',section:'Wall • Recursive trails',kind:'range',label:'Emote spin',hint:'Turns per second; negative spins in the opposite direction.',min:-2,max:2,step:.1,unit:'rev/s'},
  {key:'wallSafeZone', defaultValue:false,query:'wallSafeZone',section:'Wall • Placement',kind:'toggle',label:'Reserve camera / HUD region',hint:'Keep a rectangular region transparent and relocate emotes outside it. Collision mode rebounds off the region.'},
  {key:'wallSafeX', defaultValue:70, when:s => s.wallSafeZone===true,query:'wallSafeX',section:'Wall • Placement',kind:'range',label:'Reserved region left',hint:'Left edge as a percentage of the source width.',min:0,max:100,step:1,unit:'%'},
  {key:'wallSafeY', defaultValue:70, when:s => s.wallSafeZone===true,query:'wallSafeY',section:'Wall • Placement',kind:'range',label:'Reserved region top',hint:'Top edge as a percentage of the source height.',min:0,max:100,step:1,unit:'%'},
  {key:'wallSafeWidth', defaultValue:30, when:s => s.wallSafeZone===true,query:'wallSafeWidth',section:'Wall • Placement',kind:'range',label:'Reserved region width',hint:'Width as a percentage of source; clipped at the right edge.',min:1,max:100,step:1,unit:'%'},
  {key:'wallSafeHeight', defaultValue:30, when:s => s.wallSafeZone===true,query:'wallSafeHeight',section:'Wall • Placement',kind:'range',label:'Reserved region height',hint:'Height as a percentage of source; clipped at the bottom edge.',min:1,max:100,step:1,unit:'%'},
  { key:'spawn', defaultValue:'full', query:'spawn', section:'Wall • Placement', kind:'select', label:'Spawn region', hint:'Distribute emotes across the screen or near an edge.', choices:choices('full','top','bottom','edges') },
] as const satisfies readonly ({[K in keyof OverlayOptions]:OptionDefinition<K>}[keyof OverlayOptions])[];

// Retired controls remain part of the version-1 settings shape.
// stripRows is read only by the legacy migration; chatStyle is fixed to plain.
const legacyDefaults = {stripRows:'double',chatStyle:'plain'} satisfies
  Pick<OverlayOptions,Exclude<keyof OverlayOptions,typeof definitions[number]['key']>>;
export const OPTION_DEFINITIONS: readonly OptionDefinition[] = definitions;
const optionByKey = new Map(OPTION_DEFINITIONS.map(def => [def.key,def]));
export const DEFAULT_OPTIONS: Readonly<OverlayOptions> = Object.freeze({
  ...Object.fromEntries(OPTION_DEFINITIONS.map(def => [def.key,def.defaultValue])),
  ...legacyDefaults,
} as OverlayOptions);

/** Untagged controls are conservatively commit-only. */
export function optionPreviewMode(key:keyof OverlayOptions):OptionPreviewMode {
  return optionByKey.get(key)?.previewMode??'commit-structural';
}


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
export function isOptionApplicable(key:keyof OverlayOptions,settings:ApplicabilitySettings):boolean {
  return optionByKey.get(key)?.when?.(settings)??true;
}

/** Modified canonical values for one view, including currently hidden controls.
 * Not URL encoding: legacy timing disambiguation stays in writeOptions. */
export function diffFromDefaults(view:OverlayEditorView,settings:OverlayOptions):Partial<OverlayOptions> {
  const clean=normalizeOptions(settings);
  return Object.fromEntries(OPTION_DEFINITIONS
    .filter(def => def.section.startsWith(viewSection(view)) && clean[def.key]!==def.defaultValue)
    .map(def => [def.key,clean[def.key]])) as Partial<OverlayOptions>;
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
