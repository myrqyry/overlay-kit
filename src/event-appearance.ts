import {applyChatStylePack} from './style-packs';
import {applyWallStylePack} from './wall-style-packs';
import type {EventStyle,EventEntrance,EventExit} from './event-overrides';

const chatEnter:Partial<Record<EventEntrance,string>>={
 slide:'left','slide-right':'right',drop:'drop',scale:'scale',drift:'drift',unfurl:'unfurl','soft-land':'soft-land',wave:'wave',twist:'twist','iris-open':'iris-open','diagonal-reveal':'diagonal-reveal','rubber-stamp':'rubber-stamp',
};
const wallEnter:readonly EventEntrance[]=['fade','spin','color-bloom','prism-reveal','pigment-wash'];
const chatExit:readonly EventExit[]=['slide-left','slide-right','float-away','tuck','wave','twist','iris-close','diagonal-wipe','rubber-peel'];
const wallExit:readonly EventExit[]=['drift','spin','color-drain','prism-dissolve','afterglow','lift','tumble'];
export function eventEntranceName(effect:EventEntrance):string{
 return effect==='none'?'none':chatEnter[effect]?'chat-in-'+chatEnter[effect]:wallEnter.includes(effect)?'wall-in-'+effect:'event-'+effect;
}
export function eventExitName(effect:EventExit):string{
 return effect==='none'?'none':chatExit.includes(effect)?'chat-out-'+effect:wallExit.includes(effect)?'wall-out-'+effect:'event-out-'+effect;
}
/** Reuse actual local style-pack lifecycles. Mount on a stable host, not the
 * transient card, and keep artwork filters on decoration rather than text. */
export function createEventMaterial(host:HTMLElement){
 let style:EventStyle|undefined,release:(()=>void)|undefined;
 return {
  configure(next:EventStyle){
   if(next===style)return;release?.();release=undefined;style=next;
   host.dataset.eventMaterial=next;
   if(next==='chat-paper'||next==='phosphor'){
    const mounted=applyChatStylePack(host,next==='chat-paper'?'paper':next);release=()=>mounted.dispose();
   }else if(next==='cut-paper'||next==='ink-wash'||next==='holo-foil'){
    const mounted=applyWallStylePack(host,next);release=()=>mounted.dispose();
   }
  },
  dispose(){release?.();release=undefined;style=undefined;delete host.dataset.eventMaterial;},
 };
}
/** Stable decorative backing: filter only material artwork, not text or
 * controls. Keep it out of the accessibility tree and preserve on updates. */
export function createEventBacking(card:HTMLElement):HTMLElement {
 const backing=card.ownerDocument.createElement('span');
 backing.className='overlay-event-backing';backing.setAttribute('aria-hidden','true');
 card.prepend(backing);return backing;
}
export type WidgetMotion={motion?:EventEntrance;motionMs?:number;exit?:EventExit;exitMs?:number};
const duration=(value:number|undefined)=>Number.isFinite(value)?Math.min(1500,Math.max(100,value!)):340;
export function widgetArrival(card:HTMLElement,settings:WidgetMotion){
 card.style.setProperty('--widget-animation',eventEntranceName(settings.motion??'none'));
 card.style.setProperty('--widget-duration',duration(settings.motionMs)+'ms');
 card.style.setProperty('--widget-delay','0ms');
 card.dataset.widgetMotion='arrival';
}
export function widgetCompletion(card:HTMLElement,settings:WidgetMotion){
 const ms=duration(settings.exitMs);
 card.style.setProperty('--widget-animation',eventExitName(settings.exit??'none'));
 card.style.setProperty('--widget-duration',ms+'ms');
 card.style.setProperty('--widget-delay',5000-ms+'ms');
 card.dataset.widgetMotion='completion';
}
