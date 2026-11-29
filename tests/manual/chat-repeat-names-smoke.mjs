import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'vite';
const root=resolve(import.meta.dirname,'../..');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY??resolve(root,'../neural-field-notes/node_modules/playwright/index.mjs')).href);
const server=await createServer({root,cacheDir:'node_modules/.vite-repeat-names',optimizeDeps:{force:true},server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.BROWSER_BIN??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:360,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(server.resolvedUrls.local[0]+'chat.html?live=0');
 const results=await page.evaluate(async()=>{
  const {createChatFeed}=await import('/src/views.ts');
  const root=document.querySelector('#overlay-root');
  root.replaceChildren();
  const feed=createChatFeed(root,{repeatMode:'count',repeatScope:'channel',enter:'none',exit:'none',ttlMs:120000,showPlatformBadges:false,showBadges:false,fontSize:20,maxMessageWidth:240,usernameSize:18,vertical:'top'});
  const msg=(i)=>({id:'repeat'+i,sourceId:'twitch:fixture',channelName:'fixture',timestamp:Date.now(),user:{name:['Aster','Moss','Fern','Clover','Willow','Rain','Ash'][i],username:'u'+i,id:'u'+i,color:['#ff9aba','#79dd99','#9bbdff','#f7d96c','#cc9dff','#fff','#fff'][i],badges:[]},parts:[{type:'text',text:'Good morning!'}]});
  for(let i=0;i<7;i++)feed.receive(msg(i));
  const out=[];
  for(const patch of [{layout:'stack',nameplateStyle:'inline'},{textAlign:'right',nameplateStyle:'floating',showChannel:true},{textAlign:'center',layout:'strip',nameplateStyle:'inline',newLineAfterUsername:false,showChannel:false},{repeatShowCount:false,nameplateStyle:'floating',layout:'stack'}]){
   feed.configure(patch);feed.refreshAppearance();
   await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
   const row=root.querySelector('[data-message-id="repeat0"]');
   const names=[...row.querySelectorAll('.overlay-repeat-names [data-repeat-username],.overlay-repeat-more')];
   const rects=names.map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,top:r.top,bottom:r.bottom,left:r.left,right:r.right,height:r.height,plus:getComputedStyle(e,'::before').content,radius:getComputedStyle(e).borderTopLeftRadius};});
   const body=row.querySelector('.overlay-message-content').getBoundingClientRect();
   const header=row.querySelector('.overlay-message-header [data-username]').getBoundingClientRect();
   const bounds=row.getBoundingClientRect();
   const badge=row.querySelector('.overlay-repeat-count');
   const badgeBox=badge?.getBoundingClientRect();
   const badgeInfo=badge?{text:badge.textContent,font:parseFloat(getComputedStyle(badge).fontSize),bubbleFont:parseFloat(getComputedStyle(row).fontSize),inside:badgeBox.left>=bounds.left-.5&&badgeBox.right<=bounds.right+.5,bodyClear:badgeBox.bottom<=body.top+.5}:null;
   out.push({patch,rects,badgeInfo,bodyBottom:body.bottom,headerBottom:header.bottom,bounds:{left:bounds.left,right:bounds.right},message:row.querySelector('.overlay-message-content').textContent,rows:feed.snapshot().length});
  }
  // The same live bubble must pack more chips onto each row as its available
  // width grows, rather than using a fixed column count or a vertical stack.
  feed.configure({layout:'stack',nameplateStyle:'inline',newLineAfterUsername:true,textAlign:'left',uniformMessageWidth:true,repeatNameLimit:4});
  const widths=[];
  for(const width of [120,240,320]){
   feed.configure({maxMessageWidth:width});feed.refreshAppearance();
   await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
   const row=root.querySelector('[data-message-id="repeat0"]');
   const labels=[...row.querySelectorAll('[data-repeat-username]')];
   const bounds=row.getBoundingClientRect();
   const ys=labels.map(x=>Math.round(x.getBoundingClientRect().top*10)/10);
   widths.push({width:bounds.width,rows:new Set(ys).size,maxPerRow:Math.max(...ys.map(y=>ys.filter(z=>z===y).length)),inside:labels.every(x=>{const r=x.getBoundingClientRect();return r.left>=bounds.left-.5&&r.right<=bounds.right+.5;})});
  }
  // Keep the actual renderer and source clipping behavior in the large-group check.
  feed.clear();
  feed.configure({layout:'stack',nameplateStyle:'inline',textAlign:'left',repeatNameLimit:50,repeatShowCount:true,newLineAfterUsername:true});
  for(let i=0;i<60;i++){
   const m=msg(i%7);
   feed.receive({...m,id:'large'+i,user:{...m.user,id:'large'+i,username:'large'+i,name:'Viewer '+i}});
  }
  await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
  const large=root.querySelector('[data-message-id="large0"]');
  const labels=[...large.querySelectorAll('[data-repeat-username]')];
  const largeHeight=large.getBoundingClientRect().height;

  const count=labels.length,overflow=large.querySelector('.overlay-repeat-more')?.textContent;
  const distinct=new Set(labels.map(e=>e.textContent)).size;
  feed.configure({repeatNameLimit:4});
  const reduced=large.querySelectorAll('[data-repeat-username]').length;
  feed.configure({repeatNameLimit:50});
  const restored=large.querySelectorAll('[data-repeat-username]').length;
  feed.dispose();return {out,widths,large:{count,overflow,distinct,reduced,restored,largeHeight}};
 });
 assert.ok(results.widths.every(x=>x.inside),JSON.stringify(results.widths));
 assert.ok(results.widths[0].maxPerRow<results.widths[1].maxPerRow,JSON.stringify(results.widths));
 assert.ok(results.widths[2].maxPerRow>=results.widths[1].maxPerRow,JSON.stringify(results.widths));
 console.log('Responsive chip rows:',results.widths);
 const {largeHeight,...largeCounts}=results.large;
 console.log("50-name card height:",largeHeight);
 assert.deepEqual(largeCounts,{count:50,overflow:"+9 more",distinct:50,reduced:4,restored:50});
 assert.ok(largeHeight<900,'50 chips should fit this 240px-wide card within a 900px source');
 for(const r of results.out){
  assert.deepEqual(r.rects.map(x=>x.text),['Moss','Fern','Clover','Willow','+2 more']);
  assert.equal(r.message,'Good morning!');assert.equal(r.rows,1);
  if(r.patch.repeatShowCount===false)assert.equal(r.badgeInfo,null);
  else {assert.equal(r.badgeInfo.text,'×7');assert.ok(r.badgeInfo.font>r.badgeInfo.bubbleFont);assert.ok(r.badgeInfo.inside&&r.badgeInfo.bodyClear,JSON.stringify(r));}
  assert.ok(r.rects.every(x=>x.height>0),JSON.stringify(r));
  assert.ok(r.rects.slice(0,-1).every(x=>x.plus==='"+"'&&parseFloat(x.radius)>0),JSON.stringify(r));
  assert.ok(r.rects.some((x,i)=>i>0&&Math.abs(x.top-r.rects[i-1].top)<.5),'chips should share a row');
  for(let i=0;i<r.rects.length;i++)for(let j=i+1;j<r.rects.length;j++){
   const a=r.rects[i],b=r.rects[j];
   assert.ok(a.right<=b.left+.5||b.right<=a.left+.5||a.bottom<=b.top+.5||b.bottom<=a.top+.5,JSON.stringify(r));
  }
  assert.ok(r.rects.every(x=>x.top>=Math.max(r.bodyBottom,r.headerBottom)-.5),JSON.stringify(r));
  assert.ok(r.rects.every(x=>x.left>=r.bounds.left-.5&&x.right<=r.bounds.right+.5),JSON.stringify(r));
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: collective wrapping +name chips, four-additional-name default, overflow, inline/floating/strip, alignment, independent counter, nonoverlapping visible names and body; 50-name maximum and live reduction/restoration');
}finally{await browser?.close();await server.close();}
