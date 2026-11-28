import {describe,expect,it} from 'vitest';
import {createUserAdmissionFilter,normalizeIgnoredUsers,createChatDisplayFilter} from '../src/admission';
import type {DisplayMessage} from '../src/chatbus';
import type {OverlayLiveEvent} from '../src/live';

const message=(username:string,name=username):OverlayLiveEvent=>({
  type:'message',
  message:{id:'m-'+username,timestamp:1,user:{username,name,badges:[]},parts:[{type:'text',text:'hi'}]},
});

describe('explicit username admission filter',()=>{
  it('normalizes comma/newline lists, @ prefixes, case and duplicates into a bounded stable value',()=>{
    expect(normalizeIgnoredUsers(' @NightBot, cloudCAT\nnightbot ;  StreamElements '))
      .toBe('nightbot,cloudcat,streamelements');
    expect(normalizeIgnoredUsers('x'.repeat(600))).toBe('');
  });

  it('rejects matching message authors case-insensitively without swallowing moderation/control events',()=>{
    const filter=createUserAdmissionFilter('nightbot, @CloudCat');
    expect(filter.accept(message('NightBot'))).toBe(false);
    expect(filter.accept(message('cloudcat','CloudCat'))).toBe(false);
    expect(filter.accept(message('human'))).toBe(true);
    expect(filter.accept({type:'delete',messageId:'m-nightbot'})).toBe(true);
    expect(filter.accept({type:'clear'})).toBe(true);
  });

  it('falls back to display name only when a normalized username is absent',()=>{
    const filter=createUserAdmissionFilter('previewbot');
    expect(filter.accept({
      type:'message',
      message:{id:'preview',timestamp:1,user:{name:'PreviewBot',badges:[]},parts:[]},
    })).toBe(false);
  });
});

describe('presentation-only chat filtering',()=>{
  const packet=(parts:DisplayMessage['parts'],traits?:DisplayMessage['traits']):DisplayMessage=>({
    id:'test',timestamp:1,user:{name:'Viewer',badges:[]},parts,traits,
  });
  const art={id:'k',code:'Kappa',url:'/k.png',overlays:[],modifiers:[]};
  it('hides actual leading commands but not exclamations, URLs, or later commands',()=>{
    const filter=createChatDisplayFilter({hideCommands:true});
    for(const text of ['!lurk','  !uptime please','!hype\nnow'])expect(filter.accept(packet([{type:'text',text}]))).toBe(false);
    for(const text of ['!','! wow','!!','wow !lurk','https://a.test/!lurk'])expect(filter.accept(packet([{type:'text',text}]))).toBe(true);
    expect(filter.accept(packet([{type:'emote',emote:art},{type:'text',text:'!lurk'}]))).toBe(true);
  });
  it('hides pure emote messages, preserves ordinary text, mentions, media and paid cheers',()=>{
    const filter=createChatDisplayFilter({hideEmoteOnly:true});
    const emote={type:'emote' as const,emote:art};
    expect(filter.accept(packet([{type:'text',text:' '},emote,{type:'text',text:'\n'}]))).toBe(false);
    expect(filter.accept(packet([emote,{type:'text',text:'hi'}],{emoteOnly:true}))).toBe(true);
    expect(filter.accept(packet([{...emote,bits:100}]))).toBe(true);
    expect(filter.accept(packet([{type:'mention',text:'@moss'},emote]))).toBe(true);
    expect(filter.accept(packet([{type:'text',text:'😀'}]))).toBe(true);
    expect(filter.accept(packet([]))).toBe(true);
    expect(createChatDisplayFilter({}).accept(packet([emote]))).toBe(true);
  });
});
