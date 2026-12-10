import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const artwork=Object.fromEntries(['badge','smile','heart','hat'].map(name=>['https://fixture.invalid/'+name+'.svg','data:image/svg+xml;base64,'+readFileSync(resolve(import.meta.dirname,'../../..','public/assets',name+'.svg')).toString('base64')]));
await build({entryPoints:[resolve(import.meta.dirname,'relay-worker.ts')],outfile:process.argv[2],bundle:true,platform:'node',format:'cjs',target:'node20',external:['bufferutil','utf-8-validate'],define:{__BLITZ_BUNDLED_ARTWORK__:JSON.stringify(artwork)},logOverride:{'empty-import-meta':'silent'}});
