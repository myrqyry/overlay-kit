/** Selectable reviewed CSS sources. No arbitrary URLs or runtime global CSS. */
export const EXTERNAL_THEME_PROVIDERS={
 'psone-css':{name:'PSone.css',fallback:'psone',url:'https://raw.githubusercontent.com/micah5/PSone.css/c0c302577c2e8d3bbfb82c65d5ba34c4f03b58fc/PSone.css',sha256:'53843a6f1237395118f1137b974ae0004e715008470e150da5b7e8d7010e8348'},
 '98-css':{name:'98.css',fallback:'desktop',url:'https://raw.githubusercontent.com/jdan/98.css/b1d7a907371bbe523d6f64e3af97f714fdbd6d6a/style.css',sha256:'22f66e3d607eb6406b2832ae096716d8c1124d2a8124723adb287402dfdf82fa'},
} as const;
export type ExternalThemeId=keyof typeof EXTERNAL_THEME_PROVIDERS;
export function externalThemeProvider(value:unknown){
 return typeof value==='string'&&Object.hasOwn(EXTERNAL_THEME_PROVIDERS,value)?EXTERNAL_THEME_PROVIDERS[value as ExternalThemeId]:undefined;
}
export const BROADCAST_FRAME_CHOICES=[
 {value:'original',label:'Original'},
 {value:'psone',label:'Memory Card · PS1 RPG'},
 {value:'pixel',label:'Pixel Quest · 8-bit'},
 {value:'desktop',label:'Classic Desktop · 90s'},
 {value:'aero',label:'Glass Horizon · Aero'},
 {value:'hud',label:'Neon Interface · HUD'},
 {value:'risograph',label:'Risograph · Two-ink print'},
 {value:'linocut',label:'Linocut · Carved relief'},
 {value:'cyanotype',label:'Cyanotype · Blueprint'},
 {value:'xerox',label:'Photocopied zine · Toner'},
 {value:'collage',label:'Paper collage · Cut and paste'},
 {value:'psone-css',label:'PSone.css · on demand'},
 {value:'98-css',label:'98.css · on demand'},
] as const;
export type BroadcastFrame=typeof BROADCAST_FRAME_CHOICES[number]['value'];
/** Synchronous built-in or fallback swatch; never fetches for gallery tiles. */
export function applyBroadcastFrame(surface:HTMLElement,value:unknown){
 const frame=externalThemeProvider(value)?.fallback??value;
 if(frame!=='original'&&BROADCAST_FRAME_CHOICES.some(c=>c.value===frame))surface.dataset.broadcastFrame=String(frame);
 else delete surface.dataset.broadcastFrame;
}
