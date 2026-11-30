import type {DisplayMessage} from '../src/chatbus';
import type {OverlayLiveEvent} from '../src/live';

export interface LiveReplayBuffer {
  apply(event:OverlayLiveEvent):void;
  prune():void;
  snapshot():Array<{type:'message';message:DisplayMessage}>;
}

export function createLiveReplayBuffer(limit=50,maxAgeMs?:number):LiveReplayBuffer {
  if(!Number.isInteger(limit)||limit<1||limit>500)throw new RangeError('Live replay limit must be between 1 and 500');
  if(maxAgeMs!==undefined&&(!Number.isFinite(maxAgeMs)||maxAgeMs<=0))throw new RangeError('Invalid replay age');
  const receivedAt=new Map<string,number>();
  const messages=new Map<string,DisplayMessage>();
  const order:string[]=[];
  const remove=(id:string)=>{
    if(!messages.delete(id))return;
    receivedAt.delete(id);
    const index=order.indexOf(id);
    if(index>=0)order.splice(index,1);
  };
  const removeWhere=(predicate:(message:DisplayMessage)=>boolean)=>{
    for(const id of [...order]){
      const message=messages.get(id);
      if(message&&predicate(message))remove(id);
    }
  };
  const prune=()=>{
    if(maxAgeMs===undefined)return;
    const cutoff=Date.now()-maxAgeMs;
    for(const [id,at] of receivedAt)if(at<=cutoff)remove(id);
  };
  return {
    prune,
    apply(event){
      prune();
      switch(event.type){
        case 'message': {
          const id=event.message.id;
          if(!messages.has(id)){order.push(id);if(maxAgeMs!==undefined)receivedAt.set(id,Date.now());}
          messages.set(id,event.message);
          while(order.length>limit)remove(order[0]!);
          return;
        }
        case 'badges': {
          const message=messages.get(event.messageId);if(!message)return;
          messages.set(event.messageId,{...message,user:{...message.user,badges:[...event.badges]}});
          return;
        }
        case 'identity': {
          const message=messages.get(event.messageId);if(!message)return;
          const user={...message.user};
          if(event.badges!==undefined)user.badges=[...event.badges];
          if(event.namePaint===null)delete user.namePaint;
          else if(event.namePaint!==undefined)user.namePaint=event.namePaint;
          messages.set(event.messageId,{...message,user});
          return;
        }
        case 'delete':remove(event.messageId);return;
        case 'clear':
          if(event.sourceId)removeWhere(message=>message.sourceId===event.sourceId);
          else {messages.clear();receivedAt.clear();order.length=0;}
          return;
        case 'user-clear': {
          const username=event.username?.toLowerCase();
          removeWhere(message=>(!event.sourceId||message.sourceId===event.sourceId)&&(
            Boolean(event.userId&&message.user.id===event.userId)||
            Boolean(username&&message.user.username?.toLowerCase()===username)
          ));
        }
      }
    },
    snapshot(){
      prune();
      return order.flatMap(id=>{
        const message=messages.get(id);
        return message?[{type:'message' as const,message}]:[];
      });
    },
  };
}
