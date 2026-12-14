import {restoreStageLayout,type StageFormat,type StageGeometry,type StageLayout} from './stage-layout';
import type {StageRegion} from './stage-source';
export interface StageTemplate {id:string;name:string;description:string;landscape:StageGeometry;portrait:StageGeometry}
type Rect=[number,number,number,number];
function geometry(wall:Rect,avatars:Rect,chat:Rect,events:Rect,order:StageGeometry['order']=['wall','avatars','chat','events']):StageGeometry{
 const region=([x,y,width,height]:Rect):StageRegion=>({x,y,width,height});
 return {order:[...order],regions:{wall:region(wall),avatars:region(avatars),chat:region(chat),events:region(events)}};
}
export const STAGE_TEMPLATES:readonly StageTemplate[]=[
 {id:'game-night',name:'Game night',description:'Keep the main action clear, with a chat rail and a compact alert area.',
  landscape:geometry([0,0,72,100],[4,79,64,19],[74,8,24,86],[19,3,44,20]),
  portrait:geometry([0,0,100,62],[3,46,94,16],[4,65,92,32],[14,3,72,15])},
 {id:'conversation',name:'Conversation',description:'Give chat room to breathe, with companion characters and a shared emote area.',
  landscape:geometry([0,0,57,100],[3,72,51,25],[59,4,39,92],[7,4,43,22]),
  portrait:geometry([0,0,100,42],[5,30,90,12],[4,45,92,51],[12,2,76,15])},
 {id:'quiet-corners',name:'Quiet corners',description:'Small peripheral regions leave the center available for the underlying broadcast.',
  landscape:geometry([2,62,22,36],[27,84,46,14],[76,16,22,82],[30,2,40,20]),
  portrait:geometry([2,2,30,24],[3,84,44,14],[50,65,48,33],[38,2,60,18])},
 {id:'lower-third',name:'Lower third',description:'Concentrate the audience activity along the bottom edge.',
  landscape:geometry([2,72,45,26],[4,58,43,14],[49,70,49,28],[24,44,52,14]),
  portrait:geometry([3,56,94,14],[3,70,94,10],[3,81,94,17],[12,42,76,12])},
 {id:'title-safe-broadcast',name:'Title-safe broadcast',description:'Keep all four layers strictly inside 10% title-safe margins for TV and captioning.',
  landscape:geometry([10,10,56,80],[10,74,54,16],[68,10,22,80],[16,10,44,18]),
  portrait:geometry([10,10,80,48],[10,46,80,12],[10,60,80,30],[14,10,72,14])},
 {id:'danmaku-cinema',name:'Danmaku cinema',description:'Wide upper canopy for right-to-left flying chat with avatars foregrounded below.',
  landscape:geometry([0,0,100,82],[4,80,92,18],[0,4,100,52],[26,60,48,18],['wall','chat','avatars','events']),
  portrait:geometry([0,0,100,66],[4,82,92,15],[0,16,100,48],[12,3,76,13],['wall','chat','avatars','events'])},
 {id:'left-rail-cam-right',name:'Left rail · Cam right',description:'Left chat column and upper emote stage leave the bottom-right facecam quadrant clear.',
  landscape:geometry([28,0,72,56],[28,82,38,16],[2,6,24,90],[32,3,44,18]),
  portrait:geometry([0,0,66,54],[2,56,64,14],[2,72,64,26],[6,3,58,15])},
 {id:'vertical-social-safe',name:'Vertical social safe',description:'Portrait regions clear right-edge social buttons and bottom mobile caption bars.',
  landscape:geometry([0,0,62,100],[4,80,54,18],[64,6,34,88],[10,3,44,18]),
  portrait:geometry([3,6,77,42],[3,36,77,12],[3,50,77,26],[6,6,72,14])},
 {id:'talk-show-desk',name:'Talk show desk',description:'Horizontal bottom ticker strip paired with elevated desk avatars and top alerts.',
  landscape:geometry([0,0,100,82],[6,68,88,16],[2,84,96,14],[26,3,48,18],['wall','chat','avatars','events']),
  portrait:geometry([0,0,100,66],[4,70,92,13],[3,84,94,14],[12,3,76,14],['wall','chat','avatars','events'])},
];
export function templateLayout(template:StageTemplate,format:StageFormat):StageLayout{
 return restoreStageLayout({version:1,format,...template[format],alternate:template[format==='portrait'?'landscape':'portrait']});
}
/** Keep the active format and, unless explicitly requested, the other layout. */
export function applyStageTemplate(current:StageLayout,template:StageTemplate,both:boolean):StageLayout{
 const next=templateLayout(template,current.format);
 if(both)return next;
 return restoreStageLayout({...next,alternate:current.alternate??{order:current.order,regions:current.regions}});
}
