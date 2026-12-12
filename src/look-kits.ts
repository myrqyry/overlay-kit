import {DEFAULT_OPTIONS,normalizeOptions,resolveOverlayPalette,overlayPaletteKey,type OverlayOptions,type OverlayEditorView} from './options';
export type LookState=Record<OverlayEditorView,OverlayOptions>;
const VIEWS=['wall','chat','avatars','events'] as const;
const KEYS={
 wall:['wallPalette','wallStyle','wallColor','wallFinish','wallSize','motion','wallSpeed','wallDistance','wallEnter','wallEnterMs','wallExit','wallExitMs'],
 chat:['chatFrame','chatPalette','font','usernameSize','fontFamily','googleFont','fontWeight','letterSpacing','lineHeight','size','backgroundAlpha','messageBackground','messagePaintBlur','messageOutline','radius','stroke','shadow','edgeFade','edgeFadeStyle','edgeFadeUnit','edgeFadePixels','edgeFadeOpacity','edgeFadeHold','edgeFadeSteps','edgeFadePattern','edgeFadePatternSize','enter','enterMs','exit','exitMs','letterEnter','letterEnterMs','letterExit','smoothReflow','reflowMs'],
 avatars:['avatarPalette','avatarSize','avatarSpecies','avatarActivity','avatarExpressive','avatarLayeredDepth'],
 events:['eventFrame','eventPalette','eventStyle','eventAccent','eventFamily','eventFont','eventMotion','eventMotionMs','eventExit','eventExitMs','eventWidgetStyle','eventWidgetMotion','eventWidgetMotionMs','eventWidgetExit','eventWidgetExitMs'],
} as const satisfies Record<OverlayEditorView,readonly (keyof OverlayOptions)[]>;
export interface LookKit {version:1;name:string;look:Record<OverlayEditorView,Partial<OverlayOptions>>}
const LIMIT=32;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function nameOf(raw:unknown){return typeof raw==='string'&&raw.trim().length>0&&raw.trim().length<=40&&!/[\u0000-\u001f\u007f]/.test(raw)?raw.trim():null;}
function project(view:OverlayEditorView,settings:OverlayOptions):Partial<OverlayOptions>{
 return Object.fromEntries(KEYS[view].map(key=>[key,settings[key]]));
}
export function captureLookKit(rawName:string,settings:LookState,studioPalette:string):LookKit{
 const name=nameOf(rawName);if(!name)throw Error('Enter a look name up to 40 characters.');
 const look=Object.fromEntries(VIEWS.map(view=>[view,project(view,resolveOverlayPalette(normalizeOptions(settings[view]),view,studioPalette))])) as LookKit['look'];
 return {version:1,name,look};
}
export function restoreLookKits(raw:unknown):LookKit[]{
 if(!Array.isArray(raw))return [];
 const seen=new Set<string>(),result:LookKit[]=[];
 for(const item of raw){
  if(!record(item)||item.version!==1||!record(item.look))continue;
  const rawLook=item.look;
  const name=nameOf(item.name);if(!name||seen.has(name)||!VIEWS.every(view=>record(rawLook[view])&&KEYS[view].every(key=>key==='chatFrame'||key==='eventFrame'||Object.hasOwn(rawLook[view] as object,key))))continue;
  try{
   const look=Object.fromEntries(VIEWS.map(view=>[view,project(view,resolveOverlayPalette(normalizeOptions(rawLook[view]),view,'original'))])) as LookKit['look'];
   result.push({version:1,name,look});seen.add(name);
  }catch{continue;}
  if(result.length>=LIMIT)break;
 }
 return result;
}
export function saveLookKit(items:readonly LookKit[],name:string,settings:LookState,palette:string){
 const kit=captureLookKit(name,settings,palette);
 if(items.some(item=>item.name===kit.name))throw Error('A look kit with that name already exists.');
 if(items.length>=LIMIT)throw Error('Save up to 32 look kits; remove one first.');
 return [...items,kit];
}
export function applyLookKit(settings:LookState,kit:LookKit,views:readonly OverlayEditorView[]=VIEWS):LookState{
 const next={...settings};
 for(const view of VIEWS){
  if(!views.includes(view))continue;
  const current=settings[view],look=project(view,normalizeOptions(kit.look[view]));
  if(KEYS[view].some(key=>current[key]!==look[key]))next[view]={...current,...look};
 }
 return next;
}
function builtin(name:string,palette:string,patches:Record<OverlayEditorView,Partial<OverlayOptions>>):LookKit{
 return captureLookKit(name,Object.fromEntries(VIEWS.map(view=>[view,normalizeOptions({...DEFAULT_OPTIONS,...patches[view],[overlayPaletteKey(view)]:palette})])) as LookState,palette);
}
const LOCAL_LOOK_KITS=[
 builtin('Paper Garden','CatppuccinLatte-Peach',{wall:{wallStyle:'cut-paper',wallColor:'warm',wallFinish:'relief',motion:'sway',wallEnter:'unfurl'},chat:{font:28,fontFamily:'rounded',backgroundAlpha:90,radius:9,enter:'soft-land',exit:'tuck'},avatars:{avatarSpecies:'mixed',avatarActivity:'calm'},events:{eventStyle:'chat-paper',eventWidgetStyle:'cut-paper',eventFamily:'rounded',eventMotion:'unfold',eventExit:'tuck'}}),
 builtin('Afterglow Terminal','Carbonfox',{wall:{wallStyle:'holo-foil',wallFinish:'halo',motion:'orbit',wallEnter:'prism-reveal'},chat:{font:24,fontFamily:'mono',backgroundAlpha:86,radius:5,enter:'split-flap',exit:'dissolve'},avatars:{avatarSpecies:'mixed',avatarLayeredDepth:true},events:{eventStyle:'phosphor',eventWidgetStyle:'phosphor',eventFamily:'mono',eventMotion:'glitch-split',eventExit:'afterglow'}}),
 builtin('Daydream','CatppuccinFrappe-Lavender',{wall:{wallStyle:'ink-wash',wallColor:'soft',motion:'float',wallEnter:'pigment-wash'},chat:{font:30,fontFamily:'rounded',backgroundAlpha:72,radius:20,enter:'drift',exit:'float-away'},avatars:{avatarSpecies:'bunny',avatarActivity:'calm',avatarExpressive:true},events:{eventStyle:'soft',eventWidgetStyle:'soft',eventFamily:'rounded',eventMotion:'soft-land',eventExit:'float-away'}}),
 builtin('Memory Card','CatppuccinMocha-Blue',{wall:{wallStyle:'original',wallColor:'original',wallFinish:'relief',motion:'float',wallEnter:'unfurl'},chat:{chatFrame:'psone',fontFamily:'mono',font:26,radius:4,backgroundAlpha:94,enter:'drop',exit:'tuck'},avatars:{avatarSpecies:'mixed',avatarActivity:'calm',avatarLayeredDepth:true},events:{eventFrame:'psone',eventFamily:'mono',eventStyle:'soft',eventWidgetStyle:'soft',eventMotion:'unfold',eventExit:'tuck'}}),
 builtin('Pixel Quest','Gruvbox',{wall:{wallStyle:'original',wallColor:'vivid',wallFinish:'relief',motion:'bounce',wallEnter:'pop'},chat:{chatFrame:'pixel',fontFamily:'mono',font:24,radius:0,backgroundAlpha:96,enter:'scale',exit:'tuck'},avatars:{avatarSpecies:'mixed',avatarActivity:'playful'},events:{eventFrame:'pixel',eventFamily:'mono',eventStyle:'soft',eventWidgetStyle:'soft',eventMotion:'pop',eventExit:'shrink'}}),
 builtin('Classic Desktop','CatppuccinLatte-Blue',{wall:{wallStyle:'original',wallFinish:'relief',motion:'still',wallEnter:'fade'},chat:{chatFrame:'desktop',fontFamily:'system',font:24,radius:0,backgroundAlpha:100,shadow:'none',enter:'none',exit:'none'},avatars:{avatarSpecies:'mixed',avatarActivity:'calm'},events:{eventFrame:'desktop',eventFamily:'system',eventStyle:'soft',eventWidgetStyle:'soft',eventMotion:'rise',eventExit:'fade'}}),
 builtin('Glass Horizon','EtherealY2KAero',{wall:{wallStyle:'holo-foil',wallColor:'soft',wallFinish:'halo',motion:'float',wallEnter:'prism-reveal'},chat:{chatFrame:'aero',fontFamily:'system',font:26,radius:10,backgroundAlpha:78,enter:'soft-land',exit:'float-away'},avatars:{avatarSpecies:'bunny',avatarActivity:'calm',avatarLayeredDepth:true},events:{eventFrame:'aero',eventFamily:'system',eventStyle:'soft',eventWidgetStyle:'soft',eventMotion:'blur-focus',eventExit:'blur-out'}}),
 builtin('Neon Interface','Carbonfox',{wall:{wallStyle:'holo-foil',wallColor:'vivid',wallFinish:'halo',motion:'orbit',wallEnter:'prism-reveal'},chat:{chatFrame:'hud',fontFamily:'mono',font:24,radius:2,backgroundAlpha:90,enter:'split-flap',exit:'dissolve'},avatars:{avatarSpecies:'mixed',avatarActivity:'playful',avatarLayeredDepth:true},events:{eventFrame:'hud',eventFamily:'mono',eventStyle:'soft',eventWidgetStyle:'soft',eventMotion:'glitch-split',eventExit:'afterglow'}}),
 ] as const;
const upstreamKit=(base:LookKit,name:string,frame:OverlayOptions['chatFrame']):LookKit=>({
 ...base,name,look:{...base.look,chat:{...base.look.chat,chatFrame:frame},events:{...base.look.events,eventFrame:frame}},
});
export const BUILTIN_LOOK_KITS=[
 ...LOCAL_LOOK_KITS,
 upstreamKit(LOCAL_LOOK_KITS[3],'PSone.css (on demand)','psone-css'),
 upstreamKit(LOCAL_LOOK_KITS[5],'98.css (on demand)','98-css'),
] as const;

/** Audition baseline appearance without allowing sample events to morph it. */
export function lookPreviewSettings(settings:LookState,palette:string):LookState{
 const next=Object.fromEntries(VIEWS.map(view=>[view,{...resolveOverlayPalette(settings[view],view,palette)}])) as LookState;
 Object.assign(next.wall,{wallCueGroup:0,wallTriggerRules:'',wallChorus:false});
 Object.assign(next.chat,{chatCueGroup:0,chatTriggerRules:''});
 next.avatars.avatarCueGroup=0;next.events.eventCueGroup=0;
 return next;
}
