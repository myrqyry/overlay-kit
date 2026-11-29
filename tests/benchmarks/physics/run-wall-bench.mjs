// Opt-in benchmark only; no production runtime dependency or generated asset.
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const here=import.meta.dirname,base=await mkdtemp(resolve(process.env.BENCH_TMPDIR??tmpdir(),'overlay-physics-'));
let browser,server;
try{
 const baseline=process.argv.includes('--baseline');
 let bytes;
 if(!baseline){
  const out=resolve(base,'wall.wasm');
  execFileSync('rustc',['--edition=2021','--target=wasm32-unknown-unknown','--crate-type=cdylib','-C','opt-level=3','-C','lto=fat','-C','panic=abort','-C','strip=symbols',resolve(here,'wall.rs'),'-o',out],{stdio:'inherit'});
  bytes=await readFile(out);
 }
 const js=(await build({entryPoints:[resolve(here,'wall-bench.ts')],bundle:true,write:false,format:'esm',platform:'browser',target:'chrome127'})).outputFiles[0].contents;
 server=createServer((req,res)=>{
  if(req.url==='/bench.js'){res.setHeader('Content-Type','text/javascript');res.end(js);}
  else if(req.url==='/wall.wasm'&&bytes){res.setHeader('Content-Type','application/wasm');res.end(bytes);}
  else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset=utf-8><title>Wall physics benchmark</title>');}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(here,'../../../../neural-field-notes/node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port);
 const result=await page.evaluate(async baseline=>{const {run}=await import('/bench.js');return run(baseline?undefined:await (await fetch('/wall.wasm')).arrayBuffer());},baseline);
 console.log(JSON.stringify({browser:browser.version(),...result},null,2));
}finally{await browser?.close();server?.close();await rm(base,{recursive:true,force:true});}
