import {parseEventOverrides,type EventOverride} from './event-overrides';
import {restoreLookKits,type LookKit} from './look-kits';
import {normalizeOptions,OPTIONS_VERSION,optionsForEditor,type OverlayEditorView,type OverlayOptions} from './options';
import {parseStageWorkspace,type StageWorkspace} from './stage-compositions';

export type EditorSettingsState=Record<OverlayEditorView,OverlayOptions>;
export type EditorPresetRecords=Record<OverlayEditorView,Record<string,OverlayOptions>>;
export type SparseViewOptions=Partial<Omit<OverlayOptions,'eventOverrides'> & {eventOverrides:EventOverride[]}>;

export const BACKUP_SCHEMA_VERSION=2 as const;
export type BackupSchemaVersion=typeof OPTIONS_VERSION|typeof BACKUP_SCHEMA_VERSION;

export interface OverlayKitUserSettingsBackup {
  version:typeof OPTIONS_VERSION;
  kind:'overlay-kit-user-settings';
  activeView:OverlayEditorView;
  settings:EditorSettingsState;
  presets:EditorPresetRecords;
  stage?:StageWorkspace;
  lookKits?:LookKit[];
}

export interface SparseOverlayKitUserSettingsBackup {
  version:typeof BACKUP_SCHEMA_VERSION;
  kind:'overlay-kit-user-settings';
  activeView:OverlayEditorView;
  settings:Record<OverlayEditorView,SparseViewOptions>;
  presets:Record<OverlayEditorView,Record<string,SparseViewOptions>>;
  stage?:StageWorkspace;
  lookKits?:LookKit[];
  [extra:string]:unknown;
}

const VIEWS=['wall','chat','avatars','events'] as const satisfies readonly OverlayEditorView[];
const isObject=(value:unknown):value is Record<string,unknown> =>
  typeof value==='object'&&value!==null&&!Array.isArray(value);

/** Single-source ownership map derived from OPTION_DEFINITIONS panel scope. */
export const VIEW_KEYS:Readonly<Record<OverlayEditorView,readonly (keyof OverlayOptions)[]>>=Object.freeze({
  wall:Object.freeze(optionsForEditor('wall',false).map(d=>d.key)),
  chat:Object.freeze(optionsForEditor('chat',false).map(d=>d.key)),
  avatars:Object.freeze(optionsForEditor('avatars',false).map(d=>d.key)),
  events:Object.freeze(optionsForEditor('events',false).map(d=>d.key)),
});

/** Strip cross-view keys and emit eventOverrides as a native JSON array (E-21 + E-51). */
export function toSparseViewOptions(view:OverlayEditorView,options:unknown):SparseViewOptions{
  const clean=normalizeOptions(options);
  const out:Record<string,unknown>={};
  for(const key of VIEW_KEYS[view]){
    out[key]=key==='eventOverrides'?parseEventOverrides(clean.eventOverrides):clean[key];
  }
  return out as SparseViewOptions;
}

function normalizePresetRecord(value:unknown):Record<string,OverlayOptions>{
  if(!isObject(value))throw new Error('Expected overlay preset records.');
  const result:Record<string,OverlayOptions>={};
  for(const [name,preset] of Object.entries(value)){
    if(!name.trim()||name.length>40)continue;
    try{result[name]=normalizeOptions(preset);}catch{/* skip invalid saved preset */}
  }
  return result;
}

function migrateV1ToV2(doc:Record<string,unknown>):Record<string,unknown>{
  if(!isObject(doc.settings)||!isObject(doc.presets))
    throw new Error('Expected overlay settings in the user settings backup.');
  const activeView=doc.activeView==='pusher'?'wall':doc.activeView;
  const settings:Record<string,unknown>={};
  const presets:Record<string,unknown>={};
  for(const view of VIEWS){
    if(!isObject(doc.settings[view])||!isObject(doc.presets[view]))
      throw new Error('Expected overlay settings in the user settings backup.');
    settings[view]=toSparseViewOptions(view,doc.settings[view]);
    const viewPresets:Record<string,unknown>={};
    for(const [name,preset] of Object.entries(doc.presets[view])){
      if(!name.trim()||name.length>40)continue;
      try{viewPresets[name]=toSparseViewOptions(view,preset);}catch{/* skip invalid saved preset */}
    }
    presets[view]=viewPresets;
  }
  return {...doc,version:BACKUP_SCHEMA_VERSION,activeView,settings,presets};
}

const BACKUP_MIGRATIONS:Readonly<Record<number,(doc:Record<string,unknown>)=>Record<string,unknown>>>={
  1:migrateV1ToV2,
};

/** Deterministic schema migrator (E-34). Preserves unknown top-level metadata. */
export function migrateBackup(value:unknown,targetVersion:BackupSchemaVersion=BACKUP_SCHEMA_VERSION):Record<string,unknown>{
  if(!isObject(value)||value.kind!=='overlay-kit-user-settings')
    throw new Error('Expected an Overlay Kit all user settings backup.');
  if(typeof value.version!=='number'||!Number.isInteger(value.version))
    throw new Error('Expected an Overlay Kit all user settings backup.');
  if(value.version>targetVersion)
    throw new Error('Unsupported overlay backup version: '+value.version);
  let current:Record<string,unknown>={...value};
  while((current.version as number)<targetVersion){
    const step=BACKUP_MIGRATIONS[current.version as number];
    if(!step)throw new Error('No migration registered from backup version '+String(current.version));
    current=step(current);
  }
  return current;
}

/** Produce a compact v2 backup: sparse view-scoped keys + native eventOverrides arrays. */
export function createSparseEditorBackup(
  settings:EditorSettingsState,
  presets:EditorPresetRecords,
  activeView:OverlayEditorView,
  stage?:StageWorkspace,
  lookKits?:readonly LookKit[],
):SparseOverlayKitUserSettingsBackup{
  const full=createEditorBackup(settings,presets,activeView,stage,lookKits);
  return migrateBackup(full,BACKUP_SCHEMA_VERSION) as SparseOverlayKitUserSettingsBackup;
}

export function createEditorBackup(
  settings:EditorSettingsState,
  presets:EditorPresetRecords,
  activeView:OverlayEditorView,
  stage?:StageWorkspace,
  lookKits?:readonly LookKit[],
):OverlayKitUserSettingsBackup{
  return {
    version:OPTIONS_VERSION,
    kind:'overlay-kit-user-settings',
    activeView,
    ...(stage?{stage:parseStageWorkspace(stage)}:{}),
    ...(lookKits!==undefined?{lookKits:restoreLookKits(lookKits)}:{}),
    settings:{
      wall:normalizeOptions(settings.wall),
      chat:normalizeOptions(settings.chat),
      avatars:normalizeOptions(settings.avatars),
      events:normalizeOptions(settings.events),
    },
    presets:{
      wall:normalizePresetRecord(presets.wall),
      chat:normalizePresetRecord(presets.chat),
      avatars:normalizePresetRecord(presets.avatars),
      events:normalizePresetRecord(presets.events),
    },
  };
}

export function parseEditorBackup(value:unknown):OverlayKitUserSettingsBackup{
  if(!isObject(value)||value.kind!=='overlay-kit-user-settings'||
    (value.version!==OPTIONS_VERSION&&value.version!==BACKUP_SCHEMA_VERSION))
    throw new Error('Expected an Overlay Kit all user settings backup.');
  // A pre-extraction backup may have its active workspace set to the now
  // standalone game. Accept its remaining views; do not put the game back.
  const legacyPusherActive=value.activeView==='pusher';
  if((!VIEWS.includes(value.activeView as OverlayEditorView)&&!legacyPusherActive)||
    !isObject(value.settings)||!isObject(value.presets))
    throw new Error('Expected overlay settings in the user settings backup.');
  for(const view of VIEWS){
    if(!isObject(value.settings[view])||!isObject(value.presets[view]))
      throw new Error('Expected overlay settings in the user settings backup.');
  }
  if(value.lookKits!==undefined&&!Array.isArray(value.lookKits))throw Error("Invalid look kits in backup.");
  return createEditorBackup(
    {
      wall:normalizeOptions(value.settings.wall),
      chat:normalizeOptions(value.settings.chat),
      avatars:normalizeOptions(value.settings.avatars),
      events:normalizeOptions(value.settings.events),
    },
    {
      wall:normalizePresetRecord(value.presets.wall),
      chat:normalizePresetRecord(value.presets.chat),
      avatars:normalizePresetRecord(value.presets.avatars),
      events:normalizePresetRecord(value.presets.events),
    },
    legacyPusherActive?'wall':value.activeView as OverlayEditorView,
    value.stage===undefined?undefined:parseStageWorkspace(value.stage),
    value.lookKits===undefined?undefined:restoreLookKits(value.lookKits),
  );
}
