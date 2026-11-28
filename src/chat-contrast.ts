type RGB=[number,number,number];
function rgb(hex:string):RGB|undefined{
  if(!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex))return;
  const s=hex.length===4?Array.from(hex.slice(1),c=>c+c).join(''):hex.slice(1);
  return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16)) as RGB;
}
const hex=(channels:RGB)=>'#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('');
const luminance=(channels:RGB)=>channels.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
  .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i]!,0);
const ratio=(a:number,b:number)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
export function contrastRatio(foreground:string,background:string):number{
  const fg=rgb(foreground),bg=rgb(background);
  return fg&&bg?ratio(luminance(fg),luminance(bg)):NaN;
}
/** Mix toward the nearest passing neutral endpoint, retaining RGB hue.
 * Evaluate the actual rounded output, not the unquantized search result. */
export function readableIdentityColor(foreground:string,background:string):string|undefined{
  const fg=rgb(foreground),bg=rgb(background);if(!fg||!bg)return;
  const l=luminance(bg);
  if(ratio(luminance(fg),l)>=4.5)return foreground;
  const candidates:{color:string;amount:number}[]=[];
  for(const endpoint of [0,255]){
    if(ratio(endpoint===0?0:1,l)<4.5)continue;
    let low=0,high=1;
    const mixed=(t:number)=>fg.map(n=>Math.round(n+(endpoint-n)*t)) as RGB;
    for(let i=0;i<16;i++){
      const mid=(low+high)/2;
      if(ratio(luminance(mixed(mid)),l)>=4.5)high=mid;else low=mid;
    }
    candidates.push({color:hex(mixed(high)),amount:high});
  }
  candidates.sort((a,b)=>a.amount-b.amount);
  return candidates[0]?.color;
}
export function identityOutline(color:string):'light'|'dark'|undefined{
  const fg=rgb(color);if(!fg)return;
  const l=luminance(fg);
  return ratio(l,1)>ratio(l,0)?'light':'dark';
}
