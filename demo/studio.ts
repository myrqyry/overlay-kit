import {describeEmoteReadiness} from '../src/live-client';
import {WALL_MOTION_RECIPES,applyWallMotionRecipe} from '../src/wall-motion-recipes';
import {listViewPresets,getViewPreset} from '../src/view-presets';
import {applyBroadcastFrame} from '../src/broadcast-frames';
import {suggestStagePlacement} from '../src/stage-placement';
import {restoreStageSafeAreas,saveReservedRegion,removeReservedRegion,stageAreaWarnings,type StageSafeAreas,type SafeMargin} from '../src/stage-safe-areas';
import {STAGE_TEMPLATES,applyStageTemplate,templateLayout} from '../src/stage-templates';
import {alignStageLayer,distributeStageLayers,stagePixelRegion,stagePercentRegion,type Alignment} from '../src/stage-precision';
import {restoreStageLocks,canReorderStageLayer,moveStageLayerTo,stageHit} from '../src/stage-edit-guards';
import {mountStageLayerStack} from '../src/stage-layer-stack';
import {mountInspectorNavigation} from '../src/inspector-navigation';
import {createWorkspaceDisclosures} from '../src/workspace-disclosures';
import {normalizeLookReveal,type LookReveal} from '../src/look-reveal';
import {createCoordinatedHistory} from '../src/coordinated-history';
import {BUILTIN_LOOK_KITS,lookPreviewSettings,applyLookKit,restoreLookKits,saveLookKit,type LookKit} from '../src/look-kits';
import {createPortableStage,renderPortableStage} from '../src/portable-stage';
import {rehearsalStageURL,normalizeRehearsalAction,REHEARSAL_ROLES} from '../src/stage-rehearsal';
import {createVisualTriggerEditor} from './visual-trigger-editor';
import {createCommandTester} from './command-tester';
import {CUE_VIEWS,CUE_GROUP_KEYS,readCueEditorDraft,planCueEditorChange} from '../src/stage-cue-editor';
import {createEventSpeech,localSpeechVoices} from '../src/event-speech';
import {compositePreviewCanvas,createLocalBackdrop} from '../src/preview-canvas';
import {createStageSnapshot,stageSnapshotURL,fastStageURL,normalizeStageRegion,type StageRegion} from '../src/stage-source';
import {restoreStageLayout,moveStageRegion,resizeStageRegion,reorderStageLayer,stageRegionSize,fullStageRegion,stageCanvasDimensions,snapStageRegion,updateStageRegion,switchStageFormat,type StageLayout,type StageFormat} from '../src/stage-layout';
import {restoreStageCompositions,saveStageComposition,removeStageComposition} from '../src/stage-compositions';
import {createStageSyncSession,createRelayStageSyncAdapter} from '../src/editor-stage-sync';
import {stageTarget,stageLiveURL,type StageTarget,type StagePresentation} from '../src/stage-live-layout';
import {BROWSER_PROFILE_PREFIX} from '../src/browser-source-profiles';
import {createEditorProfileSession,createBrowserProfileAdapter,createRelayProfileAdapter,type EditorProfileState} from '../src/editor-profile-session';
import {createPortableQuery,renderPortableOverlay} from '../src/portable-overlay';
import {hasLiveSourceIntent} from '../src/preview-live';
import {createEditorRewardCatalog,type RewardCatalogMode} from '../src/editor-reward-catalog';
import {findColorway} from '../src/colorway';
import {mountColorwayPicker} from './colorway-picker';
import {profileKey,type SourceProfile} from '../src/source-profiles';
import type {EventPlaybackState,EventHistoryEntry} from '../src/events';
import {createEventChimes,resolveChime} from '../src/event-chimes';
import {ALERT_KINDS,parseEventOverrides,resolveEventVisual,EVENT_OVERRIDE_PRESETS,serializeEventOverrides,EVENT_VISUAL_DEFAULT,type AlertKind} from '../src/event-overrides';
import {parseEventTemplates,starterEventTemplates,EVENT_TEMPLATE_PRESETS} from '../src/event-templates';
import {createEditorHistory} from '../src/editor-history';
import {createPreviewSimulator} from '../src/preview-simulator';
import {restorePreviewCanvases,normalizePreviewCanvas,fitPreviewScale,type PreviewCanvas} from '../src/preview-canvas';
import type {BrowserPreviewPacket} from '../src/browser-preview-packets';
import {getPreferredLiveCapability} from '../src/browser-live-client';
import {readChatterinoEndpoint} from '../src/chatterino-source';
import {discoverChatterino,discoverChatterinoCatalog,discoveryOrigin,providerPreference} from '../src/native-source-discovery';
import { connectLiveSource, type WireLiveStatus } from '../src/live-client';
import {sourceKey} from '../src/source-subscriptions';
import {createPreferredSourceSession} from '../src/preferred-source-session';
import {createLiveSourceChips,type SourceAction} from './live-source-chips';
import {normalizeViewerChannel,normalizeViewerPlatform,restoreHostedViewerSources,withViewerSources,type ViewerPlatform,type ViewerSource} from '../src/channel-choice';
import {updatePreviewFrame,suspendPreviewFrame,createFramePreview,isLiveRangePreview} from '../src/preview-settings';
import { sampleMessage,sampleMetadataMessage } from './sample';
import {createPreviewAssetLibrary} from '../src/preview-asset-cache';
import type {OverlayLiveEvent} from '../src/live';
import { sampleSocialSignal } from './sample-events';
import {createAccountPanel} from './account-panel';
import {createWorkspaceTabActions} from './workspace-tab-actions';
import {createLivePlatformPicker} from './live-platform-picker';
import {createGoogleFontPicker} from './font-picker';
import {createEventOverridesEditor} from './event-overrides-editor';
import {parseTriggerRules,starterTriggerRules,TRIGGER_RULE_PRESETS,appendRewardRule,rewardTriggerEffects,type TriggerEffect} from '../src/overlay-triggers';
import { restoreSeparateSettings, migrateLegacyWall } from '../src/editor-settings';
import {restorePreviewEnabled} from '../src/preview-enabled';
import {createEditorBackup,parseEditorBackup} from '../src/editor-backup';
import {hydrateMingcuteIcons} from './mingcute-icons';
import {sectionCue,optionCue} from './editor-visual-cues';
import {
  DEFAULT_OPTIONS, normalizeOptions, OPTION_DEFINITIONS,
  OPTIONS_VERSION, PRESETS, writeOptions, readOptions, optionsForEditor, isOptionApplicable, resolveOverlayPalette, overlayPaletteKey, migratePaletteInheritance,
  type OverlayOptions, type OptionDefinition, type OverlayEditorView,
} from '../src/options';
import './styles.css';
import './colorway.css';

function recipePicker<T extends {id:string;name:string;description:string}>(id:string,recipes:readonly T[],apply:(recipe:T)=>void){
 const box=document.createElement('div');box.className='trigger-rules-actions';
 const select=document.createElement('select');select.id=id;select.setAttribute('aria-label','Curated recipe');
 select.add(new Option('Choose a recipe',''));
 for(const recipe of recipes){const option=new Option(recipe.name,recipe.id);option.title=recipe.description;select.add(option);}
 const button=document.createElement('button');button.type='button';button.textContent='Replace with recipe';button.disabled=true;
 select.addEventListener('change',()=>{button.disabled=!select.value;});
 button.addEventListener('click',()=>{const recipe=recipes.find(item=>item.id===select.value);if(recipe)apply(recipe);});
 box.append(select,button);return box;
}

function input<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error('Missing editor control: ' + id);
  return element as T;
}
const studioColorway=mountColorwayPicker(input<HTMLButtonElement>('open-colorway'),input<HTMLDialogElement>('colorway-dialog'),()=>{
  for(const view of TAB_VIEWS)if(current[view][overlayPaletteKey(view)]==='theme')queueProfile(view,current[view]);
  syncControls();refresh();
});
const resolvedPalette=(value:OverlayOptions,view:OverlayEditorView)=>resolveOverlayPalette(value,view,studioColorway.value);
const wall = input<HTMLIFrameElement>('wall-preview');
const chat = input<HTMLIFrameElement>('chat-preview');
const avatars = input<HTMLIFrameElement>('avatars-preview');
const events = input<HTMLIFrameElement>('events-preview');
const status = input<HTMLElement>('status');
const sampleAssetStatus=input<HTMLElement>('sample-asset-status');
const clearSampleAssets=input<HTMLButtonElement>('clear-sample-assets');
const sampleAssets=createPreviewAssetLibrary();
const updateSampleAssetStatus=()=>{
  const profiles=sampleAssets.profiles();
  const paints=profiles.filter(profile=>profile.paint).length;
  const badges=profiles.reduce((count,profile)=>count+profile.badges.length,0);
  const emotes=profiles.reduce((count,profile)=>count+profile.emotes.length,0);
  sampleAssetStatus.textContent=profiles.length
    ?profiles.length+' real chat visual samples · '+emotes+' emotes · '+badges+' badges · '+paints+' paints'
    :'Local demo artwork and test paints · No real Chatbus cosmetics cached yet';
  clearSampleAssets.disabled=profiles.length===0;
};
const recordSampleAssets=(event:OverlayLiveEvent)=>{
  if(sampleAssets.observe(event))updateSampleAssetStatus();
};
clearSampleAssets.addEventListener('click',()=>{
  sampleAssets.clear();updateSampleAssetStatus();
  for(const frame of [wall,chat,avatars]){
    if(frame.src!=='about:blank')frame.contentWindow?.postMessage({type:'overlay-kit-preview-assets-reset'},location.origin);
  }
  status.textContent='Cached preview artwork cleared. New live chat can populate it again.';
});
updateSampleAssetStatus();
const linkWall = input<HTMLAnchorElement>('wall-url');
const linkChat = input<HTMLAnchorElement>('chat-url');
const linkAvatars = input<HTMLAnchorElement>('avatars-url');
const linkEvents = input<HTMLAnchorElement>('events-url');
const groups = input<HTMLElement>('options-root');
const presetSelect = input<HTMLSelectElement>('preset-select');
const nameInput = input<HTMLInputElement>('preset-name');
const loadPresetButton=input<HTMLButtonElement>('load-preset');
const deletePresetButton=input<HTMLButtonElement>('delete-preset');
const importAllButton=input<HTMLButtonElement>('import-all-settings');
const exportAllButton=input<HTMLButtonElement>('export-all-settings');
const importAllFile=input<HTMLInputElement>('import-all-file');
const search = input<HTMLInputElement>('search-options');
const livePlatform=input<HTMLSelectElement>('live-platform');
const liveChannel = input<HTMLInputElement>('live-channel');
const liveToggle = input<HTMLButtonElement>('live-toggle');
const platformPicker=createLivePlatformPicker({select:livePlatform,channel:liveChannel,
  trigger:input<HTMLButtonElement>('live-platform-trigger'),menu:input<HTMLElement>('live-platform-menu')});
const liveToggleIcon = input<HTMLElement>('live-toggle-icon');
const liveStatus = input<HTMLElement>('live-status');
const liveSources = input<HTMLElement>('live-sources');
const accountsDialog=input<HTMLDialogElement>('accounts-dialog');
const accountPanel=createAccountPanel({root:input('accounts-list'),notice:input('accounts-notice'),feedback:input('accounts-feedback')});
input<HTMLButtonElement>('open-accounts').addEventListener('click',()=>{
  accountsDialog.showModal();void accountPanel.refresh();
});
accountsDialog.addEventListener('click',event=>{if(event.target===accountsDialog)accountsDialog.close();});
hydrateMingcuteIcons();
let liveFeed: {dispose():void} | null = null;
let activeLiveSources:ViewerSource[]=[];
let hostedLive=false;
let directBrowserLive=false;
let nativeDetected=false;
const livePreview=input<HTMLInputElement>('live-preview-enabled');
const previewSources=()=>!directBrowserLive||livePreview.checked?selectedHostedSources:[];
const syncPreviewSources=()=>hostedSession?.sync(previewSources());
let liveCapabilityKnown=false;
let rewardCatalogMode:RewardCatalogMode='preview';
const editorRewards=createEditorRewardCatalog();
let localProfileCapability=false;
let browserProfileCapability=false;
let hostedSession:ReturnType<typeof createPreferredSourceSession>|null=null;
const sourceStatuses=new Map<string,WireLiveStatus>();
const busySources=new Set<string>();
const HOSTED_CHANNEL_KEY='myrqyry-overlay-kit-selected-channel-v1';
const HOSTED_PLATFORM_KEY='myrqyry-overlay-kit-selected-platform-v1';
const HOSTED_SOURCES_KEY='myrqyry-overlay-kit-selected-sources-v2';
let selectedHostedPlatform:ViewerPlatform='twitch';
let selectedHostedChannel:string|null=null;
let selectedHostedSources:ViewerSource[]=[];
let storedHostedSources:string|null=null;
try{
  selectedHostedPlatform=normalizeViewerPlatform(localStorage.getItem(HOSTED_PLATFORM_KEY))??'twitch';
  selectedHostedChannel=normalizeViewerChannel(localStorage.getItem(HOSTED_CHANNEL_KEY),selectedHostedPlatform);
  storedHostedSources=localStorage.getItem(HOSTED_SOURCES_KEY);
}catch{/* Optional browser storage. */}

let supportedLivePlatforms:ViewerPlatform[]=[];
function draftSource():ViewerSource|null{
  const platform=normalizeViewerPlatform(livePlatform.value)??'twitch';
  if(!supportedLivePlatforms.includes(platform))return null;
  const channel=normalizeViewerChannel(liveChannel.value,platform);
  return channel?{platform,channel}:null;
}
function includesSource(sources:readonly ViewerSource[],source:ViewerSource|null):boolean{
  return Boolean(source&&sources.some(item=>sourceKey(item)===sourceKey(source)));
}
const sourceChips=createLiveSourceChips({
  root:liveSources,menu:input<HTMLElement>('live-source-menu'),
  onSelect(source){
    livePlatform.value=source.platform;liveChannel.value=source.channel;
    if(hostedLive){selectedHostedPlatform=source.platform;selectedHostedChannel=source.channel;}

    if(hostedLive)syncHostedControls();else syncLocalControls();
  },
  onAction(action,source){void commandLive(action,source);},
});
function renderSourceChips(sources:readonly ViewerSource[]){
  sourceChips.render(sources,sourceStatuses,draftSource(),busySources,{previewEnabled:!directBrowserLive||livePreview.checked,showProvider:nativeDetected});
}
function setLiveToggle(connected:boolean,enabled=true){
  const action=connected?'disconnect':'connect';
  liveToggle.dataset.action=action;
  liveToggle.setAttribute('aria-label',connected?'Remove selected chat source':'Add selected chat source');
  liveToggle.title=connected?'Remove selected chat source':'Add selected chat source';
  liveToggle.disabled=!enabled;
  liveToggleIcon.dataset.mingcute=connected?'unlink':directBrowserLive?'add':'link';
  hydrateMingcuteIcons(liveToggle);
}
function syncHostedControls(){
  if(!hostedLive)return;
  platformPicker.sync();
  const draft=draftSource();
  setLiveToggle(includesSource(selectedHostedSources,draft),Boolean(draft&&!busySources.has(sourceKey(draft))));
  renderSourceChips(selectedHostedSources);
}
function syncLocalControls(){
  platformPicker.sync();
  const draft=draftSource();
  setLiveToggle(includesSource(activeLiveSources,draft),Boolean(draft&&!busySources.has(sourceKey(draft))));
  renderSourceChips(activeLiveSources);
}
function renderLive(status:WireLiveStatus) {
  if(!hostedLive){
    sourceStatuses.clear();
    activeLiveSources=(status.sources??(status.platform&&status.channel?[status]:[])).flatMap(item=>{
      const platform=normalizeViewerPlatform(item.platform);
      const channel=platform?normalizeViewerChannel(item.channel,platform):null;
      if(!platform||!channel)return [];
      const source={platform,channel};
      sourceStatuses.set(sourceKey(source),item);
      return [source];
    });
  }
  if(hostedLive)syncHostedControls();else syncLocalControls();
  const sources=hostedLive?selectedHostedSources:activeLiveSources;
  liveStatus.textContent=sources.length
    ? sources.map(source=>{
        const detail=sourceStatuses.get(sourceKey(source));
        return source.platform+' '+source.channel+': '+(detail?.state??(directBrowserLive&&!livePreview.checked?'preview off':'connecting'))
          +(detail?.provider?' · '+(detail.provider==='chatterino'?'Chatterino':'Chatbus'):'')
          +' · Emotes: '+describeEmoteReadiness(detail)+' · Badges: '+(detail?.badges??'idle')
          +(detail?.eventSub?' · EventSub: '+detail.eventSub.reason+' ('+detail.eventSub.active.join(', ')+')':'')
          +(detail?.error?' · '+detail.error:'');
      }).join('; ')
    : directBrowserLive?'Browser-direct Twitch and Kick. Shared Chatterino12 rooms support all four platforms; direct YouTube requires an API key.':'Twitch and Kick connect directly; YouTube and TikTok use the hosted relay.';
}
async function commandLive(action: 'connect'|SourceAction,target?:ViewerSource) {
  const platform=target?.platform??normalizeViewerPlatform(livePlatform.value)??'twitch';
  if(!supportedLivePlatforms.includes(platform))return;
  const requested=target?.channel??normalizeViewerChannel(liveChannel.value,platform);
  if(!requested){
    liveStatus.textContent=platform==='youtube'
      ? 'Enter a YouTube live video URL, video ID, or shared native @handle/channel ID.'
      : platform==='kick'?'Enter a valid Kick channel slug.'
      : platform==='tiktok'?'Enter a TikTok @username or LIVE URL.'
      : 'Enter a Twitch channel (letters, numbers, underscores only).';
    return;
  }
  const selected={platform,channel:requested} satisfies ViewerSource;
  const key=sourceKey(selected);
  if(busySources.has(key))return;
  if(hostedLive){
    if(action==='reconnect'){
      if(!includesSource(selectedHostedSources,selected)||(directBrowserLive&&!livePreview.checked))return;
      sourceStatuses.delete(key);
      hostedSession?.reconnect(selected);
      sendHostedSources(selected);
      syncHostedControls();
      return;
    }
    if(action==='connect'&&!includesSource(selectedHostedSources,selected))selectedHostedSources.push(selected);
    if(action==='disconnect')selectedHostedSources=selectedHostedSources.filter(item=>sourceKey(item)!==sourceKey(selected));
    if(action==='disconnect'&&selectedHostedPlatform===platform&&selectedHostedChannel===requested){
      const next=selectedHostedSources[0];
      selectedHostedPlatform=next?.platform??platform;
      selectedHostedChannel=next?.channel??null;
      if(next){livePlatform.value=next.platform;liveChannel.value=next.channel;}
    }else{
      selectedHostedPlatform=platform;selectedHostedChannel=requested;
      livePlatform.value=platform;liveChannel.value=requested;
    }
    try{
      localStorage.setItem(HOSTED_PLATFORM_KEY,selectedHostedPlatform);
      if(selectedHostedChannel)localStorage.setItem(HOSTED_CHANNEL_KEY,selectedHostedChannel);
      else localStorage.removeItem(HOSTED_CHANNEL_KEY);
      localStorage.setItem(HOSTED_SOURCES_KEY,JSON.stringify(selectedHostedSources));
    }catch{/* Browser storage is optional. */}
    syncPreviewSources();
    refresh();sendHostedSources();renderLive({state:'idle',channel:null,emotes:'idle',badges:'idle',error:null});
    return;
  }
  busySources.add(key);syncLocalControls();
  liveStatus.textContent=action==='connect'?'Adding chat source…':action==='reconnect'?'Reconnecting chat source…':'Removing chat source…';
  try{
    const response=await fetch('/api/live/'+action,{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify(action==='connect'
        ? {platform,channel:requested,combine:true}
        : {platform,channel:requested}),
    });
    const data:unknown=await response.json();
    const packet=data as {status?:WireLiveStatus;error?:string};
    if(!response.ok||!packet.status)throw Error(packet.error??'Live relay unavailable');
    renderLive(packet.status);
  }catch(error){
    liveStatus.textContent=error instanceof Error?error.message:'Live connection request failed';
  }finally{busySources.delete(key);syncLocalControls();}
}
liveToggle.addEventListener('click',()=>{
  void commandLive(liveToggle.dataset.action==='disconnect'?'disconnect':'connect');
});
liveChannel.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!liveToggle.disabled)
    void commandLive(liveToggle.dataset.action==='disconnect'?'disconnect':'connect');
});
liveChannel.addEventListener('input',()=>{
  if(hostedLive)syncHostedControls();
  else syncLocalControls();
});
livePlatform.addEventListener('change',()=>{

  const platform=normalizeViewerPlatform(livePlatform.value)??'twitch';
  const normalized=normalizeViewerChannel(liveChannel.value,platform);
  if(!normalized)liveChannel.value='';else liveChannel.value=normalized;
  if(hostedLive){selectedHostedPlatform=platform;selectedHostedChannel=normalized;syncHostedControls();}
  else syncLocalControls();
});
livePreview.addEventListener('change',()=>{
 syncPreviewSources();sendHostedSources();renderLive({state:'idle',channel:null,emotes:'idle',badges:'idle',error:null});
});
const nativeCatalog=input<HTMLSelectElement>('native-shared-channel');
const nativeAdd=input<HTMLButtonElement>('add-native-channel');
const nativeNotice=input('native-catalog-notice');
let catalogProbe=0;
async function refreshNativeCatalog(){
 if(!directBrowserLive||!discoveryOrigin(location.origin))return;
 const id=++catalogProbe;
 const explicit=readChatterinoEndpoint(location.hash);
 const result=await discoverChatterinoCatalog(fetch,explicit?Number(new URL(explicit).port):5220);
 if(id!==catalogProbe)return;
 nativeDetected=result!==null;
 input('native-source-preferences').hidden=!nativeDetected;
 const previous=nativeCatalog.value;
 nativeCatalog.replaceChildren(new Option('Choose a shared channel',''));
 for(const source of result?.channels??[]){
  const key=sourceKey(source);
  const option=new Option(({twitch:'Twitch',kick:'Kick',youtube:'YouTube',tiktok:'TikTok'}[source.platform])+' · '+source.channel,key);
  nativeCatalog.add(option);
 }
 if(Array.from(nativeCatalog.options).some(o=>o.value===previous))nativeCatalog.value=previous;
 nativeCatalog.disabled=!result?.channels.length;
 nativeAdd.disabled=!nativeCatalog.value;
 nativeNotice.hidden=!result||result.channels.length>0;
 nativeNotice.textContent=result?.catalogEnabled?'No channels are shared.':'Enable “Show shared channel names in Overlay Kit” in Chatterino settings, or enter a channel manually.';
 if(!nativeDetected)pairNativeHtml.checked=false;
 syncHostedControls();
}
nativeCatalog.addEventListener('change',()=>{nativeAdd.disabled=!nativeCatalog.value;});
nativeAdd.addEventListener('click',()=>{
 const [platform,channel]=nativeCatalog.value.split(':');
 if((platform==='twitch'||platform==='kick'||platform==='youtube'||platform==='tiktok')&&channel)void commandLive('connect',{platform,channel});
});
window.addEventListener('focus',()=>{void refreshNativeCatalog();});
const nativePreference=input<HTMLSelectElement>('chat-provider');
const pairNativeHtml=input<HTMLInputElement>('pair-native-html');
nativePreference.value=readChatterinoEndpoint(location.hash)?'chatterino':providerPreference(new URLSearchParams(location.search).get('chatProvider'));
const providerLink=(link:string)=>{
 const url=new URL(link,location.href);
 const preference=providerPreference(nativePreference.value);
 if(preference==='auto')url.searchParams.delete('chatProvider');else url.searchParams.set('chatProvider',preference);
 return url.href;
};
nativePreference.addEventListener('change',()=>{
 const url=new URL(location.href);
 const preference=providerPreference(nativePreference.value);
 if(preference==='auto')url.searchParams.delete('chatProvider');else url.searchParams.set('chatProvider',preference);
 if(readChatterinoEndpoint(location.hash)){url.hash='';location.assign(url.href);return;}
 history.replaceState(null,'',url.href);
 pairNativeHtml.disabled=preference==='chatbus';
 for(const source of selectedHostedSources)hostedSession?.reconnect(source);
 refresh();
});
void getPreferredLiveCapability().then(async capability=>{
  liveCapabilityKnown=true;
  rewardCatalogMode=capability?.mode??'preview';
  localProfileCapability=capability?.mode==='local'&&location.hostname==='127.0.0.1';
  browserProfileCapability=capability?.mode==='browser';
  input('native-source-preferences').hidden=true;
  pairNativeHtml.disabled=nativePreference.value==='chatbus';
  syncProfilePanel();
  accountPanel.setMode(capability?.mode??'preview');
  const oauthResult=new URLSearchParams(location.search).get('oauth');
  if(capability?.mode==='local'&&(oauthResult==='connected'||oauthResult==='failed')){
    input('accounts-feedback').textContent=oauthResult==='connected'?'Account authorized.':'Account authorization did not complete.';
    if(!accountsDialog.open)accountsDialog.showModal();
    const url=new URL(location.href);url.searchParams.delete('oauth');history.replaceState(null,'',url.href);
  }
  if(accountsDialog.open)void accountPanel.refresh();
  if(!capability){
    liveStatus.textContent='Live Chatbus requires a local relay (pnpm live); this hosted editor supports previews.';
    setLiveToggle(false,false);
    refresh(undefined,true);
    return;
  }
  supportedLivePlatforms=capability.platforms;
  for(const option of Array.from(livePlatform.options))option.disabled=!supportedLivePlatforms.includes(option.value as ViewerPlatform);
  if(!supportedLivePlatforms.includes(livePlatform.value as ViewerPlatform))livePlatform.value=capability.platform;
  platformPicker.sync();
  if(capability.mode==='hosted'||capability.mode==='browser'){
    hostedLive=true;
    directBrowserLive=capability.mode==='browser';
    input('live-preview-control').hidden=!directBrowserLive;
    // Source membership is a configuration choice; preview is a separate opt-in.
    void refreshNativeCatalog();
    liveStatus.textContent=capability.mode==='browser'&&capability.nativeBridge?'Native Chatterino: select matching shared channels. Waiting for OBS events.':directBrowserLive?'Browser-direct Twitch and Kick. Shared Chatterino12 rooms support all four platforms; direct YouTube requires an API key.':'Twitch and Kick connect directly; YouTube and TikTok use the hosted relay.';

    const defaultChannel=normalizeViewerChannel(capability.channel,capability.platform);
    selectedHostedSources=restoreHostedViewerSources(
      storedHostedSources,
      selectedHostedChannel?{platform:selectedHostedPlatform,channel:selectedHostedChannel}:null,
      defaultChannel?{platform:capability.platform,channel:defaultChannel}:null,
      capability.platforms,
    );
    if(!capability.platforms.includes(selectedHostedPlatform))selectedHostedPlatform=capability.platform;
    const initial=selectedHostedSources.find(source=>source.platform===selectedHostedPlatform&&source.channel===selectedHostedChannel)
      ?? selectedHostedSources[0];
    if(initial){selectedHostedPlatform=initial.platform;selectedHostedChannel=initial.channel;}
    else selectedHostedChannel=null;
    livePlatform.value=selectedHostedPlatform;
    liveChannel.value=selectedHostedChannel??'';
    platformPicker.sync();
    renderSourceChips(selectedHostedSources);
    hostedSession=createPreferredSourceSession(capability,{
      onOpen:source=>editorRewards.open(source),
      beforeCredentialReconnect:source=>sendHostedSources(source),
      receive:(source,packet)=>{
        if(packet.type==='event')recordSampleAssets(packet.value);
        else if(packet.type==='signal')editorRewards.receive(source,packet.value);
        else{
          const status=packet.value;
          const detail=status.sources?.find(item=>item.platform===source.platform&&item.channel===source.channel)??status;
          editorRewards.connectionState(source,detail.state);
          sourceStatuses.set(sourceKey(source),detail);
          renderLive(status);
        }
        publishBrowserPreviewPacket(source,packet);
      },
      onRemove:source=>{editorRewards.remove(source);sourceStatuses.delete(sourceKey(source));},
    });
    refresh(undefined,true);
    syncPreviewSources();
    syncHostedControls();
    return;
  }

  try{
    const response=await fetch('/api/live/status');
    const packet=await response.json() as {status:WireLiveStatus};
    renderLive(packet.status);
    if(activeLiveSources.length===1){
      livePlatform.value=activeLiveSources[0]!.platform;
      liveChannel.value=activeLiveSources[0]!.channel;

    }
    syncLocalControls();
  }catch{
    liveStatus.textContent='Could not read Chatbus status.';
    syncLocalControls();
  }
  refresh(undefined,true);
  liveFeed=connectLiveSource(recordSampleAssets,status=>renderLive(status));
});
const FILE_KEY = 'myrqyry-overlay-kit-presets-v1';
const CURRENT_KEY = 'myrqyry-overlay-kit-settings-v1'; // Legacy workspace, read only
const CURRENT_SEPARATE_KEY = 'myrqyry-overlay-kit-independent-settings-v1';
const EDITOR_VIEW_KEY = 'myrqyry-overlay-kit-active-editor-v1';
function storedEditor(): OverlayEditorView {
  try { const saved=localStorage.getItem(EDITOR_VIEW_KEY);return saved==='chat'||saved==='avatars'||saved==='events'?saved:'wall'; }
  catch { return 'wall'; }
}
let selectedView: OverlayEditorView = storedEditor();
const editorButtons = {
  wall: input<HTMLButtonElement>('edit-wall'),
  chat: input<HTMLButtonElement>('edit-chat'),
  avatars: input<HTMLButtonElement>('edit-avatars'),
  events: input<HTMLButtonElement>('edit-events'),
};
const previewCards = {
  wall: input<HTMLElement>('wall-preview').closest<HTMLElement>('.preview-card'),
  chat: input<HTMLElement>('chat-preview').closest<HTMLElement>('.preview-card'),
  avatars: input<HTMLElement>('avatars-preview').closest<HTMLElement>('.preview-card'),
  events: input<HTMLElement>('events-preview').closest<HTMLElement>('.preview-card'),
};
const workspace = input<HTMLElement>('workspace');
const studio = input<HTMLElement>('studio');
const inspectorNavigation=mountInspectorNavigation(input('overlay-inspector'));
const showSettings = input<HTMLButtonElement>('show-settings');
const showPreview = input<HTMLButtonElement>('show-preview');
const previewGrid = input<HTMLElement>('preview-grid');
const compareButton = input<HTMLButtonElement>('compare-previews');
const presetsDialog=input<HTMLDialogElement>('presets-dialog');
const resetConfirmation=input<HTMLElement>('preset-reset-confirm');
const resetButton=input<HTMLButtonElement>('reset-defaults');
const viewNames:Record<OverlayEditorView,string>={wall:'Emote wall',chat:'Chat',avatars:'Avatars',events:'Events'};
const sourceLinkDialog=input<HTMLDialogElement>('source-link-dialog');
const manualSourceLink=input<HTMLInputElement>('manual-source-link');
const TAB_VIEWS=['wall','chat','avatars','events'] as const;
const PREVIEW_ENABLED_KEY='myrqyry-overlay-kit-preview-enabled-v1';
let persistedEnabled:string|null=null;
try{persistedEnabled=localStorage.getItem(PREVIEW_ENABLED_KEY);}
catch{/* Storage may be unavailable in OBS; use fresh defaults. */}
const enabledPreviews=restorePreviewEnabled(persistedEnabled);
const tabActions=createWorkspaceTabActions(editorButtons);
for(const view of TAB_VIEWS){
  const toggle=input<HTMLInputElement>('enable-'+view);
  toggle.checked=enabledPreviews[view];
  toggle.addEventListener('change',()=>{
    enabledPreviews[view]=toggle.checked;
    saveObject(PREVIEW_ENABLED_KEY,enabledPreviews);
    syncPreviewAvailability();
    refresh(view);
  });
}
const copyTimers=new Map<HTMLAnchorElement,ReturnType<typeof setTimeout>>();
for(const link of [linkWall,linkChat,linkAvatars,linkEvents]){
  const label=link.querySelector<HTMLElement>('.copy-label')!;
  const original=label.textContent!;
  link.addEventListener('click',async event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
    event.preventDefault();
    const url=link.href;
    try{
      if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      label.textContent='Copied';link.dataset.copied='true';
      const feedback=viewNames[link.dataset.view as OverlayEditorView]+' browser-source link copied.';
      input('source-copy-feedback').textContent=feedback;notify(feedback);
      clearTimeout(copyTimers.get(link));
      copyTimers.set(link,setTimeout(()=>{label.textContent=original;delete link.dataset.copied;copyTimers.delete(link);},1400));
    }catch{
      manualSourceLink.value=url;
      if(!sourceLinkDialog.open)sourceLinkDialog.showModal();
      manualSourceLink.focus();manualSourceLink.select();
    }
  });
}
const stageLinks={wall:linkWall,chat:linkChat,avatars:linkAvatars,events:linkEvents};
function makeStageURL(target?:StageTarget){
 const snapshot=createStageSnapshot(location.href,stageLayout.order.filter(view=>target||enabledPreviews[view]).map(view=>({view,url:stageLinks[view].href,region:stageLayout.regions[view],...(target?{enabled:enabledPreviews[view]}:{})})));
 const url=stageSnapshotURL(location.href,snapshot);
 return target?stageLiveURL(url,target,true):url;
}
function compatibleFastURL(target?:StageTarget){
 if(!localProfileCapability&&(!browserProfileCapability||target))return null;
 try{return fastStageURL(makeStageURL(target),localProfileCapability||'browser');}catch{return null;}
}
function syncFastStageOutput(){
 const button=input<HTMLButtonElement>('copy-fast-stage-url');
 button.hidden=!localProfileCapability&&!browserProfileCapability;
 button.disabled=!compatibleFastURL();
 button.title=button.disabled?'Fast output requires compatible relay or matching browser-direct rooms. Use Copy Stage URL.':'Copy the faster shared-document stage URL';
}
async function copyStageURL(target?:StageTarget,fast=false){
 let url:string;
 try{
  const standard=makeStageURL(target);
  if(fast){
   const candidate=fastStageURL(standard,localProfileCapability||(!target&&browserProfileCapability?'browser':false));
   if(!candidate)throw Error('Fast stage is unavailable for these sources. Use the standard stage URL.');
   url=candidate;
  }else url=standard;
 }catch(error){notify(error instanceof Error?error.message:'Could not create stage URL');return;}
 try{
  if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(url);
  const {width,height}=stageCanvasDimensions(stageLayout.format);
  notify((fast?'Fast stage URL copied':target?'Live layout URL copied':'Stage URL copied')+' · OBS size '+width+' × '+height+'.');
  input('source-copy-feedback').textContent='Stage browser-source link copied.';
 }catch{
  manualSourceLink.value=url;
  if(stageSyncDialog.open)stageSyncDialog.close();
  if(!sourceLinkDialog.open)sourceLinkDialog.showModal();
  manualSourceLink.focus();manualSourceLink.select();
 }
}
input<HTMLButtonElement>('copy-stage-url').addEventListener('click',()=>void copyStageURL());
input<HTMLButtonElement>('copy-fast-stage-url').addEventListener('click',()=>void copyStageURL(undefined,true));
// Both portable exporters use the same provider selection and explicit pairing policy.
async function portableSelection(){
 if(!liveCapabilityKnown)throw Error('Wait for the live-source check before downloading.');
 const sources=[...(hostedLive?selectedHostedSources:activeLiveSources)];
 const preference=providerPreference(nativePreference.value);
 const grants:{channel:string;endpoint:string}[]=[];
 if(nativeDetected&&pairNativeHtml.checked&&preference!=='chatbus'){
  const explicit=readChatterinoEndpoint(location.hash);
  const port=explicit?Number(new URL(explicit).port):5220;
  for(const source of sources){
   const endpoint=await discoverChatterino(source,true,fetch,port);
   if(endpoint)grants.push({channel:sourceKey(source),endpoint});
  }
  if(!grants.length)throw Error('No shared channels paired. Enable automatic discovery in Chatterino, or uncheck Pair downloaded HTML.');
 }
 return {sources,pairing:{provider:preference,grants}};
}
async function portableTemplate(name:string){
 const response=await fetch(new URL(name,location.href));
 if(!response.ok)throw Error('HTML export is unavailable in this build.');
 return response.text();
}
function downloadPortable(html:string,filename:string){
 const blob=new Blob([html],{type:'text/html;charset=utf-8'}),url=URL.createObjectURL(blob);
 const link=document.createElement('a');link.href=url;link.download=filename;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
for(const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-download-view]'))){
 button.addEventListener('click',async()=>{
  const view=button.dataset.downloadView as OverlayEditorView;
  button.disabled=true;
  input<HTMLButtonElement>('inspector-download-source').disabled=selectedView===view;
  try{
   const {sources,pairing}=await portableSelection();
   const query=createPortableQuery(view,writeOptions(resolvedPalette(current[view],view),view),sources,pairing);
   const html=renderPortableOverlay(await portableTemplate('portable-overlay.html'),view,query);
   downloadPortable(html,'overlay-kit-'+view+'.html');
   notify('Downloaded '+viewNames[view]+' HTML snapshot. Select it using OBS Browser Source → Local File.'+(pairing.grants.length?' Paired file: keep it private.':''));
  }catch(error){notify(error instanceof Error?error.message:'HTML download failed.');}
  finally{button.disabled=false;syncInspectorOutput();}
 });
}
const downloadStageButton=input<HTMLButtonElement>('download-stage-html');
const downloadFastStageButton=input<HTMLButtonElement>('download-fast-stage-html');
let downloadingStage=false;
async function downloadStage(fast=false){
 if(downloadingStage)return;
 downloadingStage=true;downloadStageButton.disabled=downloadFastStageButton.disabled=true;
 try{
  const layout=stageLayout,enabled=layout.order.filter(view=>enabledPreviews[view]);
  const appearance=Object.fromEntries(TAB_VIEWS.map(view=>[view,resolvedPalette(current[view],view)])) as Record<OverlayEditorView,OverlayOptions>;
  const {sources,pairing}=await portableSelection();
  const snapshot=createPortableStage(appearance,layout,enabled,sources,pairing);
  const html=renderPortableStage(await portableTemplate(fast?'portable-flat-stage.html':'portable-stage.html'),snapshot);
  downloadPortable(html,'overlay-kit-'+(fast?'fast-':'')+'stage-'+layout.format+'.html');
  const {width,height}=stageCanvasDimensions(layout.format);
  notify('Downloaded stage HTML snapshot. OBS Browser Source → Local File · '+width+' × '+height+'.'+(pairing.grants.length?' Paired file: keep it private.':''));
 }catch(error){notify(error instanceof Error?error.message:'Stage HTML download failed.');}
 finally{downloadingStage=false;downloadStageButton.disabled=downloadFastStageButton.disabled=!TAB_VIEWS.some(view=>enabledPreviews[view]);}
}
downloadStageButton.addEventListener('click',()=>void downloadStage());
downloadFastStageButton.addEventListener('click',()=>void downloadStage(true));
input<HTMLButtonElement>('open-presets').addEventListener('click',()=>{
  input('presets-title').textContent=viewNames[selectedView]+' presets';
  input('preset-feedback').textContent='';
  resetConfirmation.hidden=true;
  presetsDialog.showModal();
});
presetsDialog.addEventListener('close',()=>{resetConfirmation.hidden=true;});
input<HTMLButtonElement>('cancel-reset').addEventListener('click',()=>{
  resetConfirmation.hidden=true;resetButton.focus();
});
resetButton.addEventListener('click',()=>{
  input('preset-reset-warning').textContent='Reset '+viewNames[selectedView]+' current edits to defaults? Named presets and other overlays are kept.';
  resetConfirmation.hidden=false;
  input<HTMLButtonElement>('cancel-reset').focus();
});
let comparing = false;
let composite=false;
const custom: Record<OverlayEditorView, Map<string,OverlayOptions>> = {
  chat: new Map(), wall: new Map(), avatars: new Map(), events: new Map(),
};

function notify(message: string) { status.textContent = message; if(presetsDialog.open)input('preset-feedback').textContent=message; }
function loadObject(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as unknown; }
  catch { return null; }
}
function saveObject(key: string, data: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(data)); return true; }
  catch { notify('Browser settings storage is unavailable.'); return false; }
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
// Preserve old fifth-view edits before four-view state is rewritten. This
// one-time browser-local archive is not a game runtime module.
// The sibling project cannot silently read storage on another origin/port.
const oldSettings=loadObject(CURRENT_SEPARATE_KEY);
if(isObject(oldSettings)&&isObject(oldSettings.pusher)){
  try{
    const archiveKey='myrqyry-emote-pusher-extracted-v1';
    if(!localStorage.getItem(archiveKey)){
      const previous=loadObject(FILE_KEY);
      const prevPresets=isObject(previous)&&isObject(previous.presets)&&isObject(previous.presets.pusher)
        ?previous.presets.pusher:{};
      localStorage.setItem(archiveKey,JSON.stringify({
        version:1,settings:oldSettings.pusher,presets:prevPresets,
      }));
    }
  }catch{/* Do not block the remaining overlays if storage is unavailable. */}
}
const saved = loadObject(FILE_KEY);
if (isObject(saved) && saved.version === OPTIONS_VERSION && isObject(saved.presets)) {
  const presets = saved.presets;
  const separated = saved.format === 'per-overlay' && isObject(presets.chat) && isObject(presets.wall);
  for (const view of ['chat','wall','avatars','events'] as const) {
    const records = separated ? presets[view] : presets;
    if (!isObject(records)) continue;
    for (const [name,value] of Object.entries(records)) {
      if (!name || name.length > 40 || Object.hasOwn(PRESETS,name)) continue;
      try { custom[view].set(name, view === 'wall' && !separated
        ? migrateLegacyWall(value) : saved.paletteInheritance===1?normalizeOptions(value):migratePaletteInheritance(value)); }
      catch { /* invalid saved entry */ }
    }
  }
}
const restored = restoreSeparateSettings(
  loadObject(CURRENT_KEY), loadObject(CURRENT_SEPARATE_KEY), location.search, selectedView,
);
const current = {chat: restored.chat, wall: restored.wall, avatars: restored.avatars, events:restored.events};
if (restored.importedView) selectedView = restored.importedView;
let settings = current[selectedView];
const editHistories=Object.fromEntries(TAB_VIEWS.map(view=>[view,createEditorHistory(current[view])])) as Record<OverlayEditorView,ReturnType<typeof createEditorHistory<OverlayOptions>>>;
const lookHistory=createCoordinatedHistory(editHistories);
const undoEdit=input<HTMLButtonElement>('undo-edit'),redoEdit=input<HTMLButtonElement>('redo-edit');
function syncHistory(){
  const stageMode=composite&&arranging;
  const history=stageMode?stageHistory:editHistories[selectedView];
  for(const [button,direction,action,shortcut] of [
    [undoEdit,'Undo',history.undoLabel(),'Ctrl+Z'],
    [redoEdit,'Redo',history.redoLabel(),'Ctrl+Shift+Z'],
  ] as const){
    button.disabled=action===undefined;
    const label=action?direction+': '+action:direction+(stageMode?' last stage edit':' last overlay edit');
    button.title=label+' ('+shortcut+')';
    button.setAttribute('aria-label',label);
  }
  input('history-action').textContent=history.undoLabel()?'Last edit: '+history.undoLabel():'';
}
function recordEdit(label:string,group?:keyof OverlayOptions){
  editHistories[selectedView].record(settings,{label,group});
  syncHistory();
}
function navigateHistory(direction:'undo'|'redo'){
  if(composite&&arranging){
    cancelStageGesture();const layout=stageHistory[direction]();if(!layout)return false;
    stageLayout=layout;persistStage();applyStageFormat();renderStageArrangement();return true;
  }
  const next=editHistories[selectedView][direction]();
  if(!next)return false;
  cancelRangePreview(false);
  settings=next;
  presetSelect.value='custom-current';syncPresetActions();syncControls();persistCurrent();syncHistory();refresh(selectedView);
  return true;
}
undoEdit.addEventListener('click',()=>navigateHistory('undo'));
redoEdit.addEventListener('click',()=>navigateHistory('redo'));
document.addEventListener('keydown',event=>{
  if(!(event.ctrlKey||event.metaKey)||event.altKey||event.defaultPrevented)return;
  const target=event.target;
  if(target instanceof HTMLElement&&(target.closest('input,textarea,select,[contenteditable="true"],dialog[open]')))return;
  const key=event.key.toLowerCase();
  const direction=key==='z'?(event.shiftKey?'redo':'undo'):key==='y'?'redo':null;
  if(direction&&navigateHistory(direction))event.preventDefault();
});

// Dragging is preview-only until the native change event commits the value.
let transientView:OverlayEditorView|undefined;
const rangePreview=createFramePreview<{view:OverlayEditorView;settings:OverlayOptions}>(draft=>{
  if(transientView!==draft.view||!enabledPreviews[draft.view])return;
  const frame=previewFrames[draft.view];
  if(frame.dataset.previewReady==='true')frame.contentWindow?.postMessage({
    type:'overlay-kit-preview-settings',settings:resolvedPalette(draft.settings,draft.view),
  },location.origin);
});
function cancelRangePreview(restore=true){
  rangePreview.cancel();
  const view=transientView;transientView=undefined;
  if(restore&&view&&enabledPreviews[view]){
    const frame=previewFrames[view];
    if(frame.dataset.previewReady==='true')frame.contentWindow?.postMessage({
      type:'overlay-kit-preview-settings',settings:resolvedPalette(current[view],view),
    },location.origin);
  }
}

// A DialKit session is an audition only: publishing, presets and undo all use
// the same Studio settings transaction as the ordinary inspector controls.
let wallDialEpoch=0;
let wallDial:ReturnType<typeof import('./wall-motion-dial').mountWallMotionDial>|undefined;
let wallDialOpen=false;
const wallDialPanel=document.createElement('div');wallDialPanel.className='wall-motion-dial';wallDialPanel.hidden=true;
const wallDialHost=document.createElement('div');wallDialHost.id='wall-motion-dial-host';
const wallDialNote=document.createElement('small');wallDialNote.textContent='Preview only. Compare variations A and B (duplicate for more), then apply one to the Wall. Send a test emote to audition one-shot timing.';
const wallDialActions=document.createElement('div');wallDialActions.className='wall-motion-dial-actions';
const wallDialApply=document.createElement('button');wallDialApply.type='button';wallDialApply.textContent='Apply tuning';wallDialApply.id='wall-motion-dial-apply';wallDialApply.disabled=true;
const wallDialCancel=document.createElement('button');wallDialCancel.type='button';wallDialCancel.textContent='Discard tuning';wallDialCancel.id='wall-motion-dial-cancel';
const wallDialSample=document.createElement('button');wallDialSample.type='button';wallDialSample.textContent='Test emote';wallDialSample.id='wall-motion-dial-sample';wallDialSample.disabled=true;
wallDialActions.append(wallDialSample,wallDialApply,wallDialCancel);wallDialPanel.append(wallDialNote,wallDialActions,wallDialHost);
const wallDialButton=document.createElement('button');wallDialButton.type='button';wallDialButton.id='wall-motion-dial-open';wallDialButton.textContent='Tune and compare motion';wallDialButton.setAttribute('aria-expanded','false');wallDialPanel.id='wall-motion-dial';wallDialButton.setAttribute('aria-controls',wallDialPanel.id);
function closeWallDial(restore=true){
  if(!wallDialOpen)return;
  wallDialOpen=false;++wallDialEpoch;wallDial?.destroy();wallDial=undefined;
  wallDialHost.replaceChildren();wallDialPanel.hidden=true;wallDialApply.disabled=true;wallDialSample.disabled=true;
  wallDialButton.disabled=false;wallDialButton.textContent='Tune and compare motion';wallDialButton.setAttribute('aria-expanded','false');
  if(transientView==='wall')cancelRangePreview(restore);
}
wallDialButton.addEventListener('click',async()=>{
  if(wallDialOpen){closeWallDial();return;}
  if(selectedView!=='wall'||!enabledPreviews.wall||wall.dataset.previewReady!=='true'){
    notify('Enable a ready Wall preview before tuning motion.');return;
  }
  cancelRangePreview();wallDialOpen=true;const epoch=++wallDialEpoch;
  wallDialPanel.hidden=false;wallDialButton.disabled=true;wallDialButton.textContent='Close motion tuner';wallDialButton.setAttribute('aria-expanded','true');
  const base=settings;
  try{
    const {mountWallMotionDial}=await import('./wall-motion-dial');
    if(!wallDialOpen||epoch!==wallDialEpoch||selectedView!=='wall')return;
    wallDial=mountWallMotionDial(wallDialHost,base,(draft,changed)=>{
      if(!wallDialOpen||epoch!==wallDialEpoch)return;
      wallDialApply.disabled=!changed;
      transientView='wall';rangePreview.queue({view:'wall',settings:draft});
    });
    wallDialButton.disabled=false;wallDialSample.disabled=false;
  }catch(error){
    if(epoch===wallDialEpoch){closeWallDial();notify('Motion tuner could not load: '+(error instanceof Error?error.message:String(error)));}
  }
});
wallDialCancel.addEventListener('click',()=>closeWallDial());
wallDialSample.addEventListener('click',()=>{
  if(!wallDial||selectedView!=='wall'||!enabledPreviews.wall||wall.dataset.previewReady!=='true')return;
  // postMessage order matters: one-shot entrances use settings at admission.
  rangePreview.cancel();transientView='wall';
  wall.contentWindow?.postMessage({type:'overlay-kit-preview-settings',settings:resolvedPalette(wallDial.getDraft(),'wall')},location.origin);
  const message=sampleMessage(sequence++,sampleAssets.profiles());message.sourceId='preview:simulator';
  wall.contentWindow?.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);
  notify('Synthetic emote sent to the Wall preview only.');
});
wallDialApply.addEventListener('click',()=>{
  if(!wallDial||selectedView!=='wall'||wallDialApply.disabled)return;
  const draft=wallDial.getDraft();closeWallDial(false);settings=draft;
  presetSelect.value='custom-current';syncPresetActions();syncControls();recordEdit('Wall motion tuning');persistCurrent();refresh('wall');
  notify('Wall motion tuning applied. Save a preset to keep this variation.');
});

// Profile attachment is explicitly session-scoped. Reloading the editor
// cannot silently overwrite a live profile using older localStorage state.
const browserProfileAdapter=createBrowserProfileAdapter(),relayProfileAdapter=createRelayProfileAdapter();
const profileSession=createEditorProfileSession(()=>browserProfileCapability?browserProfileAdapter:localProfileCapability?relayProfileAdapter:undefined,syncProfilePanel);
const profilePanel=input<HTMLDetailsElement>('source-profiles-panel');
const profileNameInput=input<HTMLInputElement>('source-profile-name');
const profilePublish=input<HTMLButtonElement>('source-profile-publish');
const profileStop=input<HTMLButtonElement>('source-profile-stop');
const profileLink=input<HTMLAnchorElement>('source-profile-url');
const profileCopy=input<HTMLButtonElement>('source-profile-copy');
const profileStatus=input('source-profile-status');
const browserProfileControls=input('browser-profile-controls'),browserProfileList=input<HTMLSelectElement>('browser-profile-list');
const browserProfileResume=input<HTMLButtonElement>('browser-profile-resume'),browserProfileDelete=input<HTMLButtonElement>('browser-profile-delete');
let displayedBrowserProfiles:SourceProfile[]=[];
function syncBrowserProfileControls(entry:EditorProfileState){
 browserProfileControls.hidden=!browserProfileCapability;
 if(!browserProfileCapability)return;
 try{displayedBrowserProfiles=profileSession.list(selectedView);}catch{displayedBrowserProfiles=[];}
 const chosen=browserProfileList.value;
 browserProfileList.replaceChildren(new Option('Choose a saved profile',''),...displayedBrowserProfiles.map(profile=>new Option(profile.name,profile.name)));
 browserProfileList.value=displayedBrowserProfiles.some(p=>p.name===chosen)?chosen:'';
 const busy=!!entry?.attached||!!entry?.busy;
 browserProfileList.disabled=busy;
 browserProfileResume.disabled=browserProfileDelete.disabled=busy||!browserProfileList.value;
 // Existing profiles can only be resumed explicitly, never overwritten by Publish.
 if(displayedBrowserProfiles.some(p=>p.name===profileNameInput.value))profilePublish.disabled=true;
}
browserProfileList.addEventListener('change',()=>{
 browserProfileResume.disabled=browserProfileDelete.disabled=!browserProfileList.value;
});
browserProfileResume.addEventListener('click',()=>{
 const view=selectedView,name=browserProfileList.value;
 if(!browserProfileCapability||!profileKey(view,name))return;
 try{
  const saved=profileSession.resume(view,name);
  if(!saved)return;
  cancelRangePreview(false);
  settings=readOptions(saved.query,view);
  presetSelect.value='custom-current';syncPresetActions();syncControls();recordEdit('Load profile');persistCurrent();refresh(view);syncProfilePanel();
  notify('Loaded saved profile and resumed syncing.');
 }catch(error){notify(error instanceof Error?error.message:'Could not load profile');syncProfilePanel();}
});
browserProfileDelete.addEventListener('click',()=>{
 const view=selectedView,entry=profileSession.state(view),saved=displayedBrowserProfiles.find(p=>p.name===browserProfileList.value);
 if(!browserProfileCapability||entry?.attached||entry?.busy||!saved)return;
 if(!window.confirm('Delete saved '+saved.name+' profile? Open overlays keep their last appearance; new sources use their URL snapshot.'))return;
 try{
  profileSession.remove(saved);
  notify('Deleted saved profile.');
 }catch(error){notify(error instanceof Error?error.message:'Could not delete profile');}
 syncProfilePanel();
});
window.addEventListener('storage',event=>{
 if(browserProfileCapability&&(event.key===null||event.key.startsWith(BROWSER_PROFILE_PREFIX)))syncProfilePanel();
});
function syncProfilePanel(){
  syncStageSyncPanel();
  profilePanel.hidden=!localProfileCapability&&!browserProfileCapability;
  input('source-profile-help').textContent=browserProfileCapability?'Sync committed appearance edits within this browser profile. The copied URL includes a snapshot for other browsers (including a separate OBS profile), but those do not receive live edits.':'Publish a named profile to the local host. Committed appearance edits update its sources without a reload.';
  const entry=profileSession.state(selectedView);
  const attached=entry.attached;
  profileNameInput.value=entry.name;
  profileNameInput.disabled=attached||!!entry?.busy;
  profilePublish.disabled=attached||!!entry?.busy||!profileKey(selectedView,profileNameInput.value);
  profileStop.disabled=!attached;
  const link=profileSession.link(selectedView,selectedHostedSources);
  profileCopy.disabled=!link;
  profileLink.hidden=!link;
  if(link){const native=readChatterinoEndpoint(location.hash);profileLink.href=native?providerLink(link)+'#chatterino='+encodeURIComponent(native):providerLink(link);}
  else profileLink.removeAttribute('href');
  profileStatus.textContent=entry?.error?entry.error:entry?.busy?'Saving profile…':attached?'Syncing committed edits · '+entry.name+(browserProfileCapability?' (this browser profile)':''):entry.saved?'Saved · not syncing' :'Not attached';
  syncBrowserProfileControls(entry);
}
function queueProfile(view:OverlayEditorView,value:OverlayOptions){
  if(!profileSession.state(view).attached)return;
  profileSession.commit(view,writeOptions(resolvedPalette(value,view),view));
}
profileNameInput.addEventListener('input',()=>profileSession.rename(selectedView,profileNameInput.value));
profilePublish.addEventListener('click',()=>{
  profileSession.publish(selectedView,profileNameInput.value,writeOptions(resolvedPalette(settings,selectedView),selectedView));
});
profileStop.addEventListener('click',()=>profileSession.stop(selectedView));
profileCopy.addEventListener('click',async()=>{
  const link=profileSession.link(selectedView,selectedHostedSources);if(!link)return;
  const target=new URL(providerLink(link),location.href);const native=readChatterinoEndpoint(location.hash);if(native)target.hash='chatterino='+encodeURIComponent(native);
  const url=target.href;
  try{await navigator.clipboard.writeText(url);notify('Stable source profile link copied.');}
  catch{notify('Clipboard unavailable. Open or copy the stable source link directly.');}
});

const persistCurrent = () => {
  current[selectedView] = settings;
  queueProfile(selectedView,settings);
  return saveObject(CURRENT_SEPARATE_KEY, {version:OPTIONS_VERSION,paletteInheritance:1,chat:current.chat,wall:current.wall,avatars:current.avatars,events:current.events});
};
// Persist legacy migration without ever overwriting the legacy source.
if (persistCurrent() && restored.importedFromUrl) {
  const url = new URL(location.href);
  url.search = restored.remainingSearch;
  history.replaceState(history.state, '', url);
}
const auditionAudio=createEventChimes(),auditionSpeech=createEventSpeech();
function updateSpeechVoices(select:HTMLSelectElement,value:string){
 const options=[{value:'',label:'Automatic local voice'},...localSpeechVoices().map(v=>({value:v.voiceURI,label:v.name+' ('+v.lang+')'}))];
 if(value&&!options.some(o=>o.value===value))options.push({value,label:'Unavailable on this device: '+value});
 select.replaceChildren(...options.map(o=>{const el=document.createElement('option');el.value=o.value;el.textContent=o.label;return el;}));
 select.value=value;
}
const controls = new Map<keyof OverlayOptions, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>();
let fontPicker:ReturnType<typeof createGoogleFontPicker>|null=null;
let overridesEditor:ReturnType<typeof createEventOverridesEditor>|null=null;
const sections = new Map<string, HTMLDetailsElement>();
const DISCLOSURES_KEY='myrqyry-overlay-kit-workspace-disclosures-v1';
const disclosures=createWorkspaceDisclosures(()=>loadObject(DISCLOSURES_KEY),value=>{
  try{localStorage.setItem(DISCLOSURES_KEY,JSON.stringify(value));}catch{/* Workspace preferences are optional. */}
});
for(const id of ['source-profiles-panel','event-history-deck','stage-cue-advanced']){
  disclosures.register('utility:'+id,input<HTMLDetailsElement>(id));
}
const simulatorDisclosure=document.querySelector<HTMLDetailsElement>('details.preview-simulator');
if(simulatorDisclosure)disclosures.register('utility:preview-simulator',simulatorDisclosure);
const labels = new Map<string, HTMLElement>();
const cueRows=new Map<keyof OverlayOptions,HTMLElement>();
const ruleDiagnostics=new Map<keyof OverlayOptions,()=>void>();
const rulePreviewStops=new Map<keyof OverlayOptions,()=>void>();

function format(def: OptionDefinition, value: string | boolean | number) {
  if(def.key==='usernameSize' && Number(value)===0)return 'Match';
  if((def.key==='wallMaxPerMessage'||def.key==='wallMaxDuplicates')&&Number(value)===0)return 'Unlimited';
  if(def.kind==='overrides'||def.kind==='trigger-rules'||def.kind==='event-templates')return '';
  return def.kind === 'toggle' || def.kind === 'user-list' ? '' : String(value) + (def.unit ?? '');
}
for (const def of OPTION_DEFINITIONS) {
  let section = sections.get(def.section);
  if (!section) {
    section = document.createElement('details');
    section.className = 'option-section';
    const [scope, title = scope] = def.section.split(' • ');
    section.dataset.scope = scope.toLowerCase();
    const sectionVisual=sectionCue(def.section);
    section.dataset.cueTone=sectionVisual.tone;
    section.open = sections.size === 0 || def.section === 'Chat • Typography' || def.section === 'Chat • Badges' || def.section === 'Wall • Movement';
    disclosures.register('section:'+def.section,section);
    const summary = document.createElement('summary');
    const summaryMarker = document.createElement('span');
    summaryMarker.className = 'option-section-marker';
    summaryMarker.dataset.mingcute=sectionVisual.icon;
    summaryMarker.setAttribute('aria-hidden','true');
    const summaryTitle = document.createElement('span');
    summaryTitle.className = 'option-section-title';
    summaryTitle.textContent = title;
    summary.append(summaryMarker, summaryTitle);
    section.append(summary);
    groups.append(section);
    sections.set(def.section, section);
  }
  const row = document.createElement(def.key==='motion'||def.key==='wallShockwaveStrength'||def.kind==='font'||def.kind==='overrides'||def.kind==='trigger-rules'||def.kind==='event-templates'?'div':'label');
  row.className = 'option-row';
  row.dataset.optionKey = def.key;
  row.dataset.searchText = (def.section + ' ' + def.label + ' ' + def.hint).toLowerCase();
  const heading = document.createElement('span');
  heading.className = 'option-heading';
  const headingLabel=document.createElement('span');
  headingLabel.className='option-heading-label';
  headingLabel.textContent = def.label;
  const visual=optionCue(def.key);
  if(visual){
    row.dataset.cueTone=visual.tone;
    const mark=document.createElement('span');
    mark.className='option-cue-icon';
    mark.dataset.mingcute=visual.icon;
    mark.setAttribute('aria-hidden','true');
    heading.append(mark);
    cueRows.set(def.key,row);
  }
  heading.append(headingLabel);
  const help = document.createElement('span');
  help.className = 'option-help-trigger';
  help.tabIndex = 0;
  help.setAttribute('role', 'note');
  help.setAttribute('aria-label', 'About ' + def.label);
  help.textContent = 'ⓘ';
  const tooltip = document.createElement('span');
  tooltip.className = 'option-help-tooltip';
  tooltip.id = 'opt-hint-' + def.key;
  tooltip.setAttribute('role', 'tooltip');
  tooltip.textContent = def.hint;
  help.append(tooltip);
  // The row is a wrapping label. Clicking help must never toggle the setting.
  help.addEventListener('click', event => event.preventDefault());
  heading.append(help);
  const output = document.createElement('output');
  output.className = 'option-value';
  // Only sliders need a separate numeric readout; other controls show their own state.
  if(def.kind==='range'){labels.set(def.key,output);heading.append(output);}
  row.append(heading);
  let control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  if(def.kind==='overrides'){
    const hidden=document.createElement('input');
    hidden.type='hidden';
    control=hidden;
  } else if(def.kind==='font'){
    fontPicker=createGoogleFontPicker(value=>{
      settings=normalizeOptions({...settings,googleFont:value});
      presetSelect.value='custom-current';syncPresetActions();
      syncControls();
      recordEdit(def.label);persistCurrent();
      refresh(selectedView);
    });
    control=fontPicker.input;
  } else if(def.kind==='speech-voice'){
    const select=document.createElement('select');updateSpeechVoices(select,settings.eventSpeechVoice);control=select;
  } else if (def.kind === 'select') {
    const select = document.createElement('select');
    for (const choice of def.choices ?? []) {
      const opt = document.createElement('option');
      opt.value = choice.value;
      opt.textContent = choice.label;
      select.append(opt);
    }
    control = select;
  } else if(def.kind==='trigger-rules'||def.kind==='event-templates'){
    const field=document.createElement('textarea');
    field.rows=6;field.maxLength=def.kind==='event-templates'?4096:2500;field.spellcheck=false;
    field.className='trigger-rules-input';
    field.placeholder=def.kind==='event-templates'?starterEventTemplates():'!hype -> confetti @mods 6s\nraid -> spotlight 8s';
    control=field;
  } else {
    const field = document.createElement('input');
    field.type = def.kind === 'toggle' ? 'checkbox' : def.kind === 'user-list' ? 'text' : 'range';
    if (def.kind === 'range') {
      field.min = String(def.min);
      field.max = String(def.max);
      field.step = String(def.step ?? 1);
    } else if(def.kind==='user-list') {
      field.maxLength=1024;
      field.autocomplete='off';
      field.spellcheck=false;
    }
    control = field;
  }
  control.id = 'opt-' + def.key;
  control.setAttribute('aria-label', def.label);
  control.setAttribute('aria-describedby', tooltip.id);
  row.classList.toggle('toggle-option', def.kind === 'toggle');
  if(def.kind==='font')row.append(fontPicker!.element);
  else row.append(control);
  section.append(row);
  controls.set(def.key, control);
  if(def.key==='motion'){
    const picker=recipePicker('wall-motion-recipe',WALL_MOTION_RECIPES,recipe=>{
      cancelRangePreview();
      settings=applyWallMotionRecipe(settings,recipe);
      presetSelect.value='custom-current';syncPresetActions();
      syncControls();recordEdit('Motion recipe: '+recipe.name);persistCurrent();refresh(selectedView);
    });
    picker.querySelector('select')!.setAttribute('aria-label','Motion recipe');
    picker.querySelector('button')!.textContent='Apply motion recipe';
    const hint=document.createElement('small');hint.textContent='Replaces motion, entrance and exit; disables interactive field. Keeps artwork, capacity and lifetime.';
    row.append(picker,hint,wallDialButton,wallDialPanel);
  }

  if(def.key==='wallShockwaveStrength'){
    const button=document.createElement('button');button.type='button';button.id='wall-shockwave-test';button.textContent='Test raid shockwave';
    button.addEventListener('click',()=>{
      if(selectedView!=='wall'||!enabledPreviews.wall||wall.dataset.previewReady!=='true'){notify('Enable a ready Wall preview first.');return;}
      wall.contentWindow?.postMessage({type:'overlay-kit-wall-shockwave-preview',signal:sampleSocialSignal(sequence++,'raid')},location.origin);
      notify('Synthetic raid sent to Wall preview only.');
    });row.append(button);
  }
  if(def.kind==='overrides'){
    overridesEditor=createEventOverridesEditor(value=>{
      settings=normalizeOptions({...settings,eventOverrides:value});
      presetSelect.value='custom-current';
      syncPresetActions();
      syncControls();
      recordEdit(def.label);persistCurrent();
      refresh(selectedView);
    },override=>{
      if(!enabledPreviews.events||events.dataset.previewReady!=='true'){notify('Enable a ready Events preview to test this override.');return;}
      const signal=sampleSocialSignal(sequence++,override.kind,override.tier);
      if(override.kind==='cheer')signal.measurements={bits:Math.max(override.minCount??150,settings.eventMinCheerBits)};
      if(override.kind==='raid')signal.measurements={count:Math.max(override.minCount??42,settings.eventMinRaidViewers)};
      if(override.kind==='gift-subscription')signal.measurements={count:Math.max(override.minCount??3,settings.eventMinGiftCount)};
      if(override.kind==='donation'&&override.minCount!==undefined){
        signal.source.platform='kick';if(signal.actor)signal.actor.platform='kick';
        signal.kickGift={amount:Math.max(1,override.minCount),name:'Preview gift'};delete signal.measurements;
      }
      const enabled=override.kind==='subscription'||override.kind==='gift-subscription'?settings.eventSubs:override.kind==='raid'?settings.eventRaids:override.kind==='follow'?settings.eventFollows:override.kind==='cheer'||override.kind==='donation'?settings.eventCheers:override.kind==='shoutout'?settings.eventShoutouts:override.kind==='ad-break'?settings.eventAdBreaks:override.kind==='reward-redemption'?settings.eventRewards:true;
      if(!enabled){notify('Enable this alert type in Events Triggers first.');return;}
      events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal,replace:true},location.origin);
      notify('Synthetic override test sent only to the Events preview. Matching rule precedence still applies.');
    });
    row.append(recipePicker('event-override-recipe',EVENT_OVERRIDE_PRESETS,recipe=>{
      control.value=serializeEventOverrides(recipe.overrides);control.dispatchEvent(new Event('change',{bubbles:true}));
    }),overridesEditor.element);
  }
  const commit = () => {
    cancelRangePreview(false);
    const raw = control instanceof HTMLInputElement && control.type === 'checkbox'
      ? control.checked : control.value;
    if(def.kind==='trigger-rules'&&parseTriggerRules(raw,def.key==='chatTriggerRules'?'chat':'wall').errors.length){ruleDiagnostics.get(def.key)?.();return;}
    settings = normalizeOptions({ ...settings, [def.key]: raw });
    presetSelect.value='custom-current';
    syncPresetActions();
    syncControls();
    recordEdit(def.label,def.kind==='range'?def.key:undefined);persistCurrent();
    refresh(selectedView);
  };
  if(def.kind==='trigger-rules'){
    const target=def.key==='chatTriggerRules'?'chat':'wall';
    const rulesField=control as HTMLTextAreaElement;
    const actions=document.createElement('div');actions.className='trigger-rules-actions';
    const report=document.createElement('small');report.className='trigger-rules-report';
    const builder=document.createElement('details');builder.className='inspector-rule-builder';
    disclosures.register('builder:'+target,builder);
    const summary=document.createElement('summary');summary.textContent='Visual rule builder';builder.append(summary);
    const sendAudition=(owner:string,action:'play'|'stop',line?:string,argument?:string)=>{
      const frame=previewFrames[target];
      if(!enabledPreviews[target]||frame.dataset.previewReady!=='true'){
        if(action==='play')notify('Enable the '+target+' preview before testing a command.');
        return false;
      }
      frame.contentWindow?.postMessage({type:'overlay-kit-trigger-audition',owner,action,line,argument},location.origin);
      if(action==='play')setMobilePanel('preview');
      return true;
    };
    const visual=createVisualTriggerEditor(rulesField,()=>{},()=>resolvedPalette(current[target],target),{view:target,prefix:target+'-rule-',onApply:()=>rulesField.dispatchEvent(new Event('change',{bubbles:true})),audition:(action,line,argument)=>sendAudition('visual-builder',action,line,argument)});
    builder.append(visual.element);builder.addEventListener('toggle',()=>{if(!builder.open)visual.stopPreview();});
    const commandTester=createCommandTester(target,(action,line,argument)=>sendAudition('command-tester',action,line,argument));
    const stopRulePreviews=()=>{visual.stopPreview();commandTester.stopPreview();};
    rulePreviewStops.set(def.key,stopRulePreviews);
    section.addEventListener('toggle',()=>{if(!section!.open)stopRulePreviews();});
    const updateReport=()=>{
      const parsed=parseTriggerRules(rulesField.value,target);
      visual.syncIfChanged();
      commandTester.sync(rulesField.value);
      report.textContent=parsed.errors.length?'Draft not saved · '+parsed.errors.join(' · '):parsed.rules.length+' active rules';
      report.dataset.invalid=String(parsed.errors.length>0);
    };
    const load=document.createElement('button');load.type='button';load.textContent='Load examples';
    load.addEventListener('click',()=>{
      rulesField.value=starterTriggerRules(target);
      rulesField.dispatchEvent(new Event('change',{bubbles:true}));
      updateReport();
    });
    actions.append(load);
    const testEvent=document.createElement('button');testEvent.type='button';testEvent.textContent='Test channel event';
    testEvent.addEventListener('click',()=>{
      const rule=parseTriggerRules(String(settings[def.key]),target).rules.find(rule=>rule.kind==='event');
      if(!rule){notify('Add or load an event trigger rule first.');return;}
      if(!enabledPreviews[target]){notify('Enable the '+target+' preview to test its rules.');return;}
      previewFrames[target].contentWindow?.postMessage({type:'overlay-kit-trigger-preview',kind:'event',key:rule.key==='chorus'?'chorus:'+rule.minCount:rule.key},location.origin);
      notify('Synthetic event sent only to the '+target+' preview.');
    });
    actions.append(testEvent);
    const picker=document.createElement('div');picker.className='reward-trigger-picker trigger-rules-actions';
    const rewards=document.createElement('select');rewards.id='reward-picker-'+target;rewards.setAttribute('aria-label','Channel reward');
    const effect=document.createElement('select');effect.id='reward-effect-'+target;effect.setAttribute('aria-label','Reward effect');
    for(const value of rewardTriggerEffects(target)){const opt=document.createElement('option');opt.value=value;opt.textContent=value;effect.append(opt);}
    const reload=document.createElement('button');reload.type='button';reload.textContent='Load rewards';reload.id='reward-load-'+target;
    const add=document.createElement('button');add.type='button';add.textContent='Add reward trigger';add.id='reward-add-'+target;add.disabled=true;
    const feedback=document.createElement('small');feedback.className='trigger-rules-report';feedback.setAttribute('role','status');
    const empty=()=>{rewards.replaceChildren();const opt=document.createElement('option');opt.value='';opt.textContent='Choose a reward';rewards.append(opt);add.disabled=true;};
    empty();
    rewards.addEventListener('change',()=>{add.disabled=!rewards.value;});
    reload.addEventListener('click',async()=>{
      reload.disabled=true;empty();feedback.textContent='Reading authorized and observed rewards…';
      try{
        const items=await editorRewards.load(rewardCatalogMode);
        for(const value of items.slice(0,200)){
          if(!value||typeof value!=='object')continue;
          const item=value as {id?:unknown;title?:unknown;channel?:unknown;platform?:unknown;cost?:unknown;bitsCost?:unknown;kind?:unknown;paused?:unknown;outOfStock?:unknown;enabled?:unknown};
          if(typeof item?.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(item.id)||typeof item.title!=='string')continue;
          const opt=document.createElement('option');opt.value=item.id;opt.textContent=(item.platform==='kick'?'Kick (observed) · ':'Twitch · ')+(typeof item.channel==='string'?item.channel.slice(0,64)+' · ':'')+item.title.slice(0,100)+(item.kind==='custom-power-up'?' · Power-up'+(Number.isSafeInteger(item.bitsCost)?' ('+item.bitsCost+' Bits)':''):Number.isSafeInteger(item.cost)?' ('+item.cost+' points)':'')+(item.enabled===false?' · disabled':'')+(item.paused===true?' · paused':'')+(item.outOfStock===true?' · out of stock':'');
          rewards.append(opt);
        }
        feedback.textContent=rewards.options.length>1?'Choose a reward and an effect. Kick entries are observed redemptions, not a complete reward catalog.':rewardCatalogMode==='browser'||rewardCatalogMode==='hosted'?'No rewards available yet. Connect your authorized Twitch channel or keep a Kick source connected until a reward with an ID is redeemed.':'No rewards available. Connect an authorized Twitch channel or wait for a Kick reward with an ID to be redeemed.';
      }catch{feedback.textContent='Reward catalog unavailable. Exact reward IDs still work in the rule editor.';}
      finally{reload.disabled=false;}
    });
    add.addEventListener('click',()=>{
      if((rewardCatalogMode==='browser'||rewardCatalogMode==='hosted')&&!editorRewards.observed().some(item=>item.id===rewards.value)){empty();feedback.textContent='That reward is no longer available. Load rewards again.';return;}
      const next=appendRewardRule(rulesField.value,rewards.value,effect.value as TriggerEffect,target);
      if(next===null){feedback.textContent='Rule already exists, is invalid, or the rule limit is reached.';return;}
      rulesField.value=next;rulesField.dispatchEvent(new Event('change',{bubbles:true}));feedback.textContent='Reward trigger added. Use Test channel event to preview the first event rule.';
    });
    picker.append(reload,rewards,effect,add,feedback);
    row.append(recipePicker(target+'-trigger-recipe',TRIGGER_RULE_PRESETS.filter(p=>p.view===target),recipe=>{
      rulesField.value=recipe.rules;rulesField.dispatchEvent(new Event('change',{bubbles:true}));
    }),actions,commandTester.element,picker,report,builder);
    rulesField.addEventListener('input',updateReport);
    rulesField.addEventListener('change',updateReport);
    ruleDiagnostics.set(def.key,updateReport);
    updateReport();
  }
  if(def.kind==='event-templates'){
    const field=control as HTMLTextAreaElement;
    const actions=document.createElement('div');actions.className='trigger-rules-actions';
    const report=document.createElement('small');report.className='trigger-rules-report';
    const updateReport=()=>{
      const parsed=parseEventTemplates(field.value);
      report.textContent=parsed.rules.length+' active templates'+(parsed.errors.length?' · '+parsed.errors.length+' invalid (ignored)':'');
      report.dataset.invalid=String(parsed.errors.length>0);
    };
    const load=document.createElement('button');load.type='button';load.textContent='Load examples';
    load.addEventListener('click',()=>{field.value=starterEventTemplates();field.dispatchEvent(new Event('change',{bubbles:true}));});
    actions.append(load);row.append(recipePicker('event-template-recipe',EVENT_TEMPLATE_PRESETS,recipe=>{
      field.value=recipe.templates;field.dispatchEvent(new Event('change',{bubbles:true}));
    }),actions,report);field.addEventListener('input',updateReport);
    ruleDiagnostics.set(def.key,updateReport);updateReport();
  }
  if(def.key==='eventSpeechVoice'){
    const actions=document.createElement('div');actions.className='trigger-rules-actions';
    const play=document.createElement('button');play.id='event-speech-audition';play.type='button';play.textContent='Test local voice';
    const status=document.createElement('small');status.id='event-speech-status';status.setAttribute('role','status');
    play.addEventListener('click',()=>{
      auditionAudio.stop();
      status.textContent=auditionSpeech.speak('This is a local alert speech test.',{voice:settings.eventSpeechVoice,locale:settings.eventLocale,rate:settings.eventSpeechRate,volume:settings.eventVolume})?'Speech requested':'Local voice unavailable, busy, or muted';
    });
    actions.append(play);row.append(actions,status);
  }
  if(def.key==='eventSound'){
    const actions=document.createElement('div');actions.className='trigger-rules-actions';
    const kind=document.createElement('select');kind.id='event-audition-kind';kind.setAttribute('aria-label','Audition event type');
    for(const value of ALERT_KINDS){const option=document.createElement('option');option.value=value;option.textContent=value.replace(/-/g,' ');kind.append(option);}
    const tier=document.createElement('input');tier.type='text';tier.maxLength=32;tier.placeholder='Tier (optional)';tier.setAttribute('aria-label','Audition tier');
    const play=document.createElement('button');play.id='event-audition';play.type='button';play.textContent='Audition';
    const status=document.createElement('small');status.setAttribute('role','status');status.id='event-audition-status';
    let request=0;
    play.addEventListener('click',()=>{
      auditionSpeech.stop();
      const current=++request,eventKind=kind.value as AlertKind;
      const visual=resolveEventVisual({...EVENT_VISUAL_DEFAULT,sound:settings.eventSound},parseEventOverrides(settings.eventOverrides),eventKind,tier.value);
      status.textContent='Testing chime…';
      void auditionAudio.audition(resolveChime(visual.sound,eventKind),settings.eventVolume,eventKind==='subscription'||eventKind==='gift-subscription'?tier.value.trim():undefined).then(result=>{
        if(current!==request)return;
        status.textContent=result==='played'?'Chime played':result==='muted'?'Muted by sound or volume setting':result==='blocked'?'Browser blocked audio; try again after interacting':'Audio unavailable';
      });
    });
    actions.append(kind,tier,play);row.append(actions,status);
  }
  if(def.kind!=='font')control.addEventListener('change', commit);
  if (def.kind === 'range') {
    control.addEventListener('input', () => {
      closeWallDial();
      output.textContent = format(def, control.value);
      syncRangeVisual(control as HTMLInputElement);
      if(isLiveRangePreview(def.key)&&enabledPreviews[selectedView]){
        transientView=selectedView;
        rangePreview.queue({view:selectedView,settings:normalizeOptions({...settings,[def.key]:control.value})});
      }
    });
    const cancel=()=>{
      if(transientView!==selectedView)return;
      cancelRangePreview();
      control.value=String(settings[def.key]);
      output.textContent=format(def,control.value);
      syncRangeVisual(control as HTMLInputElement);
    };
    control.addEventListener('pointercancel',cancel);
    control.addEventListener('blur',cancel);
  }
}
hydrateMingcuteIcons(groups);

function syncRangeVisual(control:HTMLInputElement):void {
  if(control.type!=='range')return;
  const min=Number(control.min||0);const max=Number(control.max||100);const value=Number(control.value);
  const progress=max>min?Math.max(0,Math.min(100,(value-min)/(max-min)*100)):0;
  control.style.setProperty('--range-progress',progress.toFixed(2)+'%');
}
function syncControls() {
  closeWallDial();
  for (const def of OPTION_DEFINITIONS) {
    const control = controls.get(def.key)!;
    const value = settings[def.key];
    const cueRow=cueRows.get(def.key);
    if(cueRow)cueRow.dataset.cueEnabled=String(Boolean(value));
    if (control instanceof HTMLInputElement && control.type === 'checkbox') control.checked = Boolean(value);
    else if(def.kind==='speech-voice')updateSpeechVoices(control as HTMLSelectElement,String(value));
    else if(def.kind==='font')fontPicker?.setValue(String(value),settings.fontWeight,settings.letterSpacing);
    else if(def.kind==='overrides'){control.value=String(value);overridesEditor?.setValue(String(value));}
    else control.value = String(value);
    if(control instanceof HTMLInputElement)syncRangeVisual(control);
    const output=labels.get(def.key);
    if(output)output.textContent=format(def,value);
    ruleDiagnostics.get(def.key)?.();
  }
  // Reevaluate dependent option visibility immediately when the username
  // location changes, including after loading presets or imported links.
  filter();
}
function syncPresetActions() {
  loadPresetButton.disabled=presetSelect.value==='custom-current';
  deletePresetButton.disabled=!presetSelect.value.startsWith('custom:');
}
function rebuildPresets(selected = 'custom-current') {
  presetSelect.replaceChildren();
  const manual = document.createElement('option');
  manual.value = 'custom-current'; manual.textContent = 'Current edits';
  presetSelect.append(manual);
  for (const [name, value] of Object.entries(PRESETS)) {
    const entry = document.createElement('option');
    entry.value = 'built-in:' + name;
    entry.textContent = name[0]!.toUpperCase() + name.slice(1);
    entry.dataset.builtIn = 'true';
    presetSelect.append(entry);
    void value;
  }
  const curated=document.createElement('optgroup');curated.label='Curated '+viewNames[selectedView]+' presets';
  for(const preset of listViewPresets(selectedView)){const entry=new Option(preset.name,'curated:'+preset.id);entry.title=preset.description;curated.append(entry);}
  presetSelect.append(curated);
  for (const name of [...custom[selectedView].keys()].sort()) {
    const entry = document.createElement('option');
    entry.value = 'custom:' + name;
    entry.textContent = name;
    presetSelect.append(entry);
  }
  presetSelect.value = selected;
  syncPresetActions();
}
const previewFrames:Record<OverlayEditorView,HTMLIFrameElement>={wall,chat,avatars,events};
const CANVAS_KEY='myrqyry-overlay-kit-preview-canvases-v1';
const canvases=restorePreviewCanvases(loadObject(CANVAS_KEY));
const canvasSize=input<HTMLSelectElement>('preview-size');
const canvasWidth=input<HTMLInputElement>('preview-width');
const canvasHeight=input<HTMLInputElement>('preview-height');
const canvasDimensions=input('preview-dimensions');
const canvasBackdrop=input<HTMLSelectElement>('preview-backdrop');
const canvasScale=input('preview-scale');
const compositeButton=input<HTMLButtonElement>('composite-preview');
const compositeBackdrop=input('composite-backdrop'),compositeStage=input('composite-stage');
const compositeImage=input<HTMLImageElement>('composite-image');
const compositeFile=input<HTMLInputElement>('preview-image-file');
const clearPreviewImage=input<HTMLButtonElement>('clear-preview-image');
let compositeCanvas=compositePreviewCanvas('checker');
const STAGE_LAYOUT_KEY='myrqyry-overlay-kit-stage-layout-v1';
let stageLayout=restoreStageLayout(loadObject(STAGE_LAYOUT_KEY));
let stageHistory=createEditorHistory(stageLayout);
const stageSyncDialog=input<HTMLDialogElement>('stage-sync-dialog');
const stageSyncOpen=input<HTMLButtonElement>('stage-sync-open');
const stageSyncName=input<HTMLInputElement>('stage-sync-name');
const stageSyncStart=input<HTMLButtonElement>('stage-sync-start');
const stageSyncStop=input<HTMLButtonElement>('stage-sync-stop');
const stageSyncCopy=input<HTMLButtonElement>('stage-sync-copy');
const stageSyncFast=input<HTMLButtonElement>('stage-sync-copy-fast');
const stageSyncStatus=input('stage-sync-status');
const stageSyncSession=createStageSyncSession(createRelayStageSyncAdapter(),syncStageSyncPanel);
function stagePresentation(reveal?:LookReveal):StagePresentation{
 return {enabled:stageLayout.order.filter(view=>enabledPreviews[view]).sort((a,b)=>['wall','avatars','chat','events'].indexOf(a)-['wall','avatars','chat','events'].indexOf(b)),appearance:{
  wall:writeOptions(resolvedPalette(current.wall,'wall'),'wall'),
  avatars:writeOptions(resolvedPalette(current.avatars,'avatars'),'avatars'),
  chat:writeOptions(resolvedPalette(current.chat,'chat'),'chat'),
  events:writeOptions(resolvedPalette(current.events,'events'),'events'),
 },...(reveal?{reveal}:{})};
}
function queueStageSync(reveal?:LookReveal){if(stageSyncSession.state().attached)stageSyncSession.commit(stageLayout,stagePresentation(reveal));}

function syncStageSyncPanel(){
 const state=stageSyncSession.state(),target=state.target;
 const paused=state.attached&&target?.format!==stageLayout.format;
 stageSyncOpen.hidden=!localProfileCapability;
 stageSyncOpen.textContent=state.attached?(paused?'Live layout paused…':'Live layout active…'):'Live layout…';
 stageSyncOpen.setAttribute('aria-label',stageSyncOpen.textContent);
 stageSyncName.disabled=state.attached||state.busy;
 stageSyncStart.disabled=!localProfileCapability||state.attached||state.busy||!stageTarget(stageSyncName.value,stageLayout.format);
 stageSyncStop.disabled=!state.attached;
 stageSyncCopy.disabled=!state.attached||state.busy||!state.saved||paused;
 stageSyncFast.hidden=!localProfileCapability;
 stageSyncFast.disabled=stageSyncCopy.disabled||!target||!compatibleFastURL(target);
 input('stage-fast-notice').hidden=!localProfileCapability;
 stageSyncStatus.textContent=state.error|| (state.busy?'Saving committed stage…':state.attached&&target?paused?'Paused while editing '+stageLayout.format+'; target is '+target.format+'.':'Syncing '+target.name+' · '+target.format:state.saved?'Stopped · relay retains last layout.':'Not attached · '+stageLayout.format);
}
stageSyncOpen.addEventListener('click',()=>{
 if(!localProfileCapability)return;
 cancelStageGesture();syncStageSyncPanel();stageSyncDialog.showModal();
});
stageSyncName.addEventListener('input',syncStageSyncPanel);
stageSyncStart.addEventListener('click',()=>{
 const target=stageTarget(stageSyncName.value,stageLayout.format);
 if(target&&localProfileCapability)void stageSyncSession.start(target,stageLayout,stagePresentation());
});
stageSyncStop.addEventListener('click',()=>stageSyncSession.stop());
stageSyncCopy.addEventListener('click',()=>{
 const state=stageSyncSession.state();
 if(!stageSyncCopy.disabled&&state.target)void copyStageURL(state.target);
});
stageSyncFast.addEventListener('click',()=>{const state=stageSyncSession.state();if(!stageSyncFast.disabled&&state.target)void copyStageURL(state.target,true);});
const stageCuesOpen=input<HTMLButtonElement>('stage-cues-open');
const stageCuesDialog=input<HTMLDialogElement>('stage-cues-dialog');
const stageCueGroup=input<HTMLInputElement>('stage-cue-group');
const stageCueRules=input<HTMLTextAreaElement>('stage-cue-rules');
const stageCueApply=input<HTMLButtonElement>('stage-cue-apply');
const stageCueChecks=Object.fromEntries(CUE_VIEWS.map(view=>[view,input<HTMLInputElement>('stage-cue-'+view)])) as Record<OverlayEditorView,HTMLInputElement>;
const visualTriggers=createVisualTriggerEditor(stageCueRules,syncCueEditor,()=>resolvedPalette(current.wall,'wall'));
input('stage-cue-visual').append(visualTriggers.element);
const rehearsalOpen=input<HTMLButtonElement>('stage-rehearsal-open'),rehearsalPanel=input('stage-rehearsal-panel');
const rehearsalMount=input('stage-rehearsal-mount'),rehearsalKind=input<HTMLSelectElement>('stage-rehearsal-kind'),rehearsalKey=input<HTMLInputElement>('stage-rehearsal-key'),rehearsalCount=input<HTMLInputElement>('stage-rehearsal-count'),rehearsalRole=input<HTMLSelectElement>('stage-rehearsal-role');
const rehearsalRun=input<HTMLButtonElement>('stage-rehearsal-run'),rehearsalStatus=input('stage-rehearsal-status');
let rehearsalFrame:HTMLIFrameElement|undefined,rehearsalResize:ResizeObserver|undefined;
for(const role of REHEARSAL_ROLES)rehearsalRole.add(new Option(role,role));
function closeRehearsal(){rehearsalResize?.disconnect();rehearsalResize=undefined;rehearsalFrame=undefined;rehearsalMount.replaceChildren();rehearsalPanel.hidden=true;}
function rehearsalAction(){
 const kind=rehearsalKind.value;
 return normalizeRehearsalAction(kind==='command'?{kind,key:rehearsalKey.value,role:rehearsalRole.value}:kind==='chorus'?{kind,count:rehearsalCount.valueAsNumber}:kind==='sample'?{kind}:{kind:'event',key:kind==='reward-redemption'?rehearsalKey.value?'reward-redemption:'+rehearsalKey.value:kind:kind,count:(kind==='tiktok-share'||kind==='tiktok-join')?1:rehearsalCount.valueAsNumber});
}
function syncRehearsalControls(){
 const kind=rehearsalKind.value;
 input('stage-rehearsal-key-field').hidden=kind!=='command'&&kind!=='reward-redemption';
 input('stage-rehearsal-role-field').hidden=kind!=='command';
 input('stage-rehearsal-count-field').hidden=kind==='command'||kind==='sample'||kind==='tiktok-share'||kind==='tiktok-join';
 rehearsalCount.min=kind==='chorus'?'2':'1';rehearsalCount.max=kind==='chorus'?'20':'999999999';
 rehearsalRun.disabled=!rehearsalFrame||!rehearsalAction();
}
function startRehearsal(){
 const plan=planCueEditorChange(current,cueEditorDraft());if(plan.errors.length||visualTriggers.dirty())return;
 closeRehearsal();visualTriggers.stopPreview();
 try{
  const appearance=Object.fromEntries(CUE_VIEWS.map(v=>[v,resolvedPalette(plan.next[v],v)])) as Record<OverlayEditorView,OverlayOptions>;
  const url=rehearsalStageURL(location.href,appearance,stageLayout,activeStageViews());
  const frame=document.createElement('iframe');frame.id='stage-rehearsal-frame';frame.title='Silent synthetic stage rehearsal';frame.referrerPolicy='no-referrer';
  const size=stageCanvasDimensions(stageLayout.format);
  rehearsalMount.style.aspectRatio=size.width+' / '+size.height;
  rehearsalMount.style.maxWidth=(320*size.width/size.height)+'px';
  frame.style.width=size.width+'px';frame.style.height=size.height+'px';
  frame.style.transformOrigin='top left';
  const resize=()=>{if(rehearsalFrame===frame)frame.style.transform='scale('+Math.min(rehearsalMount.clientWidth/size.width,rehearsalMount.clientHeight/size.height)+')';};
  frame.src=url;rehearsalFrame=frame;rehearsalMount.append(frame);rehearsalPanel.hidden=false;
  resize();rehearsalResize=new ResizeObserver(resize);rehearsalResize.observe(rehearsalMount);
  rehearsalStatus.textContent='Draft captured. Send a synthetic event, or reset to reload your current draft.';syncRehearsalControls();
 }catch(error){notify(error instanceof Error?error.message:'Could not start rehearsal.');}
}
rehearsalOpen.addEventListener('click',startRehearsal);
input('stage-rehearsal-reset').addEventListener('click',startRehearsal);
input('stage-rehearsal-close').addEventListener('click',closeRehearsal);
rehearsalKind.addEventListener('change',()=>{
 rehearsalKey.value=rehearsalKind.value==='command'?'!hype':'';
 rehearsalCount.value=rehearsalKind.value==='chorus'?'5':'23';syncRehearsalControls();
});
for(const el of [rehearsalKey,rehearsalRole,rehearsalCount])el.addEventListener('input',syncRehearsalControls);
rehearsalRun.addEventListener('click',()=>{
 const action=rehearsalAction(),frame=rehearsalFrame;if(!frame||!action)return;
 const children=Array.from(frame.contentDocument?.querySelectorAll('iframe')??[]);
 if(!children.length||!children.every(f=>f.contentDocument?.querySelector('[data-rehearsal-ready]'))){rehearsalStatus.textContent='Stage is not ready yet.';return;}
 frame.contentWindow?.postMessage({type:'overlay-kit-rehearsal-action',action},location.origin);
 rehearsalStatus.textContent='Sent synthetic '+(action.kind==='event'||action.kind==='command'?action.key:action.kind)+'. Effects depend on the draft rules, permissions and cooldowns.';
});
function cueEditorDraft(){
 return {group:stageCueGroup.valueAsNumber,rules:stageCueRules.value,mixed:false,participants:Object.fromEntries(CUE_VIEWS.map(view=>[view,stageCueChecks[view].checked])) as Record<OverlayEditorView,boolean>};
}
function syncCueEditor(){
 const draft=cueEditorDraft(),result=planCueEditorChange(current,draft);
 const followers=CUE_VIEWS.filter(view=>view!=='wall'&&draft.participants[view]&&enabledPreviews[view]);
 input('stage-cue-warning').textContent=followers.length&&(!draft.participants.wall||!enabledPreviews.wall)?'Enabled followers have no participating Wall. They will not receive coordinated cues.':draft.participants.wall&&!parseTriggerRules(draft.rules,'wall').rules.length&&!current.wall.wallChorus?'No Wall rules or emote chorus enabled. Add a rule to produce cues.':'';
 const report=input('stage-cue-report');
 report.textContent=result.errors.length?result.errors.join(' · '):parseTriggerRules(draft.rules,'wall').rules.length+' valid rules · '+CUE_VIEWS.filter(view=>draft.participants[view]).length+' participating layers';
 report.dataset.invalid=String(!!result.errors.length);stageCueApply.disabled=!!result.errors.length||visualTriggers.dirty();
 rehearsalOpen.disabled=stageCueApply.disabled||!activeStageViews().length;
 input<HTMLButtonElement>('stage-rehearsal-reset').disabled=rehearsalOpen.disabled;
 if(visualTriggers.dirty())report.textContent+=' · Add/replace or discard field edits before applying.';
 for(const view of CUE_VIEWS)input('stage-cue-'+view+'-state').textContent=(enabledPreviews[view]?'Enabled':'Disabled')+(current[view][CUE_GROUP_KEYS[view]]?' · Group '+current[view][CUE_GROUP_KEYS[view]]:' · Off');
}
stageCuesOpen.addEventListener('click',()=>{
 cancelStageGesture();cancelRangePreview();
 const draft=readCueEditorDraft(current);
 stageCueGroup.value=String(draft.group);stageCueRules.value=draft.rules;visualTriggers.sync();
 input('stage-cue-mixed').textContent=draft.mixed?'Mixed groups — Apply unifies selected layers.':'';
 for(const view of CUE_VIEWS)stageCueChecks[view].checked=draft.participants[view];
 syncCueEditor();stageCuesDialog.showModal();
});
for(const control of [stageCueGroup,...Object.values(stageCueChecks)])control.addEventListener('input',syncCueEditor);
stageCueRules.addEventListener('input',()=>{visualTriggers.sync();syncCueEditor();});
stageCuesDialog.addEventListener('close',()=>{visualTriggers.stopPreview();closeRehearsal();});
input('stage-cue-examples').addEventListener('click',()=>{stageCueRules.value=starterTriggerRules('wall');visualTriggers.sync();syncCueEditor();});
for(const [id,checked] of [['stage-cue-all',true],['stage-cue-none',false]] as const)input(id).addEventListener('click',()=>{for(const view of CUE_VIEWS)stageCueChecks[view].checked=checked;syncCueEditor();});
stageCueApply.addEventListener('click',()=>{
 const result=planCueEditorChange(current,cueEditorDraft());if(result.errors.length||visualTriggers.dirty()){syncCueEditor();return;}
 const changed=CUE_VIEWS.filter(view=>result.next[view]!==current[view]);
 if(!changed.length){stageCuesDialog.close();return;}
 for(const view of changed){current[view]=result.next[view];editHistories[view].record(current[view],{label:'Stage choreography'});}
 settings=current[selectedView];presetSelect.value='custom-current';syncPresetActions();
 const saved=saveObject(CURRENT_SEPARATE_KEY,{version:OPTIONS_VERSION,paletteInheritance:1,...current});
 for(const view of changed)queueProfile(view,current[view]);
 syncControls();syncHistory();refresh();stageCuesDialog.close();
 notify(saved?'Stage choreography applied.':'Stage choreography applied, but local storage failed.');
});
const LOOK_KITS_KEY='myrqyry-overlay-kit-look-kits-v1';
let lookKits=restoreLookKits(loadObject(LOOK_KITS_KEY));
const lookOpen=input<HTMLButtonElement>('look-kits-open'),lookDialog=input<HTMLDialogElement>('look-kits-dialog');
const lookSelect=input<HTMLSelectElement>('look-kit-select'),lookName=input<HTMLInputElement>('look-kit-name');
const lookApply=input<HTMLButtonElement>('look-kit-apply'),lookDelete=input<HTMLButtonElement>('look-kit-delete'),lookFeedback=input('look-kit-feedback');
const lookPreview=input<HTMLButtonElement>('look-kit-preview'),lookPreviewClose=input<HTMLButtonElement>('look-kit-preview-close');
const lookPreviewPanel=input('look-kit-preview-panel'),lookPreviewMount=input('look-kit-preview-mount'),lookPreviewStatus=input('look-kit-preview-status');
const lookPreviewSample=input<HTMLButtonElement>('look-kit-preview-sample');
let lookFrame:HTMLIFrameElement|undefined,lookResize:ResizeObserver|undefined,lookReadyTimer:number|undefined;
function closeLookPreview(){
 if(lookReadyTimer!==undefined)window.clearTimeout(lookReadyTimer);lookReadyTimer=undefined;
 lookResize?.disconnect();lookResize=undefined;lookFrame=undefined;lookPreviewMount.replaceChildren();
 lookPreviewPanel.hidden=lookPreviewClose.hidden=true;lookPreviewSample.disabled=true;
}
function sendLookSamples(){
 if(!lookFrame||lookPreviewSample.disabled)return;
 for(const action of [{kind:'sample'},{kind:'event',key:'raid',count:23}])lookFrame.contentWindow?.postMessage({type:'overlay-kit-rehearsal-action',action},location.origin);
 lookPreviewStatus.textContent='Synthetic sample · silent · no live traffic';
}
function startLookPreview(){
 const kit=chosenLook();if(!kit||!activeStageViews().length)return;
 closeLookPreview();
 try{
  const appearance=lookPreviewSettings(applyLookKit(current,kit),studioColorway.value);
  const frame=document.createElement('iframe');frame.id='look-kit-preview-frame';frame.title='Isolated stage look preview';frame.referrerPolicy='no-referrer';
  const size=stageCanvasDimensions(stageLayout.format);
  lookPreviewMount.style.aspectRatio=size.width+' / '+size.height;lookPreviewMount.style.maxWidth=(280*size.width/size.height)+'px';
  frame.style.width=size.width+'px';frame.style.height=size.height+'px';frame.style.transformOrigin='top left';
  const resize=()=>{if(lookFrame===frame)frame.style.transform='scale('+Math.min(lookPreviewMount.clientWidth/size.width,lookPreviewMount.clientHeight/size.height)+')';};
  frame.src=rehearsalStageURL(location.href,appearance,stageLayout,activeStageViews());
  lookFrame=frame;lookPreviewMount.append(frame);lookPreviewPanel.hidden=lookPreviewClose.hidden=false;
  resize();lookResize=new ResizeObserver(resize);lookResize.observe(lookPreviewMount);
  lookPreviewStatus.textContent='Loading sample stage…';
  const started=performance.now();
  const ready=()=>{
   lookReadyTimer=undefined;if(lookFrame!==frame)return;
   const children=Array.from(frame.contentDocument?.querySelectorAll('iframe')??[]);
   if(children.length&&children.every(f=>f.contentDocument?.querySelector('[data-rehearsal-ready]'))){lookPreviewSample.disabled=false;sendLookSamples();}
   else if(performance.now()-started<10000)lookReadyTimer=window.setTimeout(ready,100);
   else lookPreviewStatus.textContent='Preview did not become ready. Try Preview look again.';
  };
  ready();
 }catch(error){closeLookPreview();lookFeedback.textContent=error instanceof Error?error.message:'Could not preview look.';}
}
lookPreview.addEventListener('click',startLookPreview);lookPreviewClose.addEventListener('click',closeLookPreview);
lookPreviewSample.addEventListener('click',startLookPreview);
lookDialog.addEventListener('close',closeLookPreview);
function syncLookHistory(){
 const messages:string[]=[];
 for(const direction of ['undo','redo'] as const){
  const status=lookHistory.status(direction),button=input<HTMLButtonElement>('look-kit-'+direction);
  button.disabled=!status.available;button.title=status.label??'No look history';
  if(status.blocked.length)messages.push((direction==='undo'?'Undo':'Redo')+' blocked by individual history in '+status.blocked.map(view=>viewNames[view]).join(', ')+'.');
 }
 input('look-kit-history-status').textContent=messages.join(' ');
}
const lookMotion=input<HTMLSelectElement>('look-kit-motion'),lookMotionDuration=input<HTMLInputElement>('look-kit-motion-duration');
function selectedLookReveal(){return normalizeLookReveal({mode:lookMotion.value,duration:lookMotionDuration.valueAsNumber})??undefined;}
const restoredMotion=normalizeLookReveal(loadObject('myrqyry-overlay-kit-look-motion-v1'));
if(restoredMotion){lookMotion.value=restoredMotion.mode;lookMotionDuration.value=String(restoredMotion.duration);}
function syncLookMotion(){
 lookMotionDuration.disabled=lookMotion.value==='cut';
 saveObject('myrqyry-overlay-kit-look-motion-v1',selectedLookReveal()??{mode:'cut'});
}
lookMotion.addEventListener('change',syncLookMotion);lookMotionDuration.addEventListener('change',()=>{if(!lookMotionDuration.checkValidity())lookMotionDuration.value='600';syncLookMotion();});
lookMotionDuration.disabled=lookMotion.value==='cut';
function commitLookChange(next:Partial<Record<OverlayEditorView,OverlayOptions>>,label:string){
 const changed=TAB_VIEWS.filter(view=>next[view]!==undefined&&next[view]!==current[view]);
 for(const view of changed)current[view]=next[view]!;
 settings=current[selectedView];presetSelect.value='custom-current';syncPresetActions();
 const saved=saveObject(CURRENT_SEPARATE_KEY,{version:OPTIONS_VERSION,paletteInheritance:1,...current});
 for(const view of changed)queueProfile(view,current[view]);
 syncControls();syncHistory();refresh(undefined,false,selectedLookReveal(),changed);syncLookHistory();closeLookPreview();
 notify(saved?label:label+' (local storage failed).');
}
for(const direction of ['undo','redo'] as const)input('look-kit-'+direction).addEventListener('click',()=>{
 cancelRangePreview();const status=lookHistory.status(direction),next=lookHistory.navigate(direction);
 if(!next){syncLookHistory();return;}
 commitLookChange(next,(direction==='undo'?'Undid ':'Redid ')+status.label);lookFeedback.textContent=(direction==='undo'?'Undid ':'Redid ')+status.label;
});
const chosenLook=():LookKit|undefined=>lookSelect.value.startsWith('builtin:')?BUILTIN_LOOK_KITS[Number(lookSelect.value.slice(8))]:lookKits.find(kit=>'saved:'+kit.name===lookSelect.value);
function applyChosenLook(views?:readonly OverlayEditorView[]){
 const kit=chosenLook();if(!kit)return;
 cancelRangePreview();const next=applyLookKit(current,kit,views),changed=TAB_VIEWS.filter(view=>next[view]!==current[view]);
 if(!changed.length){lookFeedback.textContent='Already using this look.';return;}
 const label=kit.name+(views?.length===1?' · '+viewNames[views[0]!]:'');
 lookHistory.record(next,'Look: '+label);
 commitLookChange(next,'Applied look: '+label);
 if(!views)lookDialog.close();else{showLook();lookFeedback.textContent='Applied '+label+'.';}
}
const lookGallery=input('look-gallery');
function rebuildLookGallery(){
 if(lookGallery.childElementCount){
  for(const button of Array.from(lookGallery.querySelectorAll<HTMLButtonElement>('[data-look-gallery-choice]')))button.setAttribute('aria-pressed',String(lookSelect.value===button.dataset.lookGalleryChoice));
  return;
 }
 BUILTIN_LOOK_KITS.forEach((kit,i)=>{
  const button=document.createElement('button');button.type='button';button.className='look-gallery-tile';
  button.dataset.lookGalleryChoice='builtin:'+i;button.setAttribute('aria-pressed',String(lookSelect.value===button.dataset.lookGalleryChoice));
  applyBroadcastFrame(button,kit.look.chat.chatFrame);
  const sample=document.createElement('span');sample.className='look-gallery-sample';sample.setAttribute('aria-hidden','true');
  const heading=document.createElement('span');heading.className='look-gallery-heading';heading.textContent='NEW FOLLOWER';
  const body=document.createElement('strong');body.textContent='Welcome!';
  const meter=document.createElement('span');meter.className='look-gallery-meter';const fill=document.createElement('span');meter.append(fill);
  sample.append(heading,body,meter);
  const name=document.createElement('span');name.textContent=kit.name;
  if(!button.dataset.broadcastFrame){
   const theme=findColorway(kit.look.chat.chatPalette);
   if(theme){sample.style.background=theme.palette.dock;sample.style.color=theme.palette.text;sample.style.borderColor=theme.palette.primary;}
  }
  button.append(sample,name);button.addEventListener('click',()=>{lookSelect.value=button.dataset.lookGalleryChoice!;showLook();});
  lookGallery.append(button);
 });
}
function showLook(){
 closeLookPreview();syncLookHistory();
 rebuildLookGallery();
 const kit=chosenLook(),summary=input('look-kit-summary');summary.replaceChildren();
 lookPreview.disabled=!kit||!activeStageViews().length;
 lookApply.disabled=!kit;lookDelete.disabled=!kit||!lookSelect.value.startsWith('saved:');
 if(!kit)return;
 for(const view of TAB_VIEWS){
  const value=kit.look[view],theme=findColorway(value[overlayPaletteKey(view)]),card=document.createElement('div');card.className='look-kit-layer';
  const title=document.createElement('strong');title.textContent=viewNames[view];card.append(title);
  const colors=document.createElement('span');colors.className='look-kit-swatches';
  if(theme)for(const color of [theme.palette.window,theme.palette.primary,theme.palette.text,theme.palette.selected]){const dot=document.createElement('span');dot.style.backgroundColor=color;colors.append(dot);}
  card.append(colors);
  const style=document.createElement('span');style.textContent=(view==='wall'?value.wallStyle+' · '+value.wallColor+' · '+value.motion:view==='chat'?(value.chatFrame??'original')+' · '+value.fontFamily+' · '+value.font+'px':view==='avatars'?value.avatarSpecies+' · '+value.avatarActivity:(value.eventFrame??'original')+' · '+value.eventStyle+' · '+value.eventMotion).replaceAll('-',' ');card.append(style);
  const palette=document.createElement('small');palette.textContent=theme?.name??'Original palette';card.append(palette);
  const apply=document.createElement('button');apply.type='button';apply.dataset.applyLookView=view;apply.textContent='Apply '+viewNames[view];apply.addEventListener('click',()=>applyChosenLook([view]));card.append(apply);summary.append(card);
 }
}
function rebuildLooks(preferred=lookSelect.value){
 lookSelect.replaceChildren(new Option('Choose a look',''));
 const builtin=document.createElement('optgroup');builtin.label='Studio looks';
 BUILTIN_LOOK_KITS.forEach((kit,i)=>builtin.append(new Option(kit.name,'builtin:'+i)));lookSelect.append(builtin);
 if(lookKits.length){const custom=document.createElement('optgroup');custom.label='Your looks';for(const kit of lookKits)custom.append(new Option(kit.name,'saved:'+kit.name));lookSelect.append(custom);}
 lookSelect.value=Array.from(lookSelect.options).some(o=>o.value===preferred)?preferred:'';showLook();
}
lookOpen.addEventListener('click',()=>{cancelStageGesture();cancelRangePreview();rebuildLooks();lookFeedback.textContent='';lookDialog.showModal();});
lookSelect.addEventListener('change',showLook);
function persistLookKits(next:LookKit[]){
 if(!saveObject(LOOK_KITS_KEY,next))throw Error('Could not save look library.');
 lookKits=next;
}
input('look-kit-save').addEventListener('click',()=>{
 try{const next=saveLookKit(lookKits,lookName.value,current,studioColorway.value);persistLookKits(next);const kit=next.at(-1)!;rebuildLooks('saved:'+kit.name);lookName.value='';lookFeedback.textContent='Saved '+kit.name+'.';}
 catch(error){lookFeedback.textContent=error instanceof Error?error.message:'Could not save look.';}
});
lookDelete.addEventListener('click',()=>{
 const kit=chosenLook();if(!kit||!lookSelect.value.startsWith('saved:'))return;
 try{persistLookKits(lookKits.filter(item=>item.name!==kit.name));rebuildLooks('');lookFeedback.textContent='Removed '+kit.name+'. Current appearance unchanged.';}
 catch(error){lookFeedback.textContent=error instanceof Error?error.message:'Could not remove look.';}
});
lookApply.addEventListener('click',()=>applyChosenLook());
const STAGE_COMPOSITIONS_KEY='myrqyry-overlay-kit-stage-compositions-v1';
let stageCompositions=restoreStageCompositions(loadObject(STAGE_COMPOSITIONS_KEY));
const compositionsDialog=input<HTMLDialogElement>('stage-compositions-dialog');
const compositionSelect=input<HTMLSelectElement>('stage-composition-select');
const compositionName=input<HTMLInputElement>('stage-composition-name');
const compositionLoad=input<HTMLButtonElement>('stage-composition-load');
const compositionDelete=input<HTMLButtonElement>('stage-composition-delete');
const compositionFeedback=input('stage-composition-feedback');
const templateSelect=input<HTMLSelectElement>('stage-template-select'),templateBoth=input<HTMLInputElement>('stage-template-both');
const templateApply=input<HTMLButtonElement>('stage-template-apply'),templatePreview=input('stage-template-preview'),templateLegend=input('stage-template-legend');
for(const template of STAGE_TEMPLATES)templateSelect.add(new Option(template.name,template.id));
function chosenStageTemplate(){return STAGE_TEMPLATES.find(template=>template.id===templateSelect.value);}
function syncTemplatePreview(){
 const template=chosenStageTemplate();
 templateApply.disabled=!template;templateBoth.disabled=!template;
 templatePreview.replaceChildren();templateLegend.replaceChildren();
 templatePreview.hidden=templateLegend.hidden=!template;
 input('stage-template-description').textContent=template?.description??'';
 if(!template)return;
 for(const format of ['landscape','portrait'] as const){
  const layout=templateLayout(template,format),figure=document.createElement('figure'),canvas=document.createElement('div'),caption=document.createElement('figcaption');
  figure.dataset.active=String(format===stageLayout.format||templateBoth.checked);
  canvas.className='stage-template-canvas';canvas.dataset.format=format;
  for(const view of layout.order){
   const region=layout.regions[view],layer=document.createElement('span');
   layer.dataset.view=view;layer.dataset.enabled=String(enabledPreviews[view]);
   Object.assign(layer.style,{left:region.x+'%',top:region.y+'%',width:region.width+'%',height:region.height+'%'});
   layer.title=viewNames[view]+(enabledPreviews[view]?'':' (disabled)');canvas.append(layer);
  }
  caption.textContent=(format==='landscape'?'16:9':'9:16')+' · '+(figure.dataset.active==='true'?'Apply':'Reference');
  figure.append(canvas,caption);templatePreview.append(figure);
 }
 for(const view of TAB_VIEWS){
  const label=document.createElement('span');label.dataset.view=view;label.dataset.enabled=String(enabledPreviews[view]);label.textContent=viewNames[view]+(enabledPreviews[view]?'':' (off)');templateLegend.append(label);
 }
}
templateSelect.addEventListener('change',syncTemplatePreview);
templateBoth.addEventListener('change',syncTemplatePreview);
templateApply.addEventListener('click',()=>{
 const template=chosenStageTemplate();if(!template)return;
 cancelStageGesture();const next=applyStageTemplate(stageLayout,template,templateBoth.checked);
 commitStageLayout(next,'Template: '+template.name);
 compositionsDialog.close();notify('Applied layout: '+template.name);
});

function rebuildCompositions(preferred=compositionSelect.value){
 compositionSelect.replaceChildren(new Option(stageCompositions.length?'Choose composition':'No saved compositions',''));
 for(const item of stageCompositions)compositionSelect.add(new Option(item.name,item.name));
 compositionSelect.value=stageCompositions.some(item=>item.name===preferred)?preferred:'';
 compositionLoad.disabled=compositionDelete.disabled=!compositionSelect.value;
}
function persistCompositions(next:typeof stageCompositions){
 if(!saveObject(STAGE_COMPOSITIONS_KEY,next))throw Error('Could not save the composition library.');
 stageCompositions=next;
}
const stageFormat=input<HTMLSelectElement>('stage-format');
const stageSnap=input<HTMLInputElement>('stage-snap');
const stageGuideX=input('stage-guide-x'),stageGuideY=input('stage-guide-y');
const STAGE_AREAS_KEY='myrqyry-overlay-kit-stage-areas-v1';
let stageAreas=restoreStageSafeAreas(loadObject(STAGE_AREAS_KEY));
const areasDialog=input<HTMLDialogElement>('stage-areas-dialog'),safeOverlay=input('stage-safe-overlay'),areaWarning=input('stage-area-warning');
const marginSelect=input<HTMLSelectElement>('stage-safe-margin'),reservedSelect=input<HTMLSelectElement>('stage-reserved-select'),reservedName=input<HTMLInputElement>('stage-reserved-name');
const reservedFields={x:input<HTMLInputElement>('stage-reserved-x'),y:input<HTMLInputElement>('stage-reserved-y'),width:input<HTMLInputElement>('stage-reserved-width'),height:input<HTMLInputElement>('stage-reserved-height')};
const areasStatus=input('stage-areas-status');
const activeAreas=()=>stageAreas[stageLayout.format];
function persistAreas(next:StageSafeAreas){
 const state={...stageAreas,[stageLayout.format]:next};
 if(!saveObject(STAGE_AREAS_KEY,state))throw Error('Could not save safe areas.');
 stageAreas=state;renderSafeAreas();
}
function rebuildReserved(preferred=''){
 reservedSelect.replaceChildren(new Option('New region',''),...activeAreas().regions.map(r=>new Option(r.name,r.name)));
 reservedSelect.value=preferred;
 const selected=activeAreas().regions.find(r=>r.name===reservedSelect.value);
 reservedName.value=selected?.name??'';
 const r=selected?.region??{x:5,y:5,width:25,height:25};
 for(const key of Object.keys(reservedFields) as (keyof StageRegion)[])reservedFields[key].value=String(r[key]);
 input<HTMLButtonElement>('stage-reserved-delete').disabled=!selected;
}
function renderSafeAreas(){
 const areas=activeAreas(),show=composite&&arranging;
 safeOverlay.hidden=!show||(!areas.margin&&!areas.regions.length);
 // Keep static guide nodes stable during pointer transforms.
 const signature=JSON.stringify(areas);
 if(safeOverlay.dataset.signature!==signature){
  safeOverlay.dataset.signature=signature;safeOverlay.replaceChildren();
  if(areas.margin){const border=document.createElement('div');border.className='stage-safe-margin';border.style.inset=areas.margin+'%';safeOverlay.append(border);}
  for(const item of areas.regions){
   const el=document.createElement('div');el.className='stage-reserved-region';
   Object.assign(el.style,{left:item.region.x+'%',top:item.region.y+'%',width:item.region.width+'%',height:item.region.height+'%'});
   const label=document.createElement('span');label.textContent=item.name;el.append(label);safeOverlay.append(el);
  }
 }
 const warnings=show?activeStageViews().flatMap(view=>{const hits=stageAreaWarnings(stageRegion(view),areas);return hits.length?[{view,hits}]:[]}):[];
 const selected=warnings.find(w=>w.view===stageSelected),others=warnings.length-(selected?1:0);
 const message=[selected?viewNames[selected.view]+': '+selected.hits.slice(0,2).join(', ')+(selected.hits.length>2?' +'+(selected.hits.length-2):''):'',others?others+' other layer'+(others===1?'':'s')+' intersect guides':''].filter(Boolean).join(' · ');
 areaWarning.hidden=!message;if(areaWarning.textContent!==message)areaWarning.textContent=message;
 areaWarning.title=warnings.map(w=>viewNames[w.view]+': '+w.hits.join(', ')).join(' · ');
}
input('stage-areas-open').addEventListener('click',()=>{
 cancelStageGesture();input('stage-areas-format').textContent=stageLayout.format;
 marginSelect.value=String(activeAreas().margin);areasStatus.textContent='';rebuildReserved();areasDialog.showModal();
});
marginSelect.addEventListener('change',()=>{
 try{const margin=Number(marginSelect.value);if(margin!==0&&margin!==5&&margin!==10)return;persistAreas({...activeAreas(),margin:margin as SafeMargin});areasStatus.textContent='Saved margin.';}
 catch(error){marginSelect.value=String(activeAreas().margin);areasStatus.textContent=String(error);}
});
reservedSelect.addEventListener('change',()=>{rebuildReserved(reservedSelect.value);areasStatus.textContent='';});
input('stage-reserved-save').addEventListener('click',()=>{
 try{
  if(!Object.values(reservedFields).every(f=>f.value!==''&&f.checkValidity()))throw Error('Enter valid coordinates.');
  const region=Object.fromEntries(Object.entries(reservedFields).map(([key,f])=>[key,f.valueAsNumber])) as unknown as StageRegion;
  persistAreas(saveReservedRegion(activeAreas(),reservedName.value,region,reservedSelect.value||undefined));rebuildReserved(reservedName.value.trim());areasStatus.textContent='Saved region.';
 }catch(error){areasStatus.textContent=error instanceof Error?error.message:String(error);}
});
input('stage-reserved-delete').addEventListener('click',()=>{
 if(!reservedSelect.value)return;
 try{persistAreas(removeReservedRegion(activeAreas(),reservedSelect.value));rebuildReserved();areasStatus.textContent='Removed region.';}
 catch(error){areasStatus.textContent=String(error);}
});

let arranging=false,stageSelected:OverlayEditorView=selectedView;
let stageDraft:StageRegion|null=null;
const arrangeButton=input<HTMLButtonElement>('arrange-stage'),arrangePanel=input('stage-arrangement');
const stageSelect=input<HTMLSelectElement>('stage-layer'),stageTransform=input('stage-transform');
const stageMove=input<HTMLButtonElement>('stage-move-handle'),stageResize=input<HTMLButtonElement>('stage-resize-handle');
const stageFields={x:input<HTMLInputElement>('stage-x'),y:input<HTMLInputElement>('stage-y'),width:input<HTMLInputElement>('stage-width'),height:input<HTMLInputElement>('stage-height')};
const stageUnits=input<HTMLSelectElement>('stage-units');
const STAGE_UNITS_KEY='myrqyry-overlay-kit-stage-units-v1';
stageUnits.value=loadObject(STAGE_UNITS_KEY)==='pixels'?'pixels':'percent';
const precisionDialog=input<HTMLDialogElement>('stage-precision-dialog'),precisionOpen=input<HTMLButtonElement>('stage-precision-open');
const placementDialog=input<HTMLDialogElement>('stage-placement-dialog'),placementOpen=input<HTMLButtonElement>('stage-placement-open');
const placementPeers=input<HTMLInputElement>('stage-placement-peers'),placementApply=input<HTMLButtonElement>('stage-placement-apply');
const placementPreview=input('stage-placement-preview'),placementStatus=input('stage-placement-status');
function placementResult(){return suggestStagePlacement(stageLayout,stageSelected,activeAreas(),enabledPreviews,stageLocks,placementPeers.checked);}
function renderPlacement(){
 const result=placementResult(),areas=activeAreas();
 placementApply.disabled=result.status!=='suggested';
 placementPreview.replaceChildren();placementPreview.dataset.format=stageLayout.format;
 function rect(region:StageRegion,kind:string,label:string){
  const el=document.createElement('div');el.className='stage-placement-rect';el.dataset.kind=kind;
  Object.assign(el.style,{left:region.x+'%',top:region.y+'%',width:region.width+'%',height:region.height+'%'});
  el.title=label;placementPreview.append(el);
 }
 if(areas.margin)rect({x:areas.margin,y:areas.margin,width:100-areas.margin*2,height:100-areas.margin*2},'margin','Safe margin');
 for(const item of areas.regions)rect(item.region,'reserved',item.name);
 if(placementPeers.checked)for(const view of activeStageViews())if(view!==stageSelected)rect(stageLayout.regions[view],'peer',viewNames[view]);
 rect(stageLayout.regions[stageSelected],'current','Current '+viewNames[stageSelected]);
 if(result.status==='suggested'){
  rect(result.region,'proposed','Suggested '+viewNames[stageSelected]);
  const pixel=stagePixelRegion(result.region,stageLayout.format);
  placementStatus.textContent='Nearest clear position: X '+Number(pixel.x.toFixed(2))+' px, Y '+Number(pixel.y.toFixed(2))+' px.';
 }else placementStatus.textContent=result.status==='clear'?'Current position is already clear.':result.status==='unavailable'?'Select an included, unlocked layer.':'No position fits at this size. Try a smaller layer or change the constraints.';
}
placementOpen.addEventListener('click',()=>{
 cancelStageGesture();placementPeers.checked=false;input('stage-placement-subject').textContent=viewNames[stageSelected]+' · '+stageLayout.format;
 renderPlacement();placementDialog.showModal();
});
placementPeers.addEventListener('change',renderPlacement);
placementApply.addEventListener('click',()=>{
 const result=placementResult();if(result.status!=='suggested'){renderPlacement();return;}
 cancelStageGesture();commitStageLayout(updateStageRegion(stageLayout,stageSelected,result.region),'Find space: '+viewNames[stageSelected]);
 placementDialog.close();
});

const alignTarget=input<HTMLSelectElement>('stage-align-target'),precisionStatus=input('stage-precision-status');
const distributionRoot=input('stage-distribute-layers');
const alignButtons=Array.from(precisionDialog.querySelectorAll<HTMLButtonElement>('[data-stage-align]'));
const stageBack=input<HTMLButtonElement>('stage-back'),stageFront=input<HTMLButtonElement>('stage-front'),stageReset=input<HTMLButtonElement>('stage-reset-region');
const activeStageViews=()=>stageLayout.order.filter(view=>enabledPreviews[view]);
const layerPanel=input('stage-layer-panel');
const STAGE_LOCKS_KEY='myrqyry-overlay-kit-stage-locks-v1';
let stageLocks=restoreStageLocks(loadObject(STAGE_LOCKS_KEY));
function reorderSelectedLayer(view:OverlayEditorView,direction:1|-1){
 if(!canReorderStageLayer(stageLayout.order,enabledPreviews,stageLocks,view,direction))return;
 cancelStageGesture();stageSelected=view;arranging=true;commitStageLayout(reorderStageLayer(stageLayout,view,direction,activeStageViews()),'Reorder '+viewNames[view]);
}
const layerStack=mountStageLayerStack(input('stage-layer-stack'),viewNames,{
 select(view){cancelStageGesture();stageSelected=view;arranging=true;renderStageArrangement();setMobilePanel('preview');},
 edit(view){cancelStageGesture();arranging=false;if(enabledPreviews[view])stageSelected=view;setEditor(view);inspectorNavigation.select('design');setMobilePanel('settings');},
 toggle(view){const toggle=input<HTMLInputElement>('enable-'+view);toggle.checked=!toggle.checked;toggle.dispatchEvent(new Event('change',{bubbles:true}));},
 reorder:reorderSelectedLayer,
 lock(view){cancelStageGesture();stageLocks={...stageLocks,[view]:!stageLocks[view]};saveObject(STAGE_LOCKS_KEY,stageLocks);renderStageArrangement();},
 canDrop(view,target,side){return moveStageLayerTo(stageLayout,view,target,side,enabledPreviews,stageLocks)!==stageLayout;},
 drop(view,target,side){const next=moveStageLayerTo(stageLayout,view,target,side,enabledPreviews,stageLocks);if(next===stageLayout)return;cancelStageGesture();stageSelected=view;arranging=true;commitStageLayout(next,'Reorder '+viewNames[view]);},
});
hydrateMingcuteIcons(input('stage-layer-stack'));
const stageRegion=(view:OverlayEditorView)=>view===stageSelected&&stageDraft?stageDraft:stageLayout.regions[view];
function setRegionStyle(el:HTMLElement,r:StageRegion){
 el.style.setProperty('--stage-left',String(r.x/100-.5));el.style.setProperty('--stage-top',String(r.y/100-.5));
 el.style.setProperty('--stage-width',String(r.width/100));el.style.setProperty('--stage-height',String(r.height/100));
}
function applyStageFormat(){
 const size=stageCanvasDimensions(stageLayout.format);
 compositeCanvas={...compositeCanvas,...size};
 previewGrid.style.setProperty('--stage-aspect',String(size.width/size.height));
 previewGrid.style.setProperty('--stage-reference-width',size.width+'px');
 for(const view of TAB_VIEWS)applyCanvas(view);
 syncCanvasControls();
}
function showStageGuides(x?:number,y?:number){
 stageGuideX.hidden=x===undefined;stageGuideY.hidden=y===undefined;
 if(x!==undefined)stageGuideX.style.left=x+'%';if(y!==undefined)stageGuideY.style.top=y+'%';
}
function renderStageArrangement(){
 const active=activeStageViews();
 if(!active.includes(stageSelected)&&active.length)stageSelected=active[active.length-1]!;
 layerPanel.hidden=!composite;
 layerStack.render(stageLayout.order,enabledPreviews,stageSelected,stageLocks);
 const layerCount=active.length+' of 4 layers included';
 if(input('stage-layer-count').textContent!==layerCount)input('stage-layer-count').textContent=layerCount;
 input('stage-creative-tools').hidden=!composite;
 stageCuesOpen.hidden=lookOpen.hidden=!composite;
 arrangeButton.hidden=!composite;arrangeButton.disabled=!active.length;
 arrangeButton.setAttribute('aria-pressed',String(composite&&arranging));
 arrangePanel.hidden=!(composite&&arranging);
 stageTransform.hidden=!(composite&&arranging&&active.length);
 workspace.dataset.arranging=String(composite&&arranging);
 // Keep the existing select node stable, including focus while keyboard editing.
 const options=active.slice().reverse();
 if(Array.from(stageSelect.options).map(o=>o.value).join(',')!==options.join(',')){
  stageSelect.replaceChildren(...options.map(view=>new Option(viewNames[view],view)));
 }
 stageSelect.value=stageSelected;stageSelect.disabled=!active.length;stageFormat.value=stageLayout.format;
 const index=active.indexOf(stageSelected);
 const locked=stageLocks[stageSelected];
 stageBack.disabled=!canReorderStageLayer(stageLayout.order,enabledPreviews,stageLocks,stageSelected,-1);
 stageFront.disabled=!canReorderStageLayer(stageLayout.order,enabledPreviews,stageLocks,stageSelected,1);
 stageReset.disabled=index<0||locked;
 stageTransform.dataset.locked=String(locked);
 stageMove.disabled=stageResize.disabled=index<0||locked;
 const region=stageRegion(stageSelected);
 const pixels=stageUnits.value==='pixels',dimensions=stageCanvasDimensions(stageLayout.format);
 const displayed=pixels?stagePixelRegion(region,stageLayout.format):region;
 precisionOpen.disabled=!active.length;placementOpen.disabled=index<0||locked;
 for(const key of Object.keys(stageFields) as (keyof StageRegion)[]){
  const field=stageFields[key],scale=key==='x'||key==='width'?dimensions.width:dimensions.height;
  const position=key==='x'||key==='y';
  field.disabled=index<0||locked;field.min=String(position?0:pixels?scale/100:1);field.max=String(pixels?scale*(position?.99:1):position?99:100);
  field.setAttribute('aria-label','Layer '+key+' '+(pixels?'pixels':'percent'));field.value=String(displayed[key]);
 }
 input('stage-layer-order').textContent=active.length?'Back → front: '+active.map(view=>viewNames[view]).join(' · '):'No enabled layers';
 stageMove.textContent=viewNames[stageSelected]+(locked?' · Locked':'');setRegionStyle(stageTransform,region);
 for(const view of TAB_VIEWS){
  const card=previewCards[view];
  if(card){setRegionStyle(card,stageRegion(view));card.style.zIndex=composite?String(stageLayout.order.indexOf(view)+1):'';}
 }
 renderSafeAreas();syncHistory();
}
function persistStage(){saveObject(STAGE_LAYOUT_KEY,stageLayout);queueStageSync();syncStageSyncPanel();}
function commitStageLayout(next:StageLayout,label:string){
 stageDraft=null;showStageGuides();
 if(stageHistory.record(next,{label})){stageLayout=next;persistStage();}
 applyStageFormat();renderStageArrangement();
}
function commitStageRegion(region:StageRegion){
 if(stageLocks[stageSelected]||!enabledPreviews[stageSelected]){renderStageArrangement();return;}
 commitStageLayout(updateStageRegion(stageLayout,stageSelected,region),'Arrange '+viewNames[stageSelected]);
}
function updateStageDraft(region:StageRegion){
 const previous=stageRegion(stageSelected);
 if(previous.x===region.x&&previous.y===region.y&&previous.width===region.width&&previous.height===region.height)return;
 stageDraft=region;
 // Pointer drafts change geometry only. Do not rebuild navigation, layer
 // state, history labels or unrelated previews on the pointer hot path.
 const displayed=stageUnits.value==='pixels'?stagePixelRegion(region,stageLayout.format):region;
 for(const key of Object.keys(stageFields) as (keyof StageRegion)[]){
  const value=String(displayed[key]);if(stageFields[key].value!==value)stageFields[key].value=value;
 }
 setRegionStyle(stageTransform,region);
 const card=previewCards[stageSelected];if(card)setRegionStyle(card,region);
 renderSafeAreas();
 if(previous.width!==region.width||previous.height!==region.height)applyCanvas(stageSelected);
}
let stageGesture:{view:OverlayEditorView;pointer:number;startX:number;startY:number;region:StageRegion;width:number;height:number;handle:HTMLButtonElement;resize:boolean}|null=null;
function cancelStageGesture(){
 const gesture=stageGesture;stageGesture=null;stageDraft=null;showStageGuides();
 if(gesture?.handle.hasPointerCapture(gesture.pointer))gesture.handle.releasePointerCapture(gesture.pointer);
 if(gesture){renderStageArrangement();applyCanvas(gesture.view);}
}
function wireStageHandle(handle:HTMLButtonElement,resize:boolean){
 handle.addEventListener('pointerdown',event=>{
  if(event.button!==0||stageGesture||!composite||!arranging||!enabledPreviews[stageSelected]||stageLocks[stageSelected])return;
  const rect=compositeBackdrop.getBoundingClientRect();if(!rect.width||!rect.height)return;
  event.preventDefault();handle.focus();handle.setPointerCapture(event.pointerId);
  stageGesture={view:stageSelected,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,region:stageLayout.regions[stageSelected],width:rect.width,height:rect.height,handle,resize};
 });
 handle.addEventListener('pointermove',event=>{
  const g=stageGesture;if(!g||g.pointer!==event.pointerId||g.handle!==handle)return;
  const dx=(event.clientX-g.startX)/g.width*100,dy=(event.clientY-g.startY)/g.height*100;
  const region=(g.resize?resizeStageRegion:moveStageRegion)(g.region,dx,dy);
  if(stageSnap.checked&&!event.altKey){
   const peers=activeStageViews().filter(view=>view!==g.view).map(view=>stageLayout.regions[view]);
   const snap=snapStageRegion(region,peers,g.resize,Math.min(3,800/g.width),Math.min(3,800/g.height));
   showStageGuides(snap.x,snap.y);updateStageDraft(snap.region);
  }else{showStageGuides();updateStageDraft(region);}
 });
 handle.addEventListener('pointerup',event=>{
  const g=stageGesture;if(!g||g.pointer!==event.pointerId||g.handle!==handle)return;
  const final=stageDraft??g.region;stageGesture=null;stageDraft=null;
  if(handle.hasPointerCapture(event.pointerId))handle.releasePointerCapture(event.pointerId);
  commitStageRegion(final);
 });
 for(const type of ['pointercancel','lostpointercapture'] as const)handle.addEventListener(type,event=>{
  if(stageGesture?.pointer===event.pointerId&&stageGesture.handle===handle)cancelStageGesture();
 });
 handle.addEventListener('keydown',event=>{
  if(event.key==='Escape'){cancelStageGesture();return;}
  const step=event.shiftKey?5:1;
  const dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0;
  const dy=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;
  if(!dx&&!dy)return;event.preventDefault();
  if(stageGesture||stageLocks[stageSelected])return;
  commitStageRegion((resize?resizeStageRegion:moveStageRegion)(stageLayout.regions[stageSelected],dx,dy));
 });
}
wireStageHandle(stageMove,false);wireStageHandle(stageResize,true);
// Preview documents are pointer-transparent in Composite. Pick by stage bounds;
// Alt-click cycles overlapping unlocked layers without sampling remote artwork.
previewGrid.addEventListener('pointerdown',event=>{
 if(!composite||!arranging||stageGesture||event.button!==0||(event.target instanceof Element&&event.target.closest('button,input,select')))return;
 const r=compositeBackdrop.getBoundingClientRect();if(!r.width||!r.height)return;
 const view=stageHit(stageLayout,enabledPreviews,stageLocks,(event.clientX-r.left)/r.width*100,(event.clientY-r.top)/r.height*100,event.altKey?stageSelected:undefined);
 if(view){cancelStageGesture();stageSelected=view;renderStageArrangement();}
});
arrangeButton.addEventListener('click',()=>{cancelStageGesture();arranging=!arranging;renderStageArrangement();});
stageSelect.addEventListener('change',()=>{cancelStageGesture();stageSelected=stageSelect.value as OverlayEditorView;renderStageArrangement();});
stageUnits.addEventListener('change',()=>{cancelStageGesture();saveObject(STAGE_UNITS_KEY,stageUnits.value);renderStageArrangement();});
for(const [key,field] of Object.entries(stageFields) as [keyof StageRegion,HTMLInputElement][])field.addEventListener('change',()=>{
 cancelStageGesture();
 if(!Object.values(stageFields).every(f=>f.value!==''&&f.checkValidity())){renderStageArrangement();return;}
 if(stageUnits.value==='pixels'){
  const old=stageLayout.regions[stageSelected],dimensions=stageCanvasDimensions(stageLayout.format);
  const raw={x:old.x*dimensions.width/100,y:old.y*dimensions.height/100,width:old.width*dimensions.width/100,height:old.height*dimensions.height/100,[key]:field.valueAsNumber};
  const region=stagePercentRegion(raw,stageLayout.format);
  if(region)commitStageRegion(region);else{renderStageArrangement();notify('Pixel position or size must stay inside the stage.');}
 }else{
  const region=normalizeStageRegion(Object.fromEntries(Object.entries(stageFields).map(([key,f])=>[key,f.valueAsNumber])));
  if(region)commitStageRegion(region);
 }
});
for(const [button,direction] of [[stageBack,-1],[stageFront,1]] as const)button.addEventListener('click',()=>{
 reorderSelectedLayer(stageSelected,direction);
});
stageReset.addEventListener('click',()=>{cancelStageGesture();commitStageRegion(fullStageRegion());});
function distributionViews(){return Array.from(distributionRoot.querySelectorAll<HTMLInputElement>('input:checked:not(:disabled)')).map(el=>el.value as OverlayEditorView);}
function alignmentResult(button:HTMLButtonElement){return alignStageLayer(stageLayout,stageSelected,alignTarget.value as OverlayEditorView|'stage',button.dataset.stageAlign as Alignment,enabledPreviews,stageLocks);}
function distributionResult(axis:'x'|'y'){return distributeStageLayers(stageLayout,distributionViews(),axis,enabledPreviews,stageLocks);}
function syncPrecision(){
 for(const button of alignButtons){const result=alignmentResult(button);button.disabled=!result||result===stageLayout;}
 const views=distributionViews();
 for(const axis of ['x','y'] as const){const result=distributionResult(axis);input<HTMLButtonElement>('stage-distribute-'+axis).disabled=!result||result===stageLayout;}
 precisionStatus.textContent=views.length<3?'Choose at least three layers to distribute.':!distributionResult('x')&&!distributionResult('y')?'Not enough space between the outer layers.':'';
}
precisionOpen.addEventListener('click',()=>{
 cancelStageGesture();input('stage-precision-subject').textContent=viewNames[stageSelected]+(stageLocks[stageSelected]?' · locked':' · selected');
 alignTarget.replaceChildren(new Option('Canvas','stage'),...activeStageViews().filter(view=>view!==stageSelected).map(view=>new Option(viewNames[view]+(stageLocks[view]?' (locked)':''),view)));
 distributionRoot.replaceChildren();
 for(const view of activeStageViews()){
  const label=document.createElement('label'),checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=view;checkbox.disabled=stageLocks[view];checkbox.checked=view===stageSelected&&!checkbox.disabled;
  label.append(checkbox,document.createTextNode(viewNames[view]+(checkbox.disabled?' (locked)':'')));distributionRoot.append(label);
 }
 syncPrecision();precisionDialog.showModal();
});
alignTarget.addEventListener('change',syncPrecision);distributionRoot.addEventListener('change',syncPrecision);
for(const button of alignButtons)button.addEventListener('click',()=>{
 const next=alignmentResult(button);if(!next||next===stageLayout)return;
 commitStageLayout(next,'Align '+viewNames[stageSelected]+' '+button.textContent);syncPrecision();precisionStatus.textContent='Aligned '+viewNames[stageSelected]+'.';
});
for(const axis of ['x','y'] as const)input('stage-distribute-'+axis).addEventListener('click',()=>{
 const next=distributionResult(axis);if(!next||next===stageLayout)return;
 commitStageLayout(next,'Distribute '+(axis==='x'?'horizontally':'vertically'));syncPrecision();precisionStatus.textContent='Distributed '+distributionViews().length+' layers.';
});

stageFormat.addEventListener('change',()=>{
 cancelStageGesture();const format:StageFormat=stageFormat.value==='portrait'?'portrait':'landscape';
 if(format!==stageLayout.format)commitStageLayout(switchStageFormat(stageLayout,format),'Change stage format');
});
input('stage-compositions-open').addEventListener('click',()=>{
 cancelStageGesture();compositionFeedback.textContent='';compositionName.value='';
 templateSelect.value='';templateBoth.checked=false;syncTemplatePreview();
 rebuildCompositions();compositionsDialog.showModal();
});
compositionSelect.addEventListener('change',()=>{
 compositionLoad.disabled=compositionDelete.disabled=!compositionSelect.value;
 compositionFeedback.textContent='';
});
input('stage-composition-save').addEventListener('click',()=>{
 try{
  const next=saveStageComposition(stageCompositions,compositionName.value,stageLayout);
  persistCompositions(next);const name=next.at(-1)!.name;
  rebuildCompositions(name);compositionName.value='';compositionFeedback.textContent='Saved '+name+'.';
 }catch(error){compositionFeedback.textContent=error instanceof Error?error.message:'Could not save composition.';}
});
compositionLoad.addEventListener('click',()=>{
 const item=stageCompositions.find(item=>item.name===compositionSelect.value);if(!item)return;
 cancelStageGesture();
 if(JSON.stringify(item.layout)!==JSON.stringify(stageLayout))commitStageLayout(restoreStageLayout(item.layout),'Load '+item.name);
 compositionsDialog.close();notify('Loaded composition: '+item.name);
});
compositionDelete.addEventListener('click',()=>{
 const name=compositionSelect.value;if(!name)return;
 try{persistCompositions(removeStageComposition(stageCompositions,name));rebuildCompositions('');compositionFeedback.textContent='Removed '+name+'. Current arrangement is unchanged.';}
 catch(error){compositionFeedback.textContent=error instanceof Error?error.message:'Could not remove composition.';}
});
const localBackdrop=createLocalBackdrop({onChange:url=>{
  if(url){compositeImage.src=url;compositeImage.hidden=false;}
  else{compositeImage.removeAttribute('src');compositeImage.hidden=true;}
  clearPreviewImage.disabled=!url;
}});
input('choose-preview-image').addEventListener('click',()=>compositeFile.click());
compositeFile.addEventListener('change',async()=>{
  const file=compositeFile.files?.[0];compositeFile.value='';
  if(file&&!await localBackdrop.select(file))notify('Image not usable. Choose a PNG, JPEG or WebP under 16 MiB and 16 megapixels.');
});
clearPreviewImage.addEventListener('click',()=>localBackdrop.clear());
const canvasPresets=new Set(['1920x1080','1280x720','720x1280','1080x1920','420x900','1920x180']);
const stages=Object.fromEntries(TAB_VIEWS.map(view=>[view,previewFrames[view].parentElement!])) as Record<OverlayEditorView,HTMLElement>;
function fitCanvas(view:OverlayEditorView){
  const stage=stages[view],box=stage.parentElement!,value=composite?compositeCanvas:canvases[view];
  const size=composite?stageRegionSize(stageRegion(view),value.width,value.height):value;
  const scale=fitPreviewScale(box.clientWidth,box.clientHeight,size.width,size.height);
  if(value.mode==='fixed'&&scale>0)stage.style.setProperty('--preview-scale',String(scale));
  if(view===selectedView&&box.clientWidth>0&&box.clientHeight>0){
    canvasScale.textContent=value.mode==='fixed'
      ?value.width+' × '+value.height+' px · '+Math.round(scale*100)+'%'
      :Math.round(stage.clientWidth)+' × '+Math.round(stage.clientHeight)+' px · Fit panel';
  }
}
function applyCanvas(view:OverlayEditorView){
  const stage=stages[view],value=composite?compositeCanvas:canvases[view];
  stage.dataset.mode=value.mode;stage.dataset.backdrop=composite?'transparent':value.backdrop;
  const size=composite?stageRegionSize(stageRegion(view),value.width,value.height):value;
  stage.style.width=value.mode==='fixed'?size.width+'px':'';
  stage.style.height=value.mode==='fixed'?size.height+'px':'';
  fitCanvas(view);
}
function syncCanvasControls(){
  const value=composite?compositeCanvas:canvases[selectedView],size=value.width+'x'+value.height;
  canvasSize.disabled=composite;
  input('composite-backdrop-controls').hidden=!composite;
  canvasSize.value=value.mode==='responsive'?'responsive':canvasPresets.has(size)?size:'custom';
  canvasWidth.value=String(value.width);canvasHeight.value=String(value.height);
  canvasDimensions.hidden=canvasSize.value!=='custom';
  canvasBackdrop.value=value.backdrop;
  fitCanvas(selectedView);
}
function commitCanvas(patch:Partial<PreviewCanvas>){
  if(composite){
    compositeCanvas={...compositeCanvas,backdrop:compositePreviewCanvas(patch.backdrop??compositeCanvas.backdrop).backdrop};
    compositeStage.dataset.backdrop=compositeCanvas.backdrop;
    for(const view of TAB_VIEWS)applyCanvas(view);
    syncCanvasControls();return;
  }
  canvases[selectedView]=normalizePreviewCanvas({...canvases[selectedView],...patch});
  saveObject(CANVAS_KEY,canvases);
  applyCanvas(selectedView);syncCanvasControls();
}
canvasSize.addEventListener('change',()=>{
  if(canvasSize.value==='custom'){canvasDimensions.hidden=false;return;}
  if(canvasSize.value==='responsive'){commitCanvas({mode:'responsive'});return;}
  const [width,height]=canvasSize.value.split('x').map(Number);
  commitCanvas({mode:'fixed',width,height});
});
const commitCustom=()=>{
  if(!canvasWidth.checkValidity()||!canvasHeight.checkValidity()){canvasWidth.reportValidity();canvasHeight.reportValidity();return;}
  if(!canvasWidth.value||!canvasHeight.value)return;
  commitCanvas({mode:'fixed',width:canvasWidth.valueAsNumber,height:canvasHeight.valueAsNumber});
};
input('preview-apply-size').addEventListener('click',commitCustom);
for(const field of [canvasWidth,canvasHeight])field.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();commitCustom();}});
canvasBackdrop.addEventListener('change',()=>commitCanvas({backdrop:canvasBackdrop.value as PreviewCanvas['backdrop']}));
const canvasObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
  for(const entry of entries)for(const view of TAB_VIEWS)if(stages[view].parentElement===entry.target)fitCanvas(view);
}):undefined;
for(const view of TAB_VIEWS){applyCanvas(view);canvasObserver?.observe(stages[view].parentElement!);}

function publishBrowserPreviewPacket(source:ViewerSource,packet:BrowserPreviewPacket,frame?:HTMLIFrameElement){
  if(!hostedLive)return;
  for(const target of frame?[frame]:Object.values(previewFrames)){
    if(target.src!=='about:blank')target.contentWindow?.postMessage({type:'overlay-kit-preview-live-packet',source,packet},location.origin);
  }
}
function sendHostedSources(reconnect?:ViewerSource,frame?:HTMLIFrameElement){
  if(!hostedLive)return;
  for(const target of frame?[frame]:Object.values(previewFrames)){
    if(target.src==='about:blank')continue;
    target.contentWindow?.postMessage({type:'overlay-kit-preview-sources',
      sources:previewSources(),reconnect},location.origin);
    for(const source of selectedHostedSources){
      const current=sourceStatuses.get(sourceKey(source));
      if(current)publishBrowserPreviewPacket(source,{type:'status',value:current},target);
    }
  }
}

// The iframe may finish loading before its asynchronous live listeners exist.
 // Only hydrate after its explicit readiness message; snapshots never replay alerts.
function onPreviewLiveReady(event:MessageEvent){
  if(!hostedLive||event.origin!==location.origin||event.data?.type!=='overlay-kit-preview-live-ready')return;
  const frame=Object.values(previewFrames).find(f=>f.contentWindow===event.source&&f.src!=='about:blank'&&f.contentDocument?.URL===f.src);
  if(!frame)return;
  sendHostedSources(undefined,frame);
  if(frame===events)for(const source of selectedHostedSources){
    if(!hasLiveSourceIntent(sourceStatuses.get(sourceKey(source))?.state))continue;
    for(const signal of editorRewards.snapshot(source))publishBrowserPreviewPacket(source,{type:'signal',value:signal},frame);
  }
}
window.addEventListener('message',onPreviewLiveReady);

let eventPlayback:EventPlaybackState|null=null;
const playbackControls=input('event-playback-controls');
const playbackPause=input<HTMLButtonElement>('event-pause');
const playbackSkip=input<HTMLButtonElement>('event-skip');
const playbackReplay=input<HTMLButtonElement>('event-replay');
const playbackStatus=input('event-playback-status');
const historySelect=input<HTMLSelectElement>('event-history-select');
const historyReplay=input<HTMLButtonElement>('event-history-replay');
const historyCount=input('event-history-count');
const historyHint=input('event-history-hint');
let renderedHistory='';
function syncEventHistory(state:EventPlaybackState|null){
  const history=state?.history??[],key=JSON.stringify(history);
  if(key!==renderedHistory){
    renderedHistory=key;
    const selected=historySelect.value;
    historySelect.replaceChildren();
    for(const entry of history){
      const option=document.createElement('option');
      option.value=String(entry.id);
      const date=new Date(entry.shownAtMs);
      const when=Number.isFinite(date.getTime())?date.toLocaleTimeString():'Unknown time';
      option.textContent=when+' · '+entry.title+' — '+entry.message;
      option.title=[entry.platform,entry.channel,entry.tier?'Tier '+entry.tier:'',entry.message].filter(Boolean).join(' · ');
      historySelect.append(option);
    }
    if(history.some(e=>String(e.id)===selected))historySelect.value=selected;
    else if(history.length)historySelect.selectedIndex=0;
    historyCount.textContent='('+history.length+'/25)';
  }
  historySelect.disabled=!history.length;
  historyReplay.disabled=!state||state.active||!historySelect.value;
  historyHint.textContent=state?.active?'Finish or skip the active alert before replaying an older one.':history.length?'Replay uses current alert settings.':'No alerts presented yet.';
}
function validHistory(value:unknown):value is EventHistoryEntry[]{
  if(!Array.isArray(value)||value.length>25)return false;
  const ids=new Set<number>();
  return value.every(e=>{
    if(!e||!Number.isSafeInteger(e.id)||e.id<=0||ids.has(e.id)||!Number.isSafeInteger(e.shownAtMs)||e.shownAtMs<0||!ALERT_KINDS.includes(e.kind)||
      typeof e.title!=='string'||e.title.length>256||typeof e.message!=='string'||e.message.length>512||
      !['tier','platform','channel'].every(k=>e[k]===undefined||(typeof e[k]==='string'&&e[k].length<=64)))return false;
    ids.add(e.id);return true;
  });
}
function syncEventPlayback(){
  playbackControls.hidden=selectedView!=='events';
  const ready=enabledPreviews.events&&events.dataset.previewReady==='true';
  const state=ready?eventPlayback:null;
  playbackPause.textContent=state?.paused?'Resume':'Pause';
  playbackPause.disabled=!state;
  playbackSkip.disabled=!state?.active;
  playbackReplay.disabled=!state?.canReplay;
  syncEventHistory(state);
  playbackStatus.textContent=state?(state.paused?'Paused':state.active?'Playing':'Idle')+' · '+state.pending+' waiting':ready?'Connecting preview…':'Preview unavailable';
}
function sendEventControl(action:'pause'|'resume'|'skip'|'replay'|'state'|'replay-history',id?:number){
  if(!enabledPreviews.events||events.dataset.previewReady!=='true')return;
  events.contentWindow?.postMessage({type:'overlay-kit-event-control',action,...(id!==undefined?{id}:{})},location.origin);
}
const onEventPlaybackState=(event:MessageEvent)=>{
  if(event.origin!==location.origin||event.source!==events.contentWindow||!enabledPreviews.events||events.dataset.previewReady!=='true'||event.data?.type!=='overlay-kit-event-state')return;
  const state=event.data.state;
  if(!state||typeof state.paused!=='boolean'||typeof state.active!=='boolean'||typeof state.canReplay!=='boolean'||!Number.isInteger(state.pending)||state.pending<0||state.pending>24||!validHistory(state.history))return;
  eventPlayback=state;syncEventPlayback();
};
window.addEventListener('message',onEventPlaybackState);
playbackPause.addEventListener('click',()=>sendEventControl(eventPlayback?.paused?'resume':'pause'));
playbackSkip.addEventListener('click',()=>sendEventControl('skip'));
playbackReplay.addEventListener('click',()=>sendEventControl('replay'));
historySelect.addEventListener('change',()=>syncEventHistory(eventPlayback));
historyReplay.addEventListener('click',()=>{const id=Number(historySelect.value);if(eventPlayback&&!eventPlayback.active&&Number.isSafeInteger(id)&&id>0)sendEventControl('replay-history',id);});

for(const frame of Object.values(previewFrames))frame.addEventListener('load',()=>{
  if(frame.src!=='about:blank'&&frame.contentDocument?.URL===frame.src){frame.dataset.previewReady='true';sendHostedSources(undefined,frame);if(frame===events){eventPlayback=null;syncEventPlayback();sendEventControl('state');}}
});
function refresh(only?: OverlayEditorView,forceReload=false,reveal?:LookReveal,revealViews:readonly OverlayEditorView[]=[]) {
  closeWallDial(!!only&&only!=='wall');
  // Other settings, preset loads and source reloads supersede transient input.
  cancelRangePreview(!!only&&transientView!==only);
  const make = (path: string, view: OverlayEditorView, preview: boolean) => {
    const parts = new URLSearchParams(writeOptions(resolvedPalette(current[view],view), view));
    if (preview) parts.set('preview', '1');
    if(!liveCapabilityKnown||(preview&&directBrowserLive&&!livePreview.checked))parts.set('live','0');
    const search=parts.toString();
    const url=path+(search?'?'+search:'');
    const scoped=hostedLive ? withViewerSources(url,preview?previewSources():selectedHostedSources) : url;
    const native=readChatterinoEndpoint(location.hash);
    // Keep the capability out of preview iframe URLs, presets and backups.
    // Preview frames receive the editor's parent packets; only explicit
    // viewer links need the secret in their local URL fragment.
    const preferred=!preview&&directBrowserLive?providerLink(scoped):scoped;
    return !preview&&native?preferred+'#chatterino='+encodeURIComponent(native):preferred;
  };
  linkWall.href = make('wall.html', 'wall', false);
  linkChat.href = make('chat.html', 'chat', false);
  linkAvatars.href = make('avatars.html', 'avatars', false);
  linkEvents.href = make('events.html', 'events', false);
  syncFastStageOutput();syncStageSyncPanel();
  queueStageSync(reveal);
  if(browserProfileCapability)syncProfilePanel();
  for(const view of TAB_VIEWS){
    const frame=previewFrames[view];
    if(!enabledPreviews[view]){suspendPreviewFrame(frame);if(view==='events')eventPlayback=null;continue;}
    if(!only||only===view)updatePreviewFrame(frame,make(view+'.html',view,true),resolvedPalette(current[view],view),location.origin,forceReload,revealViews.includes(view)?reveal:undefined,stageLayout.order.indexOf(view));
  }
  if(events.dataset.previewReady!=='true')eventPlayback=null;
  syncEventPlayback();
}
function filter() {
  const term = search.value.toLowerCase().trim();
  const visible = new Set(optionsForEditor(selectedView, true, term).map(def => def.key));
  for (const section of sections.values()) {
    let any = false;
    for (const row of Array.from(section.querySelectorAll<HTMLElement>('.option-row'))) {
      const key=row.dataset.optionKey as keyof OverlayOptions;
      const matched = visible.has(key) && isOptionApplicable(key,settings);
      row.hidden = !matched;
      if(key==='motion'&&!matched)closeWallDial();
      if(!matched)rulePreviewStops.get(key)?.();
      if (matched) any = true;
    }
    section.hidden = !any;
    disclosures.reveal(section,any&&Boolean(term));
  }
}
function setMobilePanel(mode: 'preview' | 'settings') {
  studio.dataset.mobilePanel = mode;
}
showSettings.addEventListener('click', () => setMobilePanel('settings'));
showPreview.addEventListener('click', () => setMobilePanel('preview'));

function syncPreviewAvailability(){
  let count=0;
  for(const view of TAB_VIEWS){
    const enabled=enabledPreviews[view],card=previewCards[view];
    if(enabled)count++;
    editorButtons[view].dataset.enabled=String(enabled);
    if(card){
      card.dataset.enabled=String(enabled);
      card.querySelector<HTMLElement>('.preview-disabled')!.hidden=enabled;
    }
    previewFrames[view].hidden=!enabled;
  }
  previewGrid.style.setProperty('--enabled-preview-count',String(Math.max(1,count)));
  input<HTMLButtonElement>('copy-stage-url').disabled=count===0;
  syncFastStageOutput();
  downloadStageButton.disabled=downloadFastStageButton.disabled=count===0||downloadingStage;
  if(stageGesture&&!enabledPreviews[stageGesture.view])cancelStageGesture();
  renderStageArrangement();
  input('preview-empty').hidden=!(comparing||composite)||count>0;
  for(const id of ['send-sample','send-burst','send-metadata','send-hype','send-engagement','send-rich-reward','send-avatar-celebration'])input<HTMLButtonElement>(id).disabled=!enabledPreviews[selectedView];
  syncEventPlayback();
  syncProfilePanel();
}
function setEditor(view: OverlayEditorView) {
  closeWallDial();
  if(view!==selectedView)editHistories[selectedView].seal();
  cancelRangePreview();
  current[selectedView] = settings;
  selectedView = view;
  settings = current[view];
  syncControls();
  rebuildPresets();
  // Top workspace tabs always navigate back to the canvas on narrow screens.
  setMobilePanel('preview');
  for (const key of TAB_VIEWS) {
    const chosen = key === view;
    editorButtons[key].setAttribute('aria-selected', String(chosen));
    editorButtons[key].tabIndex = chosen ? 0 : -1;
    const card = previewCards[key];
    if (card) {
      card.dataset.active = String(chosen);
      card.style.order = chosen ? '0' : '1';
    }
  }
  input<HTMLButtonElement>('send-metadata').hidden=view!=='chat';
  input<HTMLButtonElement>('send-hype').hidden=view!=='events';
  input<HTMLButtonElement>('send-avatar-celebration').hidden=view!=='avatars';
  input<HTMLButtonElement>('send-engagement').hidden=view!=='events';
  input<HTMLButtonElement>('send-rich-reward').hidden=view!=='events';
  input<HTMLButtonElement>('send-sample').textContent = view==='events' ? 'Send test notification ↗' : 'Send emote + message ↗';
  input<HTMLButtonElement>('send-burst').textContent = view==='events' ? 'Queue 5 test alerts' : 'Send sample burst';
  workspace.setAttribute('aria-labelledby', editorButtons[view].id);
  previewGrid.dataset.focus = view;
  input('inspector-context').textContent=viewNames[view]+' · selected overlay';
  syncInspectorOutput();
  syncPreviewAvailability();
  syncCanvasControls();
  syncHistory();
  input('presets-title').textContent=viewNames[view]+' presets';
  resetConfirmation.hidden=true;
  try { localStorage.setItem(EDITOR_VIEW_KEY, view); } catch { /* optional persistence */ }
  filter();
}
function setComposite(enabled:boolean){
  cancelStageGesture();
  composite=enabled;
  if(!enabled)arranging=false;
  if(enabled)comparing=false;
  previewGrid.dataset.composite=String(composite);
  previewGrid.dataset.compare=String(comparing);
  compositeButton.setAttribute('aria-pressed',String(composite));
  compareButton.setAttribute('aria-pressed',String(comparing));
  compositeBackdrop.hidden=!composite;
  setMobilePanel('preview');
  applyStageFormat();
  syncPreviewAvailability();syncCanvasControls();
}
compositeButton.addEventListener('click',()=>setComposite(!composite));
const moreStudioTools=input<HTMLButtonElement>('studio-more-tools'),studioCanvasTools=input('preview-canvas-tools');
moreStudioTools.addEventListener('click',()=>{
 const expanded=moreStudioTools.getAttribute('aria-expanded')!=='true';
 moreStudioTools.setAttribute('aria-expanded',String(expanded));
 studioCanvasTools.dataset.moreTools=String(expanded);
});

function syncInspectorOutput(){input<HTMLButtonElement>('inspector-download-source').disabled=!!document.querySelector<HTMLButtonElement>('[data-download-view="'+selectedView+'"]')?.disabled;}
input('inspector-copy-source').addEventListener('click',()=>input<HTMLAnchorElement>(selectedView+'-url').click());
input('inspector-download-source').addEventListener('click',()=>document.querySelector<HTMLButtonElement>('[data-download-view="'+selectedView+'"]')?.click());
input('inspector-open-stage').addEventListener('click',()=>{setComposite(true);});

function toggleComparison() {
  if(composite)setComposite(false);
  comparing = !comparing;
  setMobilePanel('preview');
  previewGrid.dataset.compare = String(comparing);
  syncPreviewAvailability();
  compareButton.setAttribute('aria-pressed', String(comparing));
  compareButton.title = comparing ? 'Show focused preview' : 'Compare overlay previews';
}
function presetRecords() {
  return {
    wall:Object.fromEntries(custom.wall),
    chat:Object.fromEntries(custom.chat),
    avatars:Object.fromEntries(custom.avatars),
    events:Object.fromEntries(custom.events),
  };
}
function savePresets() {
  saveObject(FILE_KEY, {version:OPTIONS_VERSION,format:'per-overlay',paletteInheritance:1,presets:presetRecords()});
}
input<HTMLButtonElement>('confirm-reset').addEventListener('click', () => {
  if(resetConfirmation.hidden)return;
  resetConfirmation.hidden=true;resetButton.focus();
  // Reset only the selected overlay, leaving the other untouched.
  settings = normalizeOptions(DEFAULT_OPTIONS);
  rebuildPresets();
  syncControls();
  recordEdit('Restore defaults');persistCurrent();
  refresh(selectedView);
  notify('Restored ' + (selectedView === 'wall' ? 'Emote Wall' : selectedView === 'avatars' ? 'Avatars' : selectedView === 'events' ? 'Events' : 'Chat') + ' defaults. Named presets were kept.');
});
presetSelect.addEventListener('change',syncPresetActions);
loadPresetButton.addEventListener('click', () => {
  const selected = presetSelect.value;
  if (selected.startsWith('built-in:')) {
    const preset = PRESETS[selected.slice(9) as keyof typeof PRESETS];
    if (preset) settings = normalizeOptions(preset);
  } else if (selected.startsWith('curated:')) {
    const preset=getViewPreset(selectedView,selected.slice(8));
    if(!preset)return;
    // Preserve channel-specific moderation while applying a curated full view configuration.
    settings=normalizeOptions({...preset.settings,chatIgnoredUsers:settings.chatIgnoredUsers,wallIgnoredUsers:settings.wallIgnoredUsers,avatarIgnoredUsers:settings.avatarIgnoredUsers,eventSpeechVoice:settings.eventSpeechVoice});
  } else if (selected.startsWith('custom:')) {
    const preset = custom[selectedView].get(selected.slice(7));
    if (preset) settings = normalizeOptions(preset);
  } else return;
  syncControls();
  recordEdit('Load preset: '+selected.slice(selected.indexOf(':')+1));persistCurrent();
  refresh(selectedView);
  notify('Loaded preset into the selected overlay.');
});
input<HTMLButtonElement>('save-preset').addEventListener('click', () => {
  const name = nameInput.value.trim();
  if (!name || name.length > 40 || Object.hasOwn(PRESETS, name)) {
    notify('Enter a unique preset name (up to 40 characters).'); return;
  }
  custom[selectedView].set(name, normalizeOptions(settings));
  savePresets();
  rebuildPresets('custom:' + name);
  notify('Saved local preset: ' + name);
});
deletePresetButton.addEventListener('click', () => {
  if (!presetSelect.value.startsWith('custom:')) return notify('Choose a saved custom preset to delete.');
  const name = presetSelect.value.slice(7);
  custom[selectedView].delete(name);
  savePresets();
  rebuildPresets();
  notify('Deleted local preset: ' + name);
});
exportAllButton.addEventListener('click', () => {
  current[selectedView]=settings;
  const backup=createEditorBackup(current,presetRecords(),selectedView,{layout:stageLayout,compositions:stageCompositions},lookKits);
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='overlay-kit-user-settings.json';
  link.click();
  URL.revokeObjectURL(url);
  notify('Exported overlay settings, presets, stage compositions and Look Kits.');
});
importAllButton.addEventListener('click',()=>importAllFile.click());
importAllFile.addEventListener('change',async event=>{
  const file=(event.target as HTMLInputElement).files?.[0];
  if(!file)return;
  try{
    if(file.size>524288)throw Error('User settings backup is too large.');
    const backup=parseEditorBackup(JSON.parse(await file.text()) as unknown);
    lookHistory.clear();
    for(const view of TAB_VIEWS){
      current[view]=backup.settings[view];
      editHistories[view]=createEditorHistory(current[view]);
      custom[view].clear();
      for(const [name,preset] of Object.entries(backup.presets[view]))custom[view].set(name,preset);
    }
    if(backup.stage){
      stageSyncSession.stop();cancelStageGesture();stageLayout=backup.stage.layout;stageHistory=createEditorHistory(stageLayout);
      persistStage();stageCompositions=backup.stage.compositions;saveObject(STAGE_COMPOSITIONS_KEY,stageCompositions);
      rebuildCompositions('');applyStageFormat();
    }
    if(backup.lookKits!==undefined){persistLookKits(backup.lookKits);rebuildLooks('');}
    selectedView=backup.activeView;
    settings=current[selectedView];
    savePresets();
    persistCurrent();
    setEditor(selectedView);
    refresh();
    notify('Imported overlay settings and presets'+(backup.stage?' and stage compositions':'')+' from '+file.name+'.');
  }catch(error){
    notify(error instanceof Error?error.message:'Could not import user settings.');
  }finally{
    importAllFile.value='';
  }
});
editorButtons.wall.addEventListener('click', () => setEditor('wall'));
editorButtons.chat.addEventListener('click', () => setEditor('chat'));
editorButtons.avatars.addEventListener('click', () => setEditor('avatars'));
editorButtons.events.addEventListener('click', () => setEditor('events'));
// A real tablist: arrow keys move focus and activate the matching workspace.
const VIEW_ORDER = TAB_VIEWS;
for (const [index, view] of VIEW_ORDER.entries()) {
  editorButtons[view].addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const offset = event.key === 'ArrowRight' ? 1 : -1;
    const next = VIEW_ORDER[(index + offset + VIEW_ORDER.length) % VIEW_ORDER.length]!;
    setEditor(next);
    editorButtons[next].focus();
  });
}
compareButton.addEventListener('click', toggleComparison);
search.addEventListener('input', filter);

let sequence = 200;
const simRate=input<HTMLSelectElement>('sim-rate'),simDuration=input<HTMLSelectElement>('sim-duration'),simContent=input<HTMLSelectElement>('sim-content');
const simToggle=input<HTMLButtonElement>('sim-toggle'),simStatus=input('sim-status');
let lastSimStatus=0;
const simulator=createPreviewSimulator(()=>{
  const message=sampleMessage(sequence++);
  message.id='sim-'+message.id;
  message.sourceId='preview:simulator';
  message.user={...message.user,name:'Viewer '+sequence%120,username:'sim_viewer_'+sequence%120,id:'sim-'+sequence%120};
  if(simContent.value==='text')message.parts=message.parts.filter(part=>part.type==='text');
  if(simContent.value==='emotes'){
    const artwork=message.parts.filter(part=>part.type==='emote');
    message.parts=[...artwork,...artwork,...artwork];
  }
  for(const view of ['chat','wall','avatars'] as const){
    const frame=previewFrames[view];
    if(enabledPreviews[view]&&frame.dataset.previewReady==='true')frame.contentWindow?.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);
  }
},(running,sent,total)=>{
  const now=performance.now();
  if(running&&sent>0&&now-lastSimStatus<250)return;
  lastSimStatus=now;
  simToggle.textContent=running?'Stop simulation':'Start simulation';
  simStatus.textContent=running?sent+' / '+total+' generated':total?sent+' / '+total+' generated · '+(sent===total?'complete':'stopped'):'Idle';
  for(const field of [simRate,simDuration,simContent])field.disabled=running;
});
simToggle.addEventListener('click',()=>{
  if(simulator.running()){simulator.stop();return;}
  if(!(['chat','wall','avatars'] as const).some(view=>enabledPreviews[view]&&previewFrames[view].dataset.previewReady==='true')){
    notify('Enable a ready chat, wall or avatar preview first.');return;
  }
  simulator.start(Number(simRate.value),Number(simDuration.value));
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&simulator.running())simulator.stop();});

const sendSampleChat=(message:ReturnType<typeof sampleMessage>)=>{
  message.sourceId='preview:simulator';
  for(const view of ['chat','wall','avatars'] as const){
    const frame=previewFrames[view];
    if(enabledPreviews[view]&&frame.dataset.previewReady==='true')frame.contentWindow?.postMessage({type:'overlay-kit-simulated-chat',message},location.origin);
  }
};
let richRewardStep=0;
input<HTMLButtonElement>('send-rich-reward').addEventListener('click',()=>{
  if(selectedView!=='events'||!enabledPreviews.events||events.dataset.previewReady!=='true')return;
  const step=richRewardStep++%4;
  if(step===0?!settings.eventCharityDonations:!settings.eventRewards||(step===1?!settings.eventAutomaticRewards:!settings.eventPowerUps)){
    notify('Enable the corresponding event trigger to preview this notification.');return;
  }
  const signal=sampleSocialSignal(sequence++,step===0?'donation':'reward-redemption');
  if(step===0){signal.charityDonation={campaignId:'preview-fundraiser',name:'Community fundraiser'};signal.measurements={amount:'12.34',currency:'USD'};}
  else if(step===1){signal.reward={kind:'automatic',type:'send_highlighted_message',cost:100,input:'Nice stream!'};delete signal.measurements;}
  else if(step===2){signal.reward={kind:'power-up',type:'celebration'};signal.measurements={bits:150};}
  else {signal.reward={kind:'custom-power-up',id:'preview-spark',title:'Spark',input:'Shine!'};signal.measurements={bits:250};}
  delete signal.message;
  events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal,replace:true},location.origin);
  notify('Synthetic charity or reward notification sent to the Events preview only.');
});
let engagementStep=0,engagementId='';
input<HTMLButtonElement>('send-engagement').addEventListener('click',()=>{
  if(selectedView!=='events'||!enabledPreviews.events||events.dataset.previewReady!=='true')return;
  if(!settings.eventPoll&&!settings.eventPrediction&&!settings.eventGoal&&!settings.eventCharity){notify('Enable an engagement or charity widget first.');return;}
  const step=engagementStep++%4,now=Date.now();
  if(step===0||!engagementId)engagementId='engagement-'+sequence++;
  const phase=step===0?'begin':step===3?'end':'progress';
  const snapshots=[
    {kind:'poll',id:engagementId+'-poll',phase,title:'Next game?',choices:[{id:'a',title:'EarthBound',votes:step*7},{id:'b',title:'Rez',votes:step*3}],expiresAtMs:now+60000,...(step===3?{status:'completed'}:{})},
    {kind:'prediction',id:engagementId+'-prediction',phase:step===2?'lock':phase,title:'Will we clear the stage?',choices:[{id:'yes',title:'Yes',points:step*500,users:step*2},{id:'no',title:'No',points:step*200,users:step}],expiresAtMs:now+60000,...(step===3?{status:'resolved',winnerId:'yes'}:{})},
    {kind:'charity',id:engagementId+'-charity',phase,title:'Community fundraiser',currentMoney:{value:12345+step*10000,decimalPlaces:2,currency:'USD'},targetMoney:{value:50000,decimalPlaces:2,currency:'USD'}},
    {kind:'goal',id:engagementId+'-goal',phase,title:'New followers',goalType:'follower',current:step===3?100:70+step*10,target:100,...(step===3?{achieved:true}:{})},
  ];
  for(const engagement of snapshots)events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal:{schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:'preview-engagement',channelName:'preview',origin:'test'},event:{type:engagement.kind,id:engagement.id+'-'+step,occurredAtMs:now,receivedAtMs:now},engagement}},location.origin);
  notify('Synthetic engagement '+phase+' sent to the Events preview only.');
});
let avatarCelebrationStep=0;
input<HTMLButtonElement>('send-avatar-celebration').addEventListener('click',()=>{
  const frame=previewFrames.avatars;
  if(selectedView!=='avatars'||!enabledPreviews.avatars||frame.dataset.previewReady!=='true')return;
  if(!settings.avatarSocialCelebrations){notify('Enable Social event celebrations first.');return;}
  const step=avatarCelebrationStep++%4;
  const signal=sampleSocialSignal(sequence++,step===0?'raid':step===1?'subscription':'cheer');
  if(step===3){signal.event.type='hype-train';signal.hypeTrain={id:signal.event.id!,phase:'begin',level:1,total:100};}
  frame.contentWindow?.postMessage({type:'overlay-kit-avatar-celebration-preview',signal},location.origin);
  notify('Synthetic creature celebration sent to the Avatars preview only.');
});
let hypeTestStep=0,hypeTestId='';
input<HTMLButtonElement>('send-hype').addEventListener('click',()=>{
  if(selectedView!=='events'||!enabledPreviews.events||events.dataset.previewReady!=='true')return;
  if(!settings.eventHypeTrain){notify('Enable Hype Train widget in Events Presentation first.');return;}
  const now=Date.now(),step=hypeTestStep++%4;
  if(step===0||!hypeTestId)hypeTestId='test-train-'+sequence++;
  const signal={schemaVersion:1,producer:'chatbus',source:{platform:'twitch',channelId:'preview-hype',channelName:'preview',origin:'test'},
    event:{type:'hype-train',id:hypeTestId+'-'+step,occurredAtMs:now,receivedAtMs:now},
    hypeTrain:{id:hypeTestId,phase:step===0?'begin':step===3?'end':'progress',level:step<2?1:2,total:[100,450,700,1200][step],progress:[100,450,200,700][step],goal:step<2?500:1000,expiresAtMs:now+60000}};
  events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal},location.origin);
  notify('Synthetic Hype Train '+(step===0?'started':step===3?'completed':'updated')+' in the Events preview only.');
});
input<HTMLButtonElement>('send-metadata').addEventListener('click',()=>{
  if(selectedView!=='chat'||!enabledPreviews.chat||chat.dataset.previewReady!=='true')return;
  chat.contentWindow?.postMessage({type:'overlay-kit-simulated-chat',message:sampleMetadataMessage(sequence++)},location.origin);
  notify('Synthetic reply, traits and cheer sent only to the Chat preview. Enable their Content controls to display them.');
});

input<HTMLButtonElement>('send-sample').addEventListener('click', () => {
  if(selectedView==='events'){
    events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal:sampleSocialSignal(sequence++)},location.origin);
    notify('Synthetic Event preview sent to the Events pane only.');
    return;
  }
  sendSampleChat(sampleMessage(sequence++,sampleAssets.profiles()));
  if(composite&&enabledPreviews.events&&events.dataset.previewReady==='true')events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal:sampleSocialSignal(sequence++)},location.origin);
  notify('Sample sent to enabled Studio previews only.');
});
input<HTMLButtonElement>('send-burst').addEventListener('click', () => {
  if(selectedView==='events'){
    for(let i=0;i<5;i++)events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal:sampleSocialSignal(sequence++)},location.origin);
    notify('5 synthetic Events queued in the Events preview only.');
    return;
  }
  const profiles=sampleAssets.profiles();
  for (let i = 0; i < 12; i++) sendSampleChat(sampleMessage(sequence++,profiles));
  if(composite&&enabledPreviews.events&&events.dataset.previewReady==='true')events.contentWindow?.postMessage({type:'overlay-kit-event-preview',signal:sampleSocialSignal(sequence++)},location.origin);
  notify('12 synthetic chat events sent to enabled Studio previews only.');
});
const refreshSpeechVoices=()=>{const select=controls.get('eventSpeechVoice');if(select instanceof HTMLSelectElement)updateSpeechVoices(select,settings.eventSpeechVoice);};
window.speechSynthesis?.addEventListener('voiceschanged',refreshSpeechVoices);
window.addEventListener('pagehide', () => {
  closeWallDial(false);
  disclosures.flush();
  stageSyncSession.stop();
  window.speechSynthesis?.removeEventListener('voiceschanged',refreshSpeechVoices);
  auditionAudio.dispose();auditionSpeech.dispose();
  window.removeEventListener('message',onEventPlaybackState);
  window.removeEventListener('message',onPreviewLiveReady);
  cancelRangePreview(false);
  canvasObserver?.disconnect();
  cancelStageGesture();
  simulator.stop();
  for(const timer of copyTimers.values())clearTimeout(timer);copyTimers.clear();
  tabActions.dispose();localBackdrop.dispose(); hostedSession?.dispose();sourceChips.dispose();accountPanel.dispose(); liveFeed?.dispose(); fontPicker?.dispose(); platformPicker.dispose();
}, { once:true });
rebuildPresets();
syncControls();
setEditor(selectedView);
refresh();
