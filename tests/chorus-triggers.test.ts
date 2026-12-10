import {it,expect} from 'vitest';
import {createEmoteChorusDetector} from '../src/emote-chorus';
import {createTriggerDirector,parseTriggerRules,serializeTriggerRules,chorusThresholds} from '../src/overlay-triggers';
import type {DisplayMessage} from '../src/chatbus';
const msg=(id:string,user:string,room='garden'):DisplayMessage=>({id,timestamp:1,platform:'twitch',channelName:room,sourceId:'twitch:'+room,user:{id:user,name:user,badges:[]},parts:[{type:'emote',emote:{id:'wave',code:'Wave',url:'https://example.invalid/wave.png',overlays:[],modifiers:[],animated:false}}]});
it('validates distinct viewer thresholds, canonical syntax and permission separation',()=>{
 const rules='chorus:5 -> confetti cd:20s art:emotes 6s\nchorus:8 -> palette:Synthwave84 4s';
 expect(serializeTriggerRules(rules,'wall')).toBe(rules);
 expect(chorusThresholds(rules,'wall')).toEqual([5,8]);
 expect(parseTriggerRules('chorus:1 -> pulse\nchorus:21 -> pulse\nchorus:5 -> pulse @mods\nchorus:5 >= 6 -> pulse','chat').rules).toEqual([]);
 expect(serializeTriggerRules('chorus >= 5 -> pulse 5s','chat')).toBe('chorus:5 -> pulse 5s');
});
it('does not let the three-viewer legacy burst starve a higher configured threshold',()=>{
 const detector=createEmoteChorusDetector({thresholds:[3,5,8],now:()=>1000});
 const director=createTriggerDirector('wall','chorus:5 -> confetti art:emotes 6s\nchorus:8 -> pulse 5s',{now:()=>1000});
 try{
  const cues=[];
  for(let n=1;n<=9;n++){
   const cue=detector.observe({type:'message',message:msg(String(n),String(n))});
   if(cue){cues.push(cue.thresholds);if(n===3)expect(director.receiveChorus(cue,'flagged')).toBe(false);
    if(n===5){expect(director.receiveChorus(cue,'flagged')).toBe(true);expect(director.active()).toMatchObject({effect:'confetti',artwork:['https://example.invalid/wave.png']});expect(director.receiveChorus(cue,'flagged')).toBe(false);}
    if(n===8){expect(director.receiveChorus(cue,'flagged')).toBe(true);expect(director.active()?.effect).toBe('pulse');}
   }
  }
  expect(cues).toEqual([[3],[5],[8]]);
 }finally{director.dispose();}
});
it('ignores replay and caps retained distinct viewers during a busy cooldown',()=>{
 let time=1000;
 const detector=createEmoteChorusDetector({thresholds:[3,20],windowMs:20000,now:()=>time});
 expect(detector.observe({type:'message',message:msg('replay','r'),replay:true})).toBeNull();
 for(let n=1;n<=200;n++)detector.observe({type:'message',message:msg(String(n),String(n))});
 time+=12001;
 expect(detector.observe({type:'message',message:msg('cap','cap')})).toMatchObject({participants:20,thresholds:[3,20]});
 time+=20001;
 expect(detector.observe({type:'message',message:msg('fresh','fresh')})).toBeNull();
 expect(detector.observe({type:'message',message:msg('fresh2','fresh2')})).toBeNull();
 expect(detector.observe({type:'message',message:msg('fresh3','fresh3')})?.participants).toBe(3);
});
