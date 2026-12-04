import type {DisplayMessage} from './chatbus';

function boundedText(value:string,limit:number):string{
  return Array.from(value.replace(/\s+/gu,' ').trim()).slice(0,limit).join('');
}
/** No queued speech or additional accessible DOM while disabled. The browser
 * and assistive technology own actual speech scheduling and interruption. */
export function createLiveAnnouncements(host:HTMLElement,label:string,now=()=>performance.now(),intervalMs=2000){
  let region:HTMLElement|null=null,disposed=false,last=-Infinity;
  return {
    configure(enabled:boolean){
      if(disposed||enabled===!!region)return;
      last=-Infinity;
      if(enabled){
        region=host.ownerDocument.createElement('div');
        region.className='sr-only overlay-live-announcement';
        region.setAttribute('role','status');region.setAttribute('aria-live','polite');
        region.setAttribute('aria-atomic','true');region.setAttribute('aria-label',label);
        host.append(region);
      }else{region?.remove();region=null;}
    },
    announce(read:()=>string){
      if(!region)return false;
      const time=now();
      if(time-last<intervalMs)return false;
      const value=boundedText(read(),400);
      if(!value)return false;
      last=time;region.replaceChildren(host.ownerDocument.createTextNode(value));
      return true;
    },
    clear(){region?.replaceChildren();},
    dispose(){disposed=true;region?.remove();region=null;},
  };
}
export function chatAnnouncement(message:DisplayMessage):string{
  const pieces:string[]=[];
  let length=0;
  for(const part of message.parts){
    let piece:string;
    switch(part.type){
      case 'emote':piece=' '+part.emote.code+(Number.isSafeInteger(part.bits)&&part.bits!>0?' ('+part.bits+' bits)':'')+' ';break;
      case 'media':piece=' '+(part.alt||part.mediaType)+' ';break;
      default:piece=part.text;break;
    }
    let clipped='';
    for(const char of piece){if(length>=400)break;clipped+=char;length++;}
    pieces.push(clipped);
    if(length>=400)break;
  }
  return boundedText(boundedText(message.user.name,64)+': '+pieces.join(''),400);
}
