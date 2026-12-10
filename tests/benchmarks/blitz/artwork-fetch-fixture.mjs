// Test-only Node preload; never bundled into the source.
if(process.argv[1]?.endsWith('/relay-worker.cjs')){
 const badge=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAHUlEQVR4nGOUPLvzPwMFgIkSzaMGjBowasBgMgAA36wCvnGSgFYAAAAASUVORK5CYII=","base64");
 const emote=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAHUlEQVR4nGP8oLHlPwMFgIkSzaMGjBowasBgMgAAlw0C6zeqU5AAAAAASUVORK5CYII=","base64");
 const packed=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABEAAAARAQMAAAABo9W5AAAABlBMVEUAAAAZzbl6eYMbAAAAAXRSTlMAQObYZgAAABBJREFUeJxjqP/fwPCfMgwAh/op3zBhjQ0AAAAASUVORK5CYII=","base64");
 const webp=Buffer.from("UklGRigAAABXRUJQVlA4TBsAAAAvEAAEEA8wKAM/tPMf8BDTENO/M78EEf0Pox0A","base64");
 const mixed=process.env.BLITZ_TEST_MIXED_ARTWORK==='1';
 globalThis.fetch=async(input,options)=>{
  const url=String(input);
  if(options?.redirect!=='error'||options?.credentials!=='omit')throw Error('wrong artwork fetch policy');
  if(mixed){
   const isBadge=url==='https://static-cdn.jtvnw.net/badges/v1/fixture/1';
   const isWebp=url==='https://cdn.7tv.app/emote/fixture/1x.webp';
   if(!isBadge&&!isWebp)throw Error('unexpected mixed fixture variant '+url);
   console.error('[artwork-fixture] served bounded '+(isBadge?'packed PNG':'WebP'));
   return new Response(isBadge?packed:webp,{headers:{'content-type':isBadge?'image/png':'image/webp'}});
  }
  if(!url.startsWith('https://static-cdn.jtvnw.net/'))throw Error('non-fixture external fetch blocked');
  const bytes=url.includes('/badges/v1/')?badge:emote;
  console.error('[artwork-fixture] served bounded PNG');
  return new Response(bytes,{headers:{'content-type':'image/png'}});
 };
}
