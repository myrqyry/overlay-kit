import type {DisplayMessage} from './chatbus';
import type {OverlayLiveEvent} from './live';

const MAX_IGNORED_USERS=64;
const MAX_SERIALIZED_LENGTH=1024;
const HANDLE=/^[a-z0-9_.-]{1,64}$/;

const normalizeHandle=(value:string):string=>{
  const handle=value.trim().replace(/^@+/,'').toLowerCase();
  return HANDLE.test(handle)?handle:'';
};

/** Canonical, bounded comma-separated user handles for URLs/presets. */
export function normalizeIgnoredUsers(value:unknown):string {
  if(typeof value!=='string')return '';
  const seen=new Set<string>();
  const accepted:string[]=[];
  let serializedLength=0;
  for(const raw of value.split(/[,;\n\r]+/)){
    const handle=normalizeHandle(raw);
    if(!handle||seen.has(handle))continue;
    const nextLength=serializedLength+(accepted.length?1:0)+handle.length;
    if(nextLength>MAX_SERIALIZED_LENGTH||accepted.length>=MAX_IGNORED_USERS)break;
    seen.add(handle);
    accepted.push(handle);
    serializedLength=nextLength;
  }
  return accepted.join(',');
}

export function createUserAdmissionFilter(value:unknown) {
  const ignored=new Set(normalizeIgnoredUsers(value).split(',').filter(Boolean));
  return {
    accept(event:OverlayLiveEvent):boolean {
      if(event.type!=='message')return true;
      const identity=normalizeHandle(event.message.user.username??event.message.user.name);
      return !identity||!ignored.has(identity);
    },
    ignored:()=>new Set(ignored),
  };
}


/** Display-only filters. The caller must dispatch authorized triggers first.
 * Do not infer emote-only from provider traits when the actual parts disagree.
 * Unicode emoji, media, mentions and paid cheers are deliberately preserved. */
export function createChatDisplayFilter(options:{hideCommands?:boolean;hideEmoteOnly?:boolean}){
  return {
    accept(message:DisplayMessage):boolean{
      const parts=message.parts;
      if(options.hideCommands){
        // Only a leading textual command, not an emote followed by a command.
        let leading='';
        for(const part of parts){
          if(part.type!=='text')break;
          leading+=part.text;
          if(leading.trim().length>64)break;
        }
        if(/^\s*![a-z][a-z0-9_-]*(?:\s|$)/i.test(leading))return false;
      }
      if(options.hideEmoteOnly&&parts.some(part=>part.type==='emote')&&
        parts.every(part=>part.type==='emote'?part.bits===undefined:part.type==='text'&&!part.text.trim()))return false;
      return true;
    },
  };
}
