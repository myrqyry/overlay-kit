import {describe,it,expect} from 'vitest';
import {parseNativePresentation} from './native-presentation';
import {renderSnapshot,buildFixtureMessages} from './snapshot';
import {createNativeEventAdapter} from './event-adapter';
describe('native presentation',()=>{
 it('validates the numeric-only settings contract and preserves classic defaults',()=>{
  const defaults=parseNativePresentation();
  expect(defaults).toEqual({responsive:false,rows:4,font:18,gap:8,opacity:50});
  const row=buildFixtureMessages().a;
  expect(renderSnapshot([row],undefined,defaults)).toEqual(renderSnapshot([row]));
  for(const s of ['1,9,18,8,50','1,2,99,8,50','1,2,18,-1,50','1,2,18,8,101','1,2,18,8,50;','1,2,18,8,50,0'])expect(()=>parseNativePresentation(s)).toThrow();
  const html=renderSnapshot([row],undefined,parseNativePresentation('1,2,20,4,25'));
  expect(html).toContain('left:3%;top:20px;width:94%;display:grid;gap:4px');
  expect(html).toContain('font:20px sans-serif');
  expect(html).toContain('rgba(40,80,120,0.25)');
 });
 it('applies row bounds while preserving source-scoped moderation and snapshot bytes',()=>{
  const frames:{ids:string[],html:string}[]=[];
  const style=parseNativePresentation('1,2,20,4,25');
  const adapter=createNativeEventAdapter(['twitch:room'],f=>frames.push(f),undefined,style);
  const stream=adapter.open(),m=buildFixtureMessages().a;
  for(let n=0;n<4;n++)stream({type:'message',message:{...m,id:'twitch:room:'+n,sourceId:'twitch:room'}});
  expect(frames.at(-1)?.ids).toEqual(['twitch:room:2','twitch:room:3']);
  stream({type:'delete',messageId:'twitch:room:2'});
  expect(frames.at(-1)?.ids).toEqual(['twitch:room:3']);
  stream({type:'clear'});expect(frames.at(-1)?.ids).toEqual([]);
  expect(frames.every(f=>Buffer.byteLength(f.html)<=65536)).toBe(true);
 });
});
