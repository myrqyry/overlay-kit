import type {DisplayMessage} from './chatbus';
import {getGraphemeSegmenter} from './grapheme-segmenter';

function graphemes(text:string):string[]{
 const segmenter=getGraphemeSegmenter();
 return segmenter?Array.from(segmenter.segment(text),s=>s.segment):Array.from(text);
}
/** Display-only text projection. Bound input before segmentation and never
 * convert provider artwork, media URLs or bot commands into speech. */
export function speechSnippet(message:DisplayMessage):string|null{
 let text='',truncated=false;
 for(const part of message.parts){
  if(part.type!=='text'&&part.type!=='mention')return null;
  if(typeof part.text!=='string')return null;
  const remaining=4096-text.length;
  if(part.text.length>remaining){truncated=true;text+=part.text.slice(0,remaining);}
  else text+=part.text;
 }
 text=text.replace(/\s+/gu,' ').trim();
 if(!text||text.startsWith('!'))return null;
 const units=graphemes(text);
 let result='',count=0;
 for(const unit of units){
  if(count>=64||result.length+unit.length>512){truncated=true;break;}
  result+=unit;count++;
 }
 if(truncated){
  const retained=graphemes(result);
  if(retained.length>=64)retained.pop();
  result=retained.join('').trimEnd()+'…';
 }
 return result||null;
}
/** Layout at the fixed sprite-grid font size. Prefer word breaks, then
 * grapheme boundaries for CJK and long unspaced runs. No text history. */
export function wrapAvatarSpeech(text:string,measure:(text:string)=>number,maxWidth=100,maxLines=3):string[]{
 const lines:string[]=[];
 let line='',overflow=false;
 const push=()=>{if(!line)return true;if(lines.length>=maxLines){overflow=true;return false;}lines.push(line);line='';return true;};
 outer:for(const word of text.split(' ')){
  if(!word)continue;
  const combined=line?line+' '+word:word;
  if(measure(combined)<=maxWidth){line=combined;continue;}
  if(!push())break;
  for(const char of graphemes(word)){
   if(line&&measure(line+char)>maxWidth&&!push())break outer;
   // A single oversized glyph is fitted by canvas maxWidth.
   line+=char;
  }
 }
 push();
 if(overflow&&lines.length){
  const last=graphemes(lines[lines.length-1]!);
  while(last.length&&measure(last.join('')+'…')>maxWidth)last.pop();
  lines[lines.length-1]=last.join('').trimEnd()+'…';
 }
 return lines;
}
