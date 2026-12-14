export type ChatTextFitMode='off'|'shrink'|'grow'|'both';
export interface ChatTextFitSettings {
  chatTextFit?:ChatTextFitMode;
  chatFitMin?:number;
  chatFitMax?:number;
}
const bound=(n:number|undefined,min:number,max:number,fallback:number)=>
  typeof n==='number'&&Number.isFinite(n)?Math.round(Math.max(min,Math.min(max,n))):fallback;

/** Find the largest readable scale that fits, or preserve natural wrapping. */
export function chooseChatFitScale(measure:(percent:number)=>number,available:number,settings:ChatTextFitSettings):number {
  const mode=settings.chatTextFit;
  if(!mode||mode==='off'||!Number.isFinite(available)||available<=0)return 100;
  const width=measure(100);
  if(!Number.isFinite(width)||width<=0)return 100;
  const shrinking=width>available;
  if(shrinking&&mode!=='shrink'&&mode!=='both')return 100;
  if(!shrinking&&mode!=='grow'&&mode!=='both')return 100;
  let lo=shrinking?bound(settings.chatFitMin,75,100,90):100;
  let hi=shrinking?99:bound(settings.chatFitMax,100,125,110);
  const fits=(scale:number)=>{const w=measure(scale);return Number.isFinite(w)&&w>0&&w<=available;};
  if(lo>hi||!fits(lo))return 100;
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    if(fits(mid))lo=mid;else hi=mid-1;
  }
  return lo;
}

/** Measure the original DOM, not a duplicate of the message or its artwork.
 * Intrinsic width respects authored newlines and fixed-size identity/artwork.
 * All temporary inline geometry is restored before the next paint. */
export function fitChatRow(row:HTMLElement,base:number,available:number,settings:ChatTextFitSettings):void {
  if(row.dataset.phase==='exiting')return;
  const setScale=(scale:number)=>{
    row.style.fontSize=String(Math.round(base*scale)/100)+'px';
    if(scale===100)delete row.dataset.chatFitScale;
    else row.dataset.chatFitScale=String(scale);
  };
  if(!settings.chatTextFit||settings.chatTextFit==='off'){
    if(row.dataset.chatFitScale!==undefined)setScale(100);
    return;
  }
  // The typewriter reveals real graphemes in flow. Do not size against an
  // incomplete message or repeatedly resize its lettering as it types.
  if(row.querySelector('.overlay-typewriter-caret'))return;
  if(available<=0||!row.isConnected)return;
  const style=row.style;
  const previous=[style.width,style.maxWidth,style.minWidth,style.flexShrink] as const;
  let scale=100;
  try{
    style.width='max-content';style.maxWidth='none';style.minWidth='0';style.flexShrink='0';
    scale=chooseChatFitScale(percent=>{
      style.fontSize=String(Math.round(base*percent)/100)+'px';
      return row.offsetWidth;
    },Math.floor(available)-1,settings);
  }finally{
    [style.width,style.maxWidth,style.minWidth,style.flexShrink]=previous;
    setScale(scale);
  }
}
