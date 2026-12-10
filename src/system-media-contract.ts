/** Shared display-safe system media snapshot. No platform access or Node dependencies. */
export interface SystemMediaPlayer {
 id:string; title:string; artist:string; album:string;
 status:'Playing'|'Paused'|'Stopped';
 positionMs:number|null; durationMs:number|null; artwork?:string;
}
export interface SystemMediaSnapshot {version:1;players:SystemMediaPlayer[]}
export function normalizeSystemMedia(value:unknown):SystemMediaSnapshot|null{
 if(!value||typeof value!=='object')return null;
 const input=value as Record<string,unknown>;
 if(input.version!==1||!Array.isArray(input.players)||input.players.length>16)return null;
 const players:SystemMediaPlayer[]=[];const seen=new Set<string>();
 for(const raw of input.players){
  if(!raw||typeof raw!=='object')return null;
  const p=raw as Record<string,unknown>;
  const id=p.id,status=p.status;
  const text=(x:unknown):x is string=>typeof x==='string'&&x.length<=512&&!/[\u0000-\u001f\u007f]/.test(x);
  const time=(x:unknown):x is number|null=>x===null||(typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=1e12);
  if(typeof id!=='string'||id.length>255||!/^org\.mpris\.MediaPlayer2\.[A-Za-z0-9_.-]+$/.test(id)||seen.has(id)||
     (status!=='Playing'&&status!=='Paused'&&status!=='Stopped')||
     !text(p.title)||!text(p.artist)||!text(p.album)||!time(p.positionMs)||!time(p.durationMs))return null;
  const art=p.artwork;
  const artwork=typeof art==='string'&&art.length<=43715&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(art)?art:undefined;
  seen.add(id);players.push({id,title:p.title,artist:p.artist,album:p.album,status,positionMs:p.positionMs,durationMs:p.durationMs,...(artwork?{artwork}:{})});
 }
 return {version:1,players};
}
