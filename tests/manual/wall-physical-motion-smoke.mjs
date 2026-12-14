import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs'))).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-wall-physical',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1920,height:1080}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'wall.html?live=0');
 const result=await page.evaluate(async()=>{
  const {createEmoteWall}=await import('/src/views.ts');
  const host=document.createElement('div');host.style.cssText='position:relative;width:1800px;height:600px;overflow:hidden';document.body.append(host);
  const wall=createEmoteWall(host,{motion:'fling-stick',size:40,maxActive:12,ttlMs:60000,wallSpeed:1.5,
   renderArtwork(){const element=document.createElement('span');element.style.cssText='display:block;width:54px;height:100%;background:coral';return {element};}});
  const packet=id=>({id,timestamp:1,user:{name:id,badges:[]},parts:[{type:'emote',emote:{id,code:id,url:'/test.svg',overlays:[],modifiers:[]}}]});
  const frame=()=>new Promise(requestAnimationFrame);
  const item=()=>host.querySelector('[data-wall-item]');
  const pos=()=>{const r=host.getBoundingClientRect(),b=item().getBoundingClientRect();return {x:b.left-r.left,y:b.top-r.top,w:b.width,h:b.height};};
  wall.receive(packet('fling'));
  const points=[];const start=performance.now();
  while(performance.now()-start<3500){await frame();points.push(pos());}
  const center=p=>p.x+p.w/2;
  const widthRatio=Math.max(...points.map(p=>p.w))/Math.max(1,points[0].w);
  const splat=points.some(p=>p.w/54>2&&p.w/54>p.h/40*1.25);
  const stationary=points.every(p=>Math.abs(center(p)-center(points[0]))<1);
  const held=points.some((p,i)=>i>0&&p.w>100&&Math.abs(p.y+p.h/2-(points[i-1].y+points[i-1].h/2))<.01);
  const slide=points.at(-1).y-points.find(p=>p.w>100).y>20;
  const contained=points.every(p=>p.x>=-.6&&p.y>=-.6&&p.x+p.w<=1800.6&&p.y+p.h<=600.6);
  wall.configure({motion:'still'});
  const clearedScale=item().style.scale==='';
  wall.clear();wall.configure({motion:'fling-away',wallSpeed:1.5});wall.receive(packet('fling'));
  const away=[];const awayStart=performance.now();
  while(performance.now()-awayStart<3500){await frame();away.push({...pos(),depth:Number(item().style.zIndex)});}
  const awayRatio=away[0].w/away.at(-1).w;
  const awayStationary=away.every(p=>Math.abs(center(p)-center(away[0]))<1);
  const backImpact=away.some(p=>p.depth===0&&p.w/54>p.h/40*1.25);
  const awayHeld=away.some((p,i)=>i>0&&p.depth===0&&away[i-1].depth===0&&Math.abs(p.y+p.h/2-(away[i-1].y+away[i-1].h/2))<.01);
  const awaySlide=away.at(-1).y-away.find(p=>p.depth===0).y>20;
  const awayContained=away.every(p=>p.x>=-.6&&p.y>=-.6&&p.x+p.w<=1800.6&&p.y+p.h<=600.6);
  wall.clear();wall.configure({motion:'custom',wallSpeed:1,wallMotionPath:'corkscrew',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick'});wall.receive(packet('fling'));
  const custom=[];const customStart=performance.now();
  while(performance.now()-customStart<3200){await frame();custom.push({...pos(),depth:Number(item().style.zIndex)});}
  const travel=custom.slice(0,custom.findIndex(p=>p.depth===10));
  const spread=(values)=>Math.max(...values)-Math.min(...values);
  const helixX=spread(travel.map(center)),helixY=spread(travel.map(p=>p.y+p.h/2));
  const rubber=custom.some(p=>p.depth===10&&p.w/54>p.h/40*1.35);
  const recovered=custom.some(p=>p.depth===10&&p.w/54<p.h/40*.95);
  const customSlide=custom.at(-1).y-custom.find(p=>p.depth===10).y>20;
  const customContained=custom.every(p=>p.x>=-.6&&p.y>=-.6&&p.x+p.w<=1800.6&&p.y+p.h<=600.6);
  const same=item();wall.configure({wallMotionPath:'straight',wallDepthDirection:'away',wallMotionMaterial:'rigid',wallImpact:'bounce'});
  const reversed=[];const reverseStart=performance.now();
  while(performance.now()-reverseStart<2200){await frame();reversed.push({...pos(),depth:Number(item().style.zIndex)});}
  const contact=reversed.findIndex(p=>p.depth===0);
  const reverseBounce=contact>=0&&reversed.slice(contact+1).some(p=>p.depth>=1);
  const rigid=reversed.every(p=>Math.abs(p.w/54-p.h/40)<.04);
  const reused=item()===same;
  wall.clear();wall.configure({motion:'custom',wallMotionPath:'arc',wallDepthDirection:'toward',wallMotionMaterial:'rubber',wallImpact:'stick',wallMotionEase:'accelerate',wallApproachMs:650,wallContactMs:500,wallRest:'adhere',wallSpeed:1});wall.receive(packet('sticker'));
  const sticker=[];const stickerStart=performance.now();
  while(performance.now()-stickerStart<2400){await frame();sticker.push({...pos(),depth:Number(item().style.zIndex)});}
  const stickerSettled=sticker.slice(-20);
  const stickerAdheres=stickerSettled.every(p=>Math.abs(p.y-stickerSettled[0].y)<.1&&Math.abs(p.x-stickerSettled[0].x)<.1&&p.depth===10);
  const stickerArc=spread(sticker.map(p=>p.y+p.h/2))>12;
  wall.clear();wall.configure({motion:'gravity',wallSpeed:1.5,spawn:'top'});wall.receive(packet('fall'));
  const falling=[];const begin=performance.now();
  while(performance.now()-begin<3500){await frame();falling.push(pos());}
  const rebound=falling.some((p,i)=>i>0&&p.y<falling[i-1].y-.2&&falling[i-1].y>500);
  const floor=falling.at(-1).y+falling.at(-1).h;
  const current=item();wall.configure({motion:'still'});
  const switched=current===item()&&current.style.translate==='';
  wall.removeMessage('fall');const moderated=host.childElementCount===0;
  wall.dispose();host.remove();
  return {widthRatio,splat,stationary,held,slide,contained,clearedScale,awayRatio,awayStationary,backImpact,awayHeld,awaySlide,awayContained,helixX,helixY,rubber,recovered,customSlide,customContained,reverseBounce,rigid,reused,stickerAdheres,stickerArc,rebound,floor,switched,moderated};
 });
 console.log(result);
 assert.ok(result.widthRatio>5&&result.splat&&result.stationary&&result.held&&result.slide&&result.contained&&result.clearedScale);
 assert.ok(result.awayRatio>4&&result.awayStationary&&result.backImpact&&result.awayHeld&&result.awaySlide&&result.awayContained);
 assert.ok(result.helixX>20&&result.helixY>20&&result.rubber&&result.recovered&&result.customSlide&&result.customContained&&result.reverseBounce&&result.rigid&&result.reused);
 assert.ok(result.stickerAdheres&&result.stickerArc);
 assert.ok(result.rebound&&Math.abs(result.floor-600)<1&&result.switched&&result.moderated);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
