import type {OverlayOptions} from './options';
import type {EventVisualSettings} from './event-overrides';

/** Project capture-specific settings without rewriting saved creative choices. */
export function crispChatOptions(value:OverlayOptions):OverlayOptions{
 if(!value.chatCrispKey)return value;
 return {...value,chatStyle:'plain',backgroundAlpha:value.backgroundAlpha===0?0:100,
  messageBackground:'theme',messagePaintBlur:0,messageOutline:0,radius:0,
  edgeFade:0,edgeFadeUnit:'percent',edgeFadePattern:'none',shadow:'none',
  stroke:Math.max(1,Math.round(value.stroke)),enter:'none',exit:'none',
  letterEnter:'none',letterExit:'none',deleteEffect:'none',smoothReflow:false,
  textColorSource:'theme'};
}
export function crispEventVisual(visual:EventVisualSettings,enabled:boolean):EventVisualSettings{
 return enabled?{...visual,style:'soft',motion:'none',exit:'none'}:visual;
}
export function applyCrispKey(host:HTMLElement,enabled:boolean,filled=true){
 if(enabled){host.dataset.crispKey='true';host.dataset.crispKeyFill=String(filled);}else{delete host.dataset.crispKey;delete host.dataset.crispKeyFill;}
}
