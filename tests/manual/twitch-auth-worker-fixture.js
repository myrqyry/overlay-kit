(function fixture(){
 const native=fetch.bind(globalThis);
 globalThis.fetch=async(input,init)=>{
  const url=String(input);
  if(url.startsWith('https://id.twitch.tv/')||url.startsWith('https://api.twitch.tv/'))return native(url.replace(/^https:\/\/(id|api)\.twitch\.tv/,location.origin+'/fixture'),init);
  return Response.json({}, {status:404});
 };
 const control=new BroadcastChannel('twitch-auth-smoke');
 let seq=0;
 globalThis.WebSocket=class{
  constructor(url){
   this.readyState=1;this.auth=String(url).includes('eventsub.wss');this.id='socket-'+(++seq);
   native(location.origin+'/socket',{method:'POST',body:JSON.stringify({auth:this.auth,id:this.id,action:'open'})});
   this.listener=({data})=>{if(this.auth&&data.type==='delete-pin')this.deliver('notification',{subscription:{type:'channel.chat.message_delete',version:'1'},event:{broadcaster_user_id:'10',broadcaster_user_login:'garden',message_id:'pin1',target_user_id:'20',target_user_login:'viewer'}},'delete-pin1');if(this.auth&&data.type==='poll')this.deliver('notification',{subscription:{type:'channel.poll.progress',version:'1'},event:{id:'p1',broadcaster_user_id:'10',broadcaster_user_login:'garden',broadcaster_user_name:'Garden',title:'Updated',choices:[{id:'a',title:'Left',votes:9}],ends_at:new Date(Date.now()+120000).toISOString()}},'poll-'+data.id);};
   control.addEventListener('message',this.listener);
   queueMicrotask(()=>{this.onopen?.();if(this.auth)this.deliver('session_welcome',{session:{id:this.id,keepalive_timeout_seconds:30}},'welcome-'+this.id);});
  }
  deliver(type,payload,id){this.onmessage?.({data:JSON.stringify({metadata:{message_id:id,message_type:type,message_timestamp:new Date().toISOString()},payload})});}
  send(){}
  close(){if(this.readyState===3)return;this.readyState=3;control.removeEventListener('message',this.listener);native(location.origin+'/socket',{method:'POST',body:JSON.stringify({auth:this.auth,id:this.id,action:'close'})});this.onclose?.();}
 };
})();
