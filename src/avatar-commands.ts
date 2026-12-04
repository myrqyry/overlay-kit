import type {DisplayMessage} from './chatbus';
import {AVATAR_SPECIES,type AvatarSpecies} from './avatar-species';
export type AvatarAction='jump'|'wave'|'sleep'|'dance'|'greet';
export type AvatarCommand={kind:Exclude<AvatarAction,'greet'>}|{kind:'greet';target:string}|{kind:'species';species:AvatarSpecies};
const handle=/^[a-z0-9_.-]{1,48}$/;
export function avatarCommandHandle(value:unknown):string|null{
  if(typeof value!=='string')return null;
  const normalized=value.trim().replace(/^@/,'').toLowerCase();
  return handle.test(normalized)?normalized:null;
}
/** Only exact short textual commands; no emote/media-to-command conversion. */
export function parseAvatarCommand(message:DisplayMessage):AvatarCommand|null{
  let text='';
  for(const part of message.parts){
    if(part.type!=='text'&&part.type!=='mention')return null;
    if(typeof part.text!=='string'||text.length+part.text.length>96)return null;
    text+=part.text;
  }
  text=text.trim().toLowerCase();
  if(/^!(jump|wave|sleep|dance)$/.test(text))return {kind:text.slice(1) as Exclude<AvatarAction,'greet'>};
  const greet=/^!greet[ \t]+@([a-z0-9_.-]{1,48})$/.exec(text);
  if(greet)return {kind:'greet',target:greet[1]!};
  const choice=/^!species[ \t]+([a-z]+)$/.exec(text)?.[1];
  if(AVATAR_SPECIES.includes(choice as AvatarSpecies))return {kind:'species',species:choice as AvatarSpecies};
  return null;
}
