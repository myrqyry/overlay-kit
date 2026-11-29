// Opt-in, read-only OpenRewrite qualification; install the pinned library separately.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,relative,dirname} from 'node:path';
const root=resolve(import.meta.dirname,'../../..');
const require=createRequire(resolve(process.env.REWRITE_TOOL_DIR??'.','package.json'));
const {JavaScriptParser,JavaScriptVisitor,moduleNameOf,AddParseIntRadix}=require('@openrewrite/rewrite/javascript');
const {TreePrinters,ExecutionContext,isParseError}=require('@openrewrite/rewrite');
const parser=new JavaScriptParser();
// Narrow static import boundary, not a complete dependency graph or type checker.
const renderers=new Set(['src/views.ts','src/renderers.ts','src/avatar-scene.ts','src/avatar-world.ts','src/events.ts','src/engagement-widget.ts','src/pinned-message.ts','src/stream-status.ts','src/wall-collisions.ts']);
const transports=new Set(['src/browser-live-client','src/browser-direct-source','src/live-client','src/shared-browser-client','src/shared-browser-worker','src/shared-browser-worker-factory','src/shared-browser-transport','src/preferred-source-session']);
function violations(path,imports){
 return imports.filter(name=>{
  if(!renderers.has(path))return false;
  const target=name.startsWith('.')?resolve(root,dirname(path),name):null;
  return target?transports.has(relative(root,target).replace(/\.(?:ts|js)$/,''))||relative(root,target).startsWith('server/'):
   ['ws','tiktok-live-connector','youtube-chat-next','@myrqyry/chatbus/browser','@myrqyry/chatbus/node'].includes(name);
 });
}
class Imports extends JavaScriptVisitor{
 constructor(){super();this.imports=[];}
 async visitImportDeclaration(node,p){
  const spec=node.moduleSpecifier?.element;
  if(spec?.kind?.endsWith('$Literal'))this.imports.push(moduleNameOf(spec));
  return super.visitImportDeclaration(node,p);
 }
}
async function inspect(path,text){
 const tree=await parser.parseOnly({sourcePath:path,text});
 if(isParseError(tree))return {path,reason:'parse error'};
 const printed=await TreePrinters.print(tree);
 if(printed!==text)return {path,reason:'roundtrip mismatch'};
 const visitor=new Imports();await visitor.visit(tree,new ExecutionContext());
 return {path,tree,imports:visitor.imports,violations:violations(path,visitor.imports)};
}
// Positive and negative controls for the architecture rule.
const bad=await inspect('src/views.ts',"import {connectPreferredSource} from './browser-live-client';\n");
assert.deepEqual(bad.violations,['./browser-live-client']);
const good=await inspect('src/views.ts',"import type {DisplayMessage} from './chatbus';\nimport {createRepeatDetector} from '@myrqyry/chatbus';\n");
assert.deepEqual(good.violations,[]);
const permitted=await inspect('demo/entry.ts',"import {connectPreferredSource} from '../src/browser-live-client';\n");
assert.deepEqual(permitted.violations,[]);
const fixture='// preserve comment\nconst value = parseInt("42");\n';
const input=await inspect('fixture.ts',fixture);
const recipe=new AddParseIntRadix();
const output=await TreePrinters.print(await (await recipe.editor()).visit(input.tree,new ExecutionContext()));
assert.equal(output,'// preserve comment\nconst value = parseInt("42", 10);\n');
const twice=await inspect('fixture.ts',output);
assert.equal(await TreePrinters.print(await (await recipe.editor()).visit(twice.tree,new ExecutionContext())),output);
const files=['src','demo'].flatMap(dir=>readdirSync(resolve(root,dir),{recursive:true}).filter(x=>x.endsWith('.ts')).map(x=>dir+'/'+x)).sort();
const failed=[],boundary=[],candidates=[];let checked=0;
for(const path of files){
 const text=readFileSync(resolve(root,path),'utf8');
 const result=await inspect(path,text);
 if(result.reason){failed.push(result);continue;}
 checked++;
 for(const name of result.violations)boundary.push({path,name});
 const transformed=await TreePrinters.print(await (await recipe.editor()).visit(result.tree,new ExecutionContext()));
 if(transformed!==text)candidates.push(path);
}
console.log(JSON.stringify({files:files.length,exactRoundtrip:checked,failed,boundary,radixDryRunCandidates:candidates,controls:'forbidden and permitted imports; recipe fixture and idempotence passed'},null,2));
assert.equal(boundary.length,0,'direct renderer transport imports');
