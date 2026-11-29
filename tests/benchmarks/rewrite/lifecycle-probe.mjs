// Opt-in, report-only structural review, not proof of browser resource ownership.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {inspectRisk} from './risk-visitor.mjs';
const root=resolve(import.meta.dirname,'../../..');
const require=createRequire(resolve(process.env.REWRITE_TOOL_DIR??'.','package.json'));
const {JavaScriptParser,JavaScriptVisitor}=require('@openrewrite/rewrite/javascript');
const {TreePrinters,ExecutionContext,isParseError}=require('@openrewrite/rewrite');
const parser=new JavaScriptParser();
async function inspect(path,text){
 const tree=await parser.parseOnly({sourcePath:path,text});
 assert.ok(!isParseError(tree),path+': parse error');
 assert.equal(await TreePrinters.print(tree),text,path+': roundtrip');
 return inspectRisk(tree,{JavaScriptVisitor,ExecutionContext});
}
const findings=async text=>inspect('fixture.ts',text);
assert.equal((await findings("window.addEventListener('resize',handle);")).listeners.length,1);
assert.equal((await findings("window.addEventListener('resize',handle);window.removeEventListener('resize',handle);")).listeners.length,0);
assert.equal((await findings("window.addEventListener('resize',handle);document.removeEventListener('resize',handle);")).listeners.length,1);
assert.equal((await findings("window.addEventListener('resize',handle,true);window.removeEventListener('resize',handle,false);")).listeners.length,1);
assert.equal((await findings("window.addEventListener('resize',handle,{signal:controller.signal});")).delegated.length,1);
assert.equal((await findings("window.addEventListener('resize',handle,{once:true});")).delegated.length,1);
assert.equal((await findings("document.addEventListener('visibilitychange',()=>refresh());")).listeners.length,1);
assert.equal((await findings("for(const el of items){const w=el.offsetWidth;el.style.left=w+'px';}")).geometry.length,1);
assert.equal((await findings("for(const el of items){el.style.setProperty('left','0');el.getBoundingClientRect();}")).geometry.length,1);
assert.equal((await findings("const widths=[];for(const el of items){widths.push(el.offsetWidth);}for(const el of items){el.style.left='0';}")).geometry.length,0);
assert.equal((await findings("for(const el of items){const w=el.offsetWidth;const callback=()=>{el.style.left='0';};}")).geometry.length,0);
assert.equal((await findings("const comment='window.addEventListener'; // el.offsetWidth\nfor(const el of items){el.style.left='0';}")).geometry.length,0);
assert.equal((await findings("window.addEventListener('resize',handle,{capture:true});window.removeEventListener('resize',handle,true);")).listeners.length,0);
assert.equal((await findings("window.addEventListener('resize',handle,{capture:flag});window.removeEventListener('resize',handle);")).listeners[0].capture,'unknown');
assert.equal((await findings("window.addEventListener('resize',handle,{once:false});")).listeners.length,1);
const files=['src','demo'].flatMap(dir=>readdirSync(resolve(root,dir),{recursive:true}).filter(x=>x.endsWith('.ts')).map(x=>dir+'/'+x)).sort();
const report={files:files.length,controls:15,listeners:[],delegated:[],geometry:[]};
for(const path of files){
 const result=await inspect(path,readFileSync(resolve(root,path),'utf8'));
 for(const key of ['listeners','delegated','geometry'])report[key].push(...result[key].map(x=>({path,...x})));
}
console.log(JSON.stringify(report,null,2));
