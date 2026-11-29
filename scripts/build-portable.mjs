// Single classic script and stylesheet; never include the editor or local artwork.
import {build} from 'vite';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const destination=resolve(root,process.argv[2]??'dist-pages','portable-overlay.html');
process.env.VITE_OVERLAY_BROWSER_ONLY='1';
process.env.VITE_OVERLAY_PORTABLE='1';
const result=await build({
 configFile:false,root,base:'./',publicDir:false,
 plugins:[{name:'portable-no-local-dependencies',enforce:'pre',
 resolveId(id){if(id==='./shared-browser-worker-factory')return '\0portable-worker';if(id==='./local-kick-artwork')return '\0portable-artwork';},
 load(id){if(id==='\0portable-worker')return 'export const createSharedBrowserWorker=()=>{throw Error("No worker in local files")}';if(id==='\0portable-artwork')return 'export const localKickArtwork={}';}
 }],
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
const license=JSON.stringify(['LICENSE','NOTICE','public/colorway-license.txt'].map(file=>readFileSync(resolve(root,file),'utf8'))).replaceAll('<','\\u003c');
const html='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Overlay Kit — Local source</title><style>'+styles+'</style></head><body class="overlay-surface" data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"><main id="overlay-root" aria-label="Overlay"></main><script type="application/json" id="overlay-license">'+license+'</script><script type="application/json" id="overlay-notices">'+notices+'</script><script>'+code+'</script></body></html>';
writeFileSync(destination,html);
console.log('Portable overlay template: '+Buffer.byteLength(html)+' bytes');
