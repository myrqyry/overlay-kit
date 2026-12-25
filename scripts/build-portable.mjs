// Single classic script and stylesheet; never include the editor or local artwork.
import {build} from 'vite';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const destination=resolve(root,process.argv[2]??'dist-pages','portable-overlay.html');
process.env.VITE_OVERLAY_BROWSER_ONLY='1';
process.env.VITE_OVERLAY_PORTABLE='1';
const portablePlugins=()=>[{name:'portable-no-local-dependencies',enforce:'pre',
 resolveId(id){if(id==='./shared-browser-worker-factory')return '\0portable-worker';if(id==='./local-kick-artwork')return '\0portable-artwork';},
 load(id){if(id==='\0portable-worker')return 'export const createSharedBrowserWorker=()=>{throw Error("No worker in local files")}';if(id==='\0portable-artwork')return 'export const localKickArtwork={}';}
 }];
const result=await build({
 configFile:false,root,base:'./',publicDir:false,
 plugins:portablePlugins(),
 esbuild:{legalComments:'inline'},
 build:{write:false,target:'chrome127',lib:{entry:resolve(root,'demo/entry.ts'),name:'OverlayKit',formats:['iife'],fileName:()=> 'portable.js',cssFileName:'portable'},
 rollupOptions:{output:{banner:chunk=>Object.keys(chunk.modules).some(id=>id.includes('/node_modules/gsap/'))?['gsap-core.js','CSSPlugin.js'].map(file=>{
 const header=readFileSync(resolve(root,'node_modules/gsap',file),'utf8').match(/\/\*![\s\S]*?\*\//)?.[0];
 if(!header)throw Error('Missing GSAP copyright header');
 return header;
 }).join('\n'):''}}}
});
const outputs=Array.isArray(result)?result.flatMap(item=>item.output):result.output;
const chunks=outputs.filter(item=>item.type==='chunk'),css=outputs.filter(item=>item.type==='asset'&&item.fileName.endsWith('.css'));
if(chunks.length!==1||css.length!==1||outputs.length!==2||chunks[0].imports.length||chunks[0].dynamicImports.length)throw Error('Portable build must have exactly one self-contained runtime and stylesheet');
const code=chunks[0].code.replace(/<\/script/gi,'<\\/script');
const styles=String(css[0].source).replace(/@import\s+url\(["']?https:\/\/fonts\.googleapis\.com\/css2\?family=Bricolage[^;]+;/g,'').replace(/@import\s*["']https:\/\/fonts\.googleapis\.com\/css2\?family=Bricolage[^;]+;/g,'').replace(/<\/style/gi,'<\\/style');
const notices=JSON.stringify(readFileSync(resolve(root,'THIRD_PARTY_NOTICES.txt'),'utf8')).replaceAll('<','\\u003c');
const license=JSON.stringify(['LICENSE','NOTICE','public/colorway-license.txt','public/css-provider-licenses.txt'].map(file=>readFileSync(resolve(root,file),'utf8'))).replaceAll('<','\\u003c');
const html='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Overlay Kit — Local source</title><style>'+styles+'</style></head><body class="overlay-surface" data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"><main id="overlay-root" aria-label="Overlay"></main><script type="application/json" id="overlay-license">'+license+'</script><script type="application/json" id="overlay-notices">'+notices+'</script><script>'+code+'</script></body></html>';
writeFileSync(destination,html);
console.log('Portable overlay template: '+Buffer.byteLength(html)+' bytes');

// A small stage shell embeds the same single-layer template once on disk.
// Each enabled child receives its own complete renderer document in memory.
const stage=await build({configFile:false,root,base:'./',publicDir:false,plugins:portablePlugins(),esbuild:{legalComments:'inline'},
 build:{write:false,target:'chrome127',lib:{entry:resolve(root,'demo/portable-stage-entry.ts'),name:'OverlayKitStage',formats:['iife'],fileName:()=> 'portable-stage.js'}}});
const stageOutputs=Array.isArray(stage)?stage.flatMap(item=>item.output):stage.output;
if(stageOutputs.length!==1||stageOutputs[0].type!=='chunk'||stageOutputs[0].imports.length||stageOutputs[0].dynamicImports.length)throw Error('Portable stage must have one self-contained shell');
const stageCode=stageOutputs[0].code.replace(/<\/script/gi,'<\\/script');
const embedded=JSON.stringify(html).replaceAll('<','\\u003c');
const nativeStyles=readFileSync(resolve(root,'src/synapse-browser.css'),'utf8');
const stageHtml='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Overlay Kit — Local stage</title><style>html,body,#stage-root{width:100%;height:100%;margin:0;background:transparent;overflow:hidden}#stage-root{position:relative}iframe{position:absolute;border:0;background:transparent;display:block}'+nativeStyles+'</style></head><body><main id="stage-root" aria-label="Overlay stage"></main><script type="application/json" id="portable-stage">__OVERLAY_STAGE__</script><script type="application/json" id="portable-template">'+embedded+'</script><script>'+stageCode+'</script></body></html>';
writeFileSync(resolve(root,process.argv[2]??'dist-pages','portable-stage.html'),stageHtml);
console.log('Portable stage template: '+Buffer.byteLength(stageHtml)+' bytes');

// Fast portable stage: one runtime and stylesheet, no embedded child documents.
const flat=await build({configFile:false,root,base:'./',publicDir:false,plugins:portablePlugins(),esbuild:{legalComments:'inline'},
 build:{write:false,target:'chrome127',lib:{entry:resolve(root,'demo/portable-flat-stage-entry.ts'),name:'OverlayKitFlatStage',formats:['iife'],fileName:()=> 'portable-flat-stage.js',cssFileName:'portable-flat'},
 rollupOptions:{output:{banner:chunk=>Object.keys(chunk.modules).some(id=>id.includes('/node_modules/gsap/'))?['gsap-core.js','CSSPlugin.js'].map(file=>{
 const header=readFileSync(resolve(root,'node_modules/gsap',file),'utf8').match(/\/\*![\s\S]*?\*\//)?.[0];
 if(!header)throw Error('Missing GSAP copyright header');return header;
 }).join('\n'):''}}}});
const flatOutputs=Array.isArray(flat)?flat.flatMap(item=>item.output):flat.output;
const flatChunks=flatOutputs.filter(item=>item.type==='chunk'),flatCss=flatOutputs.filter(item=>item.type==='asset'&&item.fileName.endsWith('.css'));
if(flatChunks.length!==1||flatCss.length!==1||flatOutputs.length!==2||flatChunks[0].imports.length||flatChunks[0].dynamicImports.length)throw Error('Portable flat stage must be self-contained');
const flatCode=flatChunks[0].code.replace(/<\/script/gi,'<\\/script');
const flatStyles=String(flatCss[0].source).replace(/@import\s+url\(["']?https:\/\/fonts\.googleapis\.com\/css2\?family=Bricolage[^;]+;/g,'').replace(/@import\s*["']https:\/\/fonts\.googleapis\.com\/css2\?family=Bricolage[^;]+;/g,'').replace(/<\/style/gi,'<\\/style');
const flatHtml='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Overlay Kit — Fast local stage</title><style>'+flatStyles+'html,body,#stage-root{width:100%;height:100%;margin:0;background:transparent;overflow:hidden}#stage-root{position:relative}</style></head><body><main id="stage-root" aria-label="Overlay stage"></main><script type="application/json" id="portable-stage">__OVERLAY_STAGE__</script><script type="application/json" id="overlay-license">'+license+'</script><script type="application/json" id="overlay-notices">'+notices+'</script><script>'+flatCode+'</script></body></html>';
writeFileSync(resolve(root,process.argv[2]??'dist-pages','portable-flat-stage.html'),flatHtml);
console.log('Portable flat stage template: '+Buffer.byteLength(flatHtml)+' bytes');
