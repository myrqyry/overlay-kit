// Actual built Pages runtime + Chatterino12's real loopback stream class.
// Synthetic public-provider events only; no provider network or user profile.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,writeFileSync,readFileSync,statSync,rmSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync,spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'../..');
const dist=resolve(root,'dist-pages');
const native=resolve(process.env.CHATTERINO_ROOT??resolve(root,'../chatterino7-obs'));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const temp=mkdtempSync(resolve(tmpdir(),'native-public-catalog-'));
const code=resolve(temp,'fixture.cpp'),bin=resolve(temp,'fixture');
let child,browser,server;
try{
 writeFileSync(code,`#include "obs/ChatEventStream.hpp"
#include <QCoreApplication>
#include <iostream>
using namespace chatterino::obschat;
int main(int argc,char**argv){
 QCoreApplication app(argc,argv); ChatEventStream stream;
 if(!stream.listen(5220,QByteArray(64,'a')))return 2;
 stream.setDiscoveryChannels({"youtube:AbcdEF12_34","tiktok:room.name"},true);
 QTimer tick; bool sent=false;
 QObject::connect(&tick,&QTimer::timeout,&app,[&]{
  if(sent||!stream.audienceScopes().contains("youtube:AbcdEF12_34")||!stream.audienceScopes().contains("tiktok:room.name"))return;
  sent=true;
  for(auto platform:{QString("youtube"),QString("tiktok")}){
   const auto scope=platform=="youtube"?QString("youtube:AbcdEF12_34"):QString("tiktok:room.name");
   const auto channel=scope.section(':',1);
   const auto text=platform=="youtube"?QString("YouTube fixture :wave:!"):QString("TikTok fixture");
   QJsonObject user{{"platform",platform},{"username","viewer"},{"id","same-user"}};
   QJsonArray fragments;
   if(platform=="youtube"){
    fragments.append(QJsonObject{{"type","text"},{"text","YouTube fixture "}});
    fragments.append(QJsonObject{{"type","emote"},{"text",":wave:"},{"overlays",QJsonArray{}},{"modifiers",QJsonArray{}},{"emote",QJsonObject{{"id","wave"},{"code",":wave:"},{"url","https://yt3.ggpht.com/fixture=s32"},{"provider","youtube"},{"zeroWidth",false}}}});
    fragments.append(QJsonObject{{"type","text"},{"text","!"}});
   }else fragments.append(QJsonObject{{"type","text"},{"text",text}});
   auto msg=QJsonObject{{"id","same-id"},{"platform",platform},{"channelName",channel},{"timestamp",QDateTime::currentMSecsSinceEpoch()},{"user",user},{"text",text},{"fragments",fragments}};
   auto row=QJsonObject{{"id","same-id"},{"type","message"},{"platform",platform},{"channelName",channel},{"timestamp",QDateTime::currentMSecsSinceEpoch()},{"origin","live"},{"user",user},{"message",msg}};
   stream.publish(QJsonDocument(row).toJson(QJsonDocument::Compact),scope);
  }
  QTimer::singleShot(5000,&app,[&]{
   auto clear=QJsonObject{{"type","system"},{"platform","youtube"},{"channelName","AbcdEF12_34"},{"timestamp",QDateTime::currentMSecsSinceEpoch()},{"origin","live"},{"data",QJsonObject{{"kind","chat-clear-user"},{"targetUserId","same-user"}}}};
   stream.publish(QJsonDocument(clear).toJson(QJsonDocument::Compact),"youtube:AbcdEF12_34");
  });
 });
 tick.start(100); std::cout<<"READY"<<std::endl;
 QTimer::singleShot(30000,&app,&QCoreApplication::quit); return app.exec();
}`);
 const flags=execFileSync('pkg-config',['--cflags','--libs','Qt6Network'],{encoding:'utf8'}).trim().split(/\s+/);
 execFileSync('c++',['-std=c++23','-fPIC','-I'+resolve(native,'src'),code,...flags,'-o',bin],{stdio:'inherit'});
 child=spawn(bin,[],{stdio:['ignore','pipe','inherit']});
 await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('fixture startup timeout')),3000);child.stdout.on('data',d=>{if(String(d).includes('READY')){clearTimeout(timer);ok();}});child.once('exit',c=>{clearTimeout(timer);fail(Error('fixture exited '+c));});});
 server=createServer((req,res)=>{
  const path=resolve(dist,'.'+new URL(req.url,'http://127.0.0.1').pathname);
  try{if(!path.startsWith(dist+'/')||!statSync(path).isFile())throw Error();
   res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'}[extname(path)]??'application/octet-stream'}).end(readFileSync(path));
  }catch{res.writeHead(404).end();}
 });
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(5219,'127.0.0.1',ok);});
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1000,height:720}}),errors=[];
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='127.0.0.1')return route.continue();
  if(url.hostname==='yt3.ggpht.com'&&url.pathname==='/fixture=s32')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="14" fill="red"/></svg>'});
  return route.fulfill({status:404,headers:{'access-control-allow-origin':'*'},body:''});
 });
 const studio=await context.newPage();studio.on('pageerror',e=>errors.push(e.message));
 await studio.goto('http://127.0.0.1:5219/index.html');
 await studio.waitForFunction(()=>[...document.querySelectorAll('#native-shared-channel option')].map(e=>e.value).includes('youtube:AbcdEF12_34'));
 assert.ok((await studio.locator('#native-shared-channel option').evaluateAll(els=>els.map(e=>e.value))).includes('tiktok:room.name'));
 await studio.close();
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const url='http://127.0.0.1:5219/chat.html?source=youtube%3AAbcdEF12_34&source=tiktok%3Aroom.name&chatProvider=chatterino&ttl=60';
 await page.goto(url);
 const rows=page.locator('.overlay-chat-message');
 await rows.filter({hasText:'YouTube fixture'}).waitFor({timeout:12000});
 await rows.filter({hasText:'TikTok fixture'}).waitFor({timeout:12000});
 assert.equal(await rows.count(),2);
 const art=page.locator('img[src*="yt3.ggpht.com/fixture"]');
 await art.first().waitFor();
 await art.first().evaluate(img=>img.decode());
 await rows.filter({hasText:'YouTube fixture'}).waitFor({state:'detached',timeout:12000});
 assert.equal(await rows.filter({hasText:'TikTok fixture'}).count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS: built Pages Studio catalog, native Qt discovery and SSE, two scoped chat rows, decoded fixture art and exact moderation isolation.');
}finally{
 await browser?.close();
 if(server)await new Promise(r=>server.close(r));
 if(child&&!child.killed)child.kill();
 rmSync(temp,{recursive:true,force:true});
}
