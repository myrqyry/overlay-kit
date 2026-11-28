export type ChatTimestampFormat='locale'|'24h'|'12h'|'seconds'|'relative';
export function formatChatTimestamp(timestamp:number,format:ChatTimestampFormat='locale',now=Date.now()):string{
  const date=new Date(timestamp);if(!Number.isFinite(date.getTime()))return '';
  if(format==='relative'){
    const seconds=Math.max(0,Math.floor((now-timestamp)/1000));
    if(seconds===0)return 'now';
    if(seconds<60)return seconds+'s ago';
    if(seconds<3600)return Math.floor(seconds/60)+'m ago';
    if(seconds<86400)return Math.floor(seconds/3600)+'h ago';
    return Math.floor(seconds/86400)+'d ago';
  }
  if(format==='locale')return date.toLocaleTimeString();
  const pad=(n:number)=>String(n).padStart(2,'0'),hour=date.getHours(),minute=pad(date.getMinutes());
  if(format==='12h')return (hour%12||12)+':'+minute+(hour<12?' AM':' PM');
  return pad(hour)+':'+minute+(format==='seconds'?':'+pad(date.getSeconds()):'');
}
/** Shared active relative timestamp clock, never one timer per message. */
export function createRelativeChatClock(){
  const labels=new Map<HTMLTimeElement,number>();
  let timer:ReturnType<typeof setTimeout>|undefined;
  function schedule(){
    if(!labels.size||timer!==undefined)return;
    timer=setTimeout(()=>{
      timer=undefined;
      const now=Date.now();
      for(const [node,timestamp] of labels){
        const next=formatChatTimestamp(timestamp,'relative',now);
        if(node.textContent!==next)node.textContent=next;
      }
      schedule();
    },1000);
  }
  function remove(node:HTMLTimeElement){
    labels.delete(node);
    if(!labels.size&&timer!==undefined){clearTimeout(timer);timer=undefined;}
  }
  return {
    add(node:HTMLTimeElement,timestamp:number){
      labels.set(node,timestamp);schedule();
    },
    remove,
    dispose(){labels.clear();if(timer!==undefined)clearTimeout(timer);timer=undefined;},
  };
}
