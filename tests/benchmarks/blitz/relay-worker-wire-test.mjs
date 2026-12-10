// Exercise the packaged relay worker against actual WebSocket frames, not mocks.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {WebSocketServer} from 'ws';
import {setTimeout as sleep} from 'node:timers/promises';
const server=new WebSocketServer({host:'127.0.0.1',port:0,verifyClient:info=>info.origin==='http://127.0.0.1:'+server.address().port&&info.req.url==='/live'});
await once(server,'listening');
const port=server.address().port;
let socket,connections=0;
server.on('connection',ws=>{socket=ws;connections++;ws.send(JSON.stringify({type:'heartbeat',version:1}));});
const rolling=process.argv.includes('--rolling');
const worker=spawn(process.execPath,[process.argv[2],String(port),'twitch:room','off','0,4,18,8,50','off',...(rolling?['rolling']:[])],{stdio:['pipe','pipe','pipe']});
let data=Buffer.alloc(0),frames=[],sequence=0n;
worker.stdout.on('data',chunk=>{
 data=Buffer.concat([data,chunk]);
 while(data.length>=24){
  const revision=data.readBigUInt64LE(0),magic=data.readUInt32LE(8),size=data.readUInt32LE(12),status=data.readUInt32LE(16);
  assert.equal(magic,0x425a4931);assert(size<=65536&&status<=5);
  assert.equal(data.readUInt32LE(20),0);
  if(data.length<24+size)break;
  assert(revision>sequence);sequence=revision;
  frames.push({status,html:data.subarray(24,24+size).toString('utf8')});data=data.subarray(24+size);
 }
});
worker.stderr.on('data',x=>process.stderr.write(x));
const wait=async(fn)=>{for(let i=0;i<400;i++){const r=fn();if(r)return r;await sleep(20);}throw Error('wire gate timeout');};
const event=(value)=>socket.send(JSON.stringify({type:'event',event:value}));
const message=(id,text)=>({type:'message',message:{id:'twitch:room:'+id,sourceId:'twitch:room',timestamp:1,user:{name:'<img src=x>',badges:[{name:'badge',url:'javascript:bad'}]},parts:[{type:'text',text}]}});
try{
 await wait(()=>connections===1);
 await wait(()=>frames.some(x=>x.status===3));
 event(message('a','<script>alert(1)</script>'));
 const escaped=await wait(()=>frames.find(x=>x.html.includes('data-id="twitch:room:a"')));
 assert(escaped.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
 assert(!escaped.html.includes('<script>')&&!escaped.html.includes('javascript:bad')&&!escaped.html.includes('<img src=x>'));
 assert.equal(escaped.status,rolling?4:0);
 if(rolling){
  for(let i=0;i<5;i++)event(message('n'+i,'next'));
  await wait(()=>frames.find(x=>x.status===4&&x.html.includes('twitch:room:n4')));
  const old=frames.filter(x=>x.status===4).at(-1);
  event({type:'delete',messageId:'twitch:room:a'});
  const fence=await wait(()=>frames.find(x=>x.status===5));
  assert.equal(fence.html,old.html);
 }
 let before=frames.length;
 event({type:'delete',messageId:'unscoped'});
 await wait(()=>frames.slice(before).some(x=>x.status===1));
 await wait(()=>connections===2);
 await wait(()=>frames.slice(before).some(x=>x.status===3));
 event(message('b','new epoch'));
 await wait(()=>frames.some(x=>x.html.includes('data-id="twitch:room:b"')));
 assert(!frames.at(-1).html.includes('data-id="twitch:room:a"'));
 before=frames.length;
 socket.send('x'.repeat(1024*1024+1));
 await wait(()=>frames.slice(before).some(x=>x.status===1));
 await wait(()=>connections===3);
 event(message('c','after oversized'));
 await wait(()=>frames.some(x=>x.html.includes('data-id="twitch:room:c"')));
 assert(!frames.at(-1).html.includes('data-id="twitch:room:b"'));
 before=frames.length;
 socket.send(Buffer.from('binary'),{binary:true});
 await wait(()=>frames.slice(before).some(x=>x.status===1));
 console.log('PASS: actual WebSocket malformed moderation, oversized and binary packets invalidate; reconnect epochs and escaped text verified');
}finally{
 const exited=once(worker,'exit');worker.stdin.end();
 const code=await Promise.race([exited,sleep(3000).then(()=>null)]);
 if(!code){worker.kill('SIGKILL');await exited;throw Error('relay worker did not exit on parent EOF');}
 assert.equal(code[0],0);
 for(const ws of server.clients)ws.terminate();
 await new Promise(resolve=>server.close(resolve));
}
