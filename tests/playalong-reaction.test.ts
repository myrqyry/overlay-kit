import {expect,it} from 'vitest';
import {createEmoteWall} from '../src/views';
import {playalongReaction} from '../src/playalong-reaction';
import {filterEmoteArtwork} from '../src/emote-safety';
it('renders approved local art through the existing emote wall and rejects arbitrary input',()=>{
 const root=document.createElement('div');
 const wall=createEmoteWall(root,{motion:'still',maxActive:4});
 try{
  expect(playalongReaction('clear')).toBeNull();
  expect(playalongReaction('https://example.org')).toBeNull();
  const a=playalongReaction('heart')!,b=playalongReaction('spark')!,c=playalongReaction('bounce')!;
  expect(new Set([a.id,b.id,c.id]).size).toBe(3);
  for(const message of [a,b,c]){
   expect(message.sourceId).toBe('playalong:reaction');
   expect(filterEmoteArtwork(message,'static-only')).toBe(message);
   expect(wall.receive(message)).toBe(1);
  }
  expect(wall.snapshot()).toHaveLength(3);
  expect(root.querySelectorAll('.overlay-emote')).toHaveLength(3);
 }finally{wall.dispose();}
});
