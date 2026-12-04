import {createEventSpeech,localSpeechVoices} from '../src/event-speech';
import {compositePreviewCanvas,createLocalBackdrop} from '../src/preview-canvas';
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
import {ALERT_KINDS,parseEventOverrides,resolveEventVisual,EVENT_VISUAL_DEFAULT,type AlertKind} from '../src/event-overrides';
import {parseEventTemplates,starterEventTemplates} from '../src/event-templates';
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
import {parseTriggerRules,starterTriggerRules,appendRewardRule,rewardTriggerEffects,type TriggerEffect} from '../src/overlay-triggers';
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
          +' · Emotes: '+(detail?.emotes??'idle')+' · Badges: '+(detail?.badges??'idle')
          +(detail?.eventSub?' · EventSub: '+detail.eventSub.reason+' ('+detail.eventSub.active.join(', ')+')':'')
          +(detail?.error?' · '+detail.error:'');
      }).join('; ')
    : directBrowserLive?'Browser-direct Twitch and Kick. YouTube: optional API key in Accounts. TikTok: local relay.':'Twitch and Kick connect directly; YouTube and TikTok use the hosted relay.';
}
async function commandLive(action: 'connect'|SourceAction,target?:ViewerSource) {
  const platform=target?.platform??normalizeViewerPlatform(livePlatform.value)??'twitch';
  if(!supportedLivePlatforms.includes(platform))return;
  const requested=target?.channel??normalizeViewerChannel(liveChannel.value,platform);
  if(!requested){
    liveStatus.textContent=platform==='youtube'
      ? 'Enter a YouTube live video URL or 11-character video ID.'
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
  const option=new Option((source.platform==='twitch'?'Twitch':'Kick')+' · '+source.channel,key);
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
 if((platform==='twitch'||platform==='kick')&&channel)void commandLive('connect',{platform,channel});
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
    liveStatus.textContent=capability.mode==='browser'&&capability.nativeBridge?'Native Chatterino: select matching Twitch/Kick channels. Waiting for OBS events.':directBrowserLive?'Browser-direct Twitch and Kick. YouTube: optional API key in Accounts. TikTok: local relay.':'Twitch and Kick connect directly; YouTube and TikTok use the hosted relay.';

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
      input('source-copy-feedback').textContent=viewNames[link.dataset.view as OverlayEditorView]+' browser-source link copied.';
      clearTimeout(copyTimers.get(link));
      copyTimers.set(link,setTimeout(()=>{label.textContent=original;delete link.dataset.copied;copyTimers.delete(link);},1400));
    }catch{
      manualSourceLink.value=url;
      if(!sourceLinkDialog.open)sourceLinkDialog.showModal();
      manualSourceLink.focus();manualSourceLink.select();
    }
  });
}
// Download the current settings as a single portable snapshot, not a link
// to the editor or a local service. Never copy account credentials.
for(const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-download-view]'))){
 button.addEventListener('click',async()=>{
  const view=button.dataset.downloadView as OverlayEditorView;
  button.disabled=true;
  try{
   if(!liveCapabilityKnown)throw Error('Wait for the live-source check before downloading.');
   const sources=hostedLive?selectedHostedSources:activeLiveSources;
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
   const query=createPortableQuery(view,writeOptions(resolvedPalette(current[view],view),view),sources,{provider:preference,grants});
   const response=await fetch(new URL('portable-overlay.html',location.href));
   if(!response.ok)throw Error('HTML export is unavailable in this build.');
   const html=renderPortableOverlay(await response.text(),view,query);
   const blob=new Blob([html],{type:'text/html;charset=utf-8'});
   const url=URL.createObjectURL(blob);
   const link=document.createElement('a');link.href=url;link.download='overlay-kit-'+view+'.html';
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   notify('Downloaded '+viewNames[view]+' HTML snapshot. Select it using OBS Browser Source → Local File.'+(grants.length?' Paired file: keep it private.':''));
  }catch(error){notify(error instanceof Error?error.message:'HTML download failed.');}
  finally{button.disabled=false;}
 });
}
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
const undoEdit=input<HTMLButtonElement>('undo-edit'),redoEdit=input<HTMLButtonElement>('redo-edit');
function syncHistory(){
  const history=editHistories[selectedView];
  for(const [button,direction,action,shortcut] of [
    [undoEdit,'Undo',history.undoLabel(),'Ctrl+Z'],
    [redoEdit,'Redo',history.redoLabel(),'Ctrl+Shift+Z'],
  ] as const){
    button.disabled=action===undefined;
    const label=action?direction+': '+action:direction+' last overlay edit';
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
const labels = new Map<string, HTMLElement>();
const cueRows=new Map<keyof OverlayOptions,HTMLElement>();
const ruleDiagnostics=new Map<keyof OverlayOptions,()=>void>();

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
  const row = document.createElement(def.kind==='font'||def.kind==='overrides'||def.kind==='trigger-rules'||def.kind==='event-templates'?'div':'label');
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
    row.append(overridesEditor.element);
  }
  const commit = () => {
    cancelRangePreview(false);
    const raw = control instanceof HTMLInputElement && control.type === 'checkbox'
      ? control.checked : control.value;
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
    const updateReport=()=>{
      const parsed=parseTriggerRules(rulesField.value,target);
      report.textContent=parsed.rules.length+' active rules'+(parsed.errors.length?' · '+parsed.errors.length+' invalid (ignored)':'');
      report.dataset.invalid=String(parsed.errors.length>0);
    };
    const load=document.createElement('button');load.type='button';load.textContent='Load examples';
    load.addEventListener('click',()=>{
      rulesField.value=starterTriggerRules(target);
      rulesField.dispatchEvent(new Event('change',{bubbles:true}));
      updateReport();
    });
    actions.append(load);
    for(const kind of ['command','event'] as const){
      const button=document.createElement('button');button.type='button';
      button.textContent=kind==='command'?'Test command':'Test channel event';
      button.addEventListener('click',()=>{
        const rule=parseTriggerRules(String(settings[def.key]),target).rules.find(rule=>rule.kind===kind);
        if(!rule){notify('Add or load a '+kind+' trigger rule first.');return;}
        if(!enabledPreviews[target]){notify('Enable the '+target+' preview to test its rules.');return;}
        previewFrames[target].contentWindow?.postMessage({type:'overlay-kit-trigger-preview',kind,key:rule.key},location.origin);
        notify('Synthetic '+kind+' sent only to the '+target+' preview.');
      });
      actions.append(button);
    }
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
    row.append(actions,picker,report);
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
    actions.append(load);row.append(actions,report);field.addEventListener('input',updateReport);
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
const canvasPresets=new Set(['1920x1080','1280x720','1080x1920','420x900','1920x180']);
const stages=Object.fromEntries(TAB_VIEWS.map(view=>[view,previewFrames[view].parentElement!])) as Record<OverlayEditorView,HTMLElement>;
function fitCanvas(view:OverlayEditorView){
  const stage=stages[view],box=stage.parentElement!,value=composite?compositeCanvas:canvases[view];
  const scale=fitPreviewScale(box.clientWidth,box.clientHeight,value.width,value.height);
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
  stage.style.width=value.mode==='fixed'?value.width+'px':'';
  stage.style.height=value.mode==='fixed'?value.height+'px':'';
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
    compositeCanvas=compositePreviewCanvas(patch.backdrop??compositeCanvas.backdrop);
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
function refresh(only?: OverlayEditorView,forceReload=false) {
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
  if(browserProfileCapability)syncProfilePanel();
  for(const view of TAB_VIEWS){
    const frame=previewFrames[view];
    if(!enabledPreviews[view]){suspendPreviewFrame(frame);if(view==='events')eventPlayback=null;continue;}
    if(!only||only===view)updatePreviewFrame(frame,make(view+'.html',view,true),resolvedPalette(current[view],view),location.origin,forceReload);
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
      if (matched) any = true;
    }
    section.hidden = !any;
    if (any && term) section.open = true;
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
  input('preview-empty').hidden=!(comparing||composite)||count>0;
  for(const id of ['send-sample','send-burst','send-metadata','send-hype','send-engagement','send-rich-reward','send-avatar-celebration'])input<HTMLButtonElement>(id).disabled=!enabledPreviews[selectedView];
  syncEventPlayback();
  syncProfilePanel();
}
function setEditor(view: OverlayEditorView) {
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
  syncPreviewAvailability();
  syncCanvasControls();
  syncHistory();
  input('presets-title').textContent=viewNames[view]+' presets';
  resetConfirmation.hidden=true;
  try { localStorage.setItem(EDITOR_VIEW_KEY, view); } catch { /* optional persistence */ }
  filter();
}
function setComposite(enabled:boolean){
  composite=enabled;
  if(enabled)comparing=false;
  previewGrid.dataset.composite=String(composite);
  previewGrid.dataset.compare=String(comparing);
  compositeButton.setAttribute('aria-pressed',String(composite));
  compareButton.setAttribute('aria-pressed',String(comparing));
  compositeBackdrop.hidden=!composite;
  setMobilePanel('preview');
  for(const view of TAB_VIEWS)applyCanvas(view);
  syncPreviewAvailability();syncCanvasControls();
}
compositeButton.addEventListener('click',()=>setComposite(!composite));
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
  const backup=createEditorBackup(current,presetRecords(),selectedView);
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='overlay-kit-user-settings.json';
  link.click();
  URL.revokeObjectURL(url);
  notify('Exported all overlay settings and user presets.');
});
importAllButton.addEventListener('click',()=>importAllFile.click());
importAllFile.addEventListener('change',async event=>{
  const file=(event.target as HTMLInputElement).files?.[0];
  if(!file)return;
  try{
    if(file.size>524288)throw Error('User settings backup is too large.');
    const backup=parseEditorBackup(JSON.parse(await file.text()) as unknown);
    for(const view of TAB_VIEWS){
      current[view]=backup.settings[view];
      editHistories[view]=createEditorHistory(current[view]);
      custom[view].clear();
      for(const [name,preset] of Object.entries(backup.presets[view]))custom[view].set(name,preset);
    }
    selectedView=backup.activeView;
    settings=current[selectedView];
    savePresets();
    persistCurrent();
    setEditor(selectedView);
    refresh();
    notify('Imported all overlay settings and user presets from '+file.name+'.');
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
  window.speechSynthesis?.removeEventListener('voiceschanged',refreshSpeechVoices);
  auditionAudio.dispose();auditionSpeech.dispose();
  window.removeEventListener('message',onEventPlaybackState);
  window.removeEventListener('message',onPreviewLiveReady);
  cancelRangePreview(false);
  canvasObserver?.disconnect();
  simulator.stop();
  for(const timer of copyTimers.values())clearTimeout(timer);copyTimers.clear();
  tabActions.dispose();localBackdrop.dispose(); hostedSession?.dispose();sourceChips.dispose();accountPanel.dispose(); liveFeed?.dispose(); fontPicker?.dispose(); platformPicker.dispose();
}, { once:true });
rebuildPresets();
syncControls();
setEditor(selectedView);
refresh();
