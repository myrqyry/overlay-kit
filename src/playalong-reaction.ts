import type {DisplayMessage} from './chatbus';
const artwork={heart:'heart.svg',spark:'playalong-spark.svg',bounce:'playalong-bounce.svg'} as const;
let sequence=0;
/** A local visual event, not a chat message or a privileged trigger. */
export function playalongReaction(key:unknown):DisplayMessage|null{
 if(typeof key!=='string'||!Object.hasOwn(artwork,key))return null;
 const art=artwork[key as keyof typeof artwork];
 const now=Date.now();
 return {
  id:'playalong-'+now+'-'+(++sequence),timestamp:now,sourceId:'playalong:reaction',
  user:{name:'Playalong',badges:[]},
  parts:[{type:'emote',emote:{id:'playalong:'+key,code:key,url:'/assets/'+art,provider:'playalong',animated:false,overlays:[],modifiers:[]}}]
 };
}
