/** Interactive synthetic normalized event source for the isolated OBS harness.
 * No provider connection. Each command feeds the same adapter as the unit tests. */
import {createInterface} from 'node:readline';
import {createNativeEventAdapter,type NativeSnapshot} from './event-adapter';
import {buildFixtureMessages} from './snapshot';
import {projectChatterinoEvent} from '../../../src/chatterino-source';
import type {DisplayMessage} from '../../../src/chatbus';
const room='twitch:room',other='kick:room';
const source=buildFixtureMessages();
const scoped=(m:DisplayMessage,scope:string,id:string):DisplayMessage=>({...m,id:scope+':'+id,sourceId:scope});
const a=scoped({...source.a,user:{...source.a.user,id:'shared'}},room,'same'),b=scoped({...source.b,user:{...source.b.user,id:'shared'}},other,'same'),c=scoped(source.c,room,'c'),d=scoped(source.d,room,'d');
// Feed captured-shape synthetic moderation packets through the same
// projection used by the actual native Chatterino transport.
const moderation=(type:'message-delete'|'system',data:object)=>{
 const projected=projectChatterinoEvent(JSON.stringify({type,platform:'kick',channelName:'room',timestamp:2,origin:'live',data}),{platform:'kick',channel:'room'})?.event;
 if(!projected)throw new Error('native moderation projection failed');
 return projected;
};
let latest:NativeSnapshot|undefined;
const adapter=createNativeEventAdapter([room,other],frame=>{latest=frame;});
let stream=adapter.open();
const put=(message:DisplayMessage,replay=false)=>stream({type:'message',message,...(replay?{replay:true as const}:{})});
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 const command=JSON.parse(line) as {stage:number};
 switch(command.stage){
  case 0:{const retired=stream;stream=adapter.open();retired({type:'message',message:d});put(a,true);put(b,true);put(c,true);break;}
  case 1:put(d);break;
  case 2:stream(moderation('message-delete',{messageId:'same'}));stream({type:'identity',messageId:b.id,badges:[{name:'late'}]});put(b,true);break;
  case 3:stream({type:'clear'});put(a,true);put(b,true);break;
  case 4:stream({type:'user-clear',sourceId:room,userId:'shared'});break;
  case 5:stream(moderation('system',{kind:'overlay-clear'}));break;
  default:throw new Error('unknown synthetic stage');
 }
 if(!latest)throw new Error('missing frame');process.stdout.write(JSON.stringify(latest)+'\n');
}
adapter.dispose();
