import {createEmoteArtwork} from './renderers';
import {appendEmojiText,type EmojiService} from './emoji-service';
import {allowsEmoteArtwork} from './emote-safety';
import {validateInlineParts,type InlinePart} from './event-inline-evidence';

export function renderEventInline(root:HTMLElement,text:string,parts:InlinePart[]|undefined,enabled:boolean,service:EmojiService='system'){
 root.replaceChildren();
 if(!enabled){root.textContent=text;return;}
 const verified=validateInlineParts(parts,text);
 if(!verified){appendEmojiText(root,text,service);return;}
 for(const part of verified){
  if(part.type==='text'){appendEmojiText(root,part.text,service);continue;}
  if(!allowsEmoteArtwork(part.art,'flagged')){root.append(document.createTextNode('[emote hidden]'));continue;}
  const node=createEmoteArtwork(part.art,18,'-0.12em');
  node.classList.add('event-inline-emote');node.setAttribute('aria-label',part.text);
  const base=node.querySelector('img:not([data-overlay-layer])');
  if(!base){root.append(document.createTextNode(part.text));continue;}
  base.addEventListener('error',()=>node.replaceWith(document.createTextNode(part.text)),{once:true});
  root.append(node);
 }
}
