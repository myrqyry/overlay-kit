import type {EventAlert} from './events';
import type {EventStyle} from './event-overrides';
import {eventInteger,type OverlayLocale} from './overlay-locale';

type EditorialKind='membership'|'gazette'|'post';
const SVG_ART = {
  "seal": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 108 108\" aria-hidden=\"true\">\n            <path d=\"M54 4 61 9 70 7 75 14 84 15 87 24 95 28 94 38 101 45 98 54 101 63 94 70 95 80 87 84 84 93 75 94 70 101 61 99 54 104 46 99 37 101 32 94 23 93 20 84 12 80 13 70 6 63 9 54 6 45 13 38 12 28 20 24 23 15 32 14 37 7 46 9Z\" fill=\"#a73c30\"/>\n            <circle cx=\"54\" cy=\"54\" r=\"42\" fill=\"none\" stroke=\"#f6e9cf\" stroke-width=\"1.3\" stroke-dasharray=\"2 2.3\"/>\n            <circle cx=\"54\" cy=\"54\" r=\"31\" fill=\"none\" stroke=\"#f6e9cf\" stroke-width=\"1.5\"/>\n            <path d=\"M35 55 47 67 73 39 M31 38l4-4 M73 74l4-4\" fill=\"none\" stroke=\"#f6e9cf\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n            <path d=\"M50 17h8 M50 91h8 M17 50v8 M91 50v8\" stroke=\"#f6e9cf\" stroke-width=\"2\"/>\n          </svg>",
  "registration": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 74 12\" aria-hidden=\"true\">\n            <path d=\"M2 0v12 M5 0v12 M10 0v12 M12 0v12 M18 0v12 M23 0v12 M28 0v12 M30 0v12 M38 0v12 M43 0v12 M47 0v12 M54 0v12 M57 0v12 M64 0v12 M70 0v12\" stroke=\"currentColor\" stroke-width=\"1.5\"/>\n          </svg>",
  "pennants": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 260 32\" aria-hidden=\"true\">\n        <path d=\"M0 2Q130 37 260 2\" fill=\"none\" stroke=\"#302c27\" stroke-width=\"1.4\"/>\n        <path d=\"M12 5 28 9 17 24Z M70 17 86 19 76 32Z M128 21 145 20 136 32Z M187 16 202 13 199 28Z M235 8 250 4 248 22Z\" fill=\"#d16c4e\"/>\n        <path d=\"M41 12 56 15 46 29Z M99 20 115 21 106 32Z M157 20 173 18 169 32Z M216 11 230 9 226 25Z\" fill=\"#235c54\"/>\n      </svg>",
  "postmark": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 150 50\">\n        <circle cx=\"26\" cy=\"25\" r=\"21\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\"/>\n        <circle cx=\"26\" cy=\"25\" r=\"17\" fill=\"none\" stroke=\"currentColor\" stroke-dasharray=\"2 2\"/>\n        <path d=\"M15 25l7 7 15-16 M48 13Q60 5 72 13T96 13T120 13T144 13 M48 23Q60 15 72 23T96 23T120 23T144 23 M48 33Q60 25 72 33T96 33T120 33T144 33\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"/>\n      </svg>",
  "stamp": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 60 66\" aria-hidden=\"true\">\n          <path d=\"M4 2H56V64H4Z\" fill=\"#f3ead8\" stroke=\"#ad735b\" stroke-dasharray=\"1.4 3\" stroke-width=\"3\"/>\n          <rect x=\"9\" y=\"8\" width=\"42\" height=\"50\" fill=\"#b14e49\"/>\n          <path d=\"M17 32C9 22 23 16 30 27 37 16 51 22 43 32L30 45Z\" fill=\"#f5d6ad\"/>\n          <path d=\"M14 13H46M14 51H46\" stroke=\"#f5d6ad\" stroke-width=\"1\"/>\n          <path d=\"M6 49Q29 21 58 39M5 55Q30 27 58 45\" stroke=\"#3e504a\" opacity=\".6\" fill=\"none\"/>\n        </svg>"
} as const;
type Art=keyof typeof SVG_ART;

export function editorialKind(alert:EventAlert|null):EditorialKind|undefined {
 return alert?.kind==='subscription'?'membership':alert?.kind==='raid'?'gazette':alert?.kind==='gift-subscription'?'post':undefined;
}
export function resolvedEditorialStyle(style:EventStyle,alert:EventAlert|null):EventStyle {
 return style==='editorial-print'&&!editorialKind(alert)?'soft':style;
}
/** Only fixed, locally authored SVG assets are parsed. All event data uses
 * textContent; the original alert heading, message, quote and progress stay owned by Events. */
function art(doc:Document,key:Art):SVGElement{
 const parsed=new DOMParser().parseFromString(SVG_ART[key],'image/svg+xml');
 const svg=doc.importNode(parsed.documentElement,true) as unknown as SVGElement;
 svg.setAttribute('data-editorial-'+key,'');svg.setAttribute('aria-hidden','true');return svg;
}
export function syncEditorialArtwork(card:HTMLElement,alert:EventAlert,style:EventStyle,locale:OverlayLocale){
 const kind=style==='editorial-print'?editorialKind(alert):undefined;
 const number=kind==='membership'?alert.values?.months:alert.values?.count;
 const count=number!==undefined&&/^\d+$/.test(number)&&Number.isSafeInteger(Number(number))?Number(number):undefined;
 const key=kind?JSON.stringify([kind,count,alert.wording?.kind,alert.values?.channel,locale]):'';
 if(card.dataset.editorialKey===key)return;
 card.querySelectorAll('[data-editorial-part]').forEach(node=>node.remove());
 delete card.dataset.editorialArtwork;delete card.dataset.editorialKey;
 if(!kind)return;
 card.dataset.editorialArtwork=kind;card.dataset.editorialKey=key;
 const doc=card.ownerDocument;
 const part=(name:string,parent:HTMLElement=card)=>{
  const node=doc.createElement('div');node.dataset.editorialPart=name;node.setAttribute('aria-hidden','true');parent.append(node);return node;
 };
 const label=(parent:HTMLElement,value:string,className?:string)=>{
  const node=doc.createElement('span');node.textContent=value;if(className)node.className=className;parent.append(node);return node;
 };
 const mast=part('mast');
 label(mast,kind==='membership'?'MEMBERSHIP / LETTERPRESS':kind==='gazette'?'THE CHAT GAZETTE':'A little kindness');
 label(mast,kind==='membership'?(alert.wording?.kind==='resub'?'RENEWAL':'NEW ISSUE'):kind==='gazette'?'EXTRA! EXTRA!':'SPECIAL DELIVERY');
 const side=part('side'),footer=part('footer');
 if(kind==='membership'){
  side.append(art(doc,'seal'));label(side,alert.wording?.kind==='resub'?'RENEWED':'ADMITTED');side.append(art(doc,'registration'));
  if(count!==undefined){label(side,eventInteger(count,locale),'editorial-count').dataset.editorialCount='';label(side,count===1?'month':'months');}
  label(footer,'GOOD FOR ONE VERY GOOD COMMUNITY');label(footer,'✦');
 }else if(kind==='gazette'){
  part('pennants').append(art(doc,'pennants'));
  if(count!==undefined){label(side,eventInteger(count,locale),'editorial-count').dataset.editorialCount='';label(side,count===1?'viewer':'viewers');}
  else {label(side,'WELCOME');label(side,'✦','editorial-count');}
  label(footer,'MAKE SOME ROOM');label(footer,'WELCOME TO THE CHAT!');
 }else{
  side.append(art(doc,'stamp'));
  if(count!==undefined){label(side,eventInteger(count,locale),'editorial-count').dataset.editorialCount='';label(side,count===1?'gifted sub':'gifted subs');}
  if(alert.values?.channel){label(footer,'TO CHANNEL: '+alert.values.channel);}
  else label(footer,'SPECIAL DELIVERY / BY HAND');
  part('postmark').append(art(doc,'postmark'));
 }
}
