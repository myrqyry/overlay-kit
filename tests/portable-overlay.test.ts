import {describe,it,expect} from 'vitest';
import {createPortableQuery,renderPortableOverlay} from '../src/portable-overlay';
import {readOptions} from '../src/options';
import {readViewerSources} from '../src/channel-choice';
const template='<!doctype html><html><body data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"><main></main><script>/* built runtime */</script></body></html>';
describe('portable overlay snapshots',()=>{
 it('allows public providers only with an explicit native grant',()=>{
  const endpoint='http://127.0.0.1:5220/events?token='+'a'.repeat(64);
  const sources=[{platform:'youtube' as const,channel:'@creator'},{platform:'tiktok' as const,channel:'room.name'}];
  const grants=sources.map(s=>({channel:s.platform+':'+s.channel,endpoint}));
  const params=new URLSearchParams(createPortableQuery('chat','',sources,{provider:'auto',grants}));
  expect(params.getAll('source')).toEqual(['youtube:@creator','tiktok:room.name']);
  expect(params.getAll('nativeLocal')).toHaveLength(2);
  expect(()=>createPortableQuery('chat','',sources,{provider:'auto',grants:grants.slice(0,1)})).toThrow(/tiktok/i);
 });
 it('embeds normalized view settings and public sources without a URL or preview dependency',()=>{
  const q=createPortableQuery('chat','?font=32&preview=1&profile=private&key=secret',[{platform:'twitch',channel:'EXAMPLE'},{platform:'kick',channel:'Garden'}]);
  expect(readOptions(q,'chat').font).toBe(32);
  expect(readViewerSources(q)).toEqual([{platform:'twitch',channel:'example'},{platform:'kick',channel:'garden'}]);
  expect(new URLSearchParams(q).has('preview')).toBe(false);
  expect(new URLSearchParams(q).has('profile')).toBe(false);
  expect(q).not.toContain('secret');
  const html=renderPortableOverlay(template,'chat',q);
  const doc=new DOMParser().parseFromString(html,'text/html');
  expect(doc.body.dataset.view).toBe('chat');expect(doc.body.dataset.portableQuery).toBe(q);
 });
 it('embeds only explicitly paired, selected local scopes in a private HTML snapshot',()=>{
  const endpoint='http://127.0.0.1:5220/events?token='+'a'.repeat(64);
  const q=createPortableQuery('chat','?nativeLocal=secret',[{platform:'twitch',channel:'room'}],{provider:'auto',grants:[{channel:'twitch:room',endpoint}]});
  expect(new URLSearchParams(q).getAll('nativeLocal')).toEqual([JSON.stringify({channel:'twitch:room',endpoint})]);
  expect(q).not.toContain('secret');
  expect(()=>createPortableQuery('chat','',[{platform:'twitch',channel:'room'}],{provider:'auto',grants:[{channel:'twitch:other',endpoint}]})).toThrow(/scope|channel/i);
  expect(()=>createPortableQuery('chat','',[{platform:'twitch',channel:'room'}],{provider:'chatterino',grants:[]})).toThrow(/pair/i);
  expect(createPortableQuery('chat','?nativeLocal=secret',[{platform:'twitch',channel:'room'}])).not.toContain('nativeLocal');
 });
 it('rejects unsupported providers rather than silently dropping their chat',()=>{
  expect(()=>createPortableQuery('events','',[{platform:'youtube',channel:'jfKfPfyJRdk'}])).toThrow(/YouTube|youtube/);
  expect(()=>createPortableQuery('wall','',[{platform:'tiktok',channel:'example'}])).toThrow(/TikTok|tiktok/);
 });
 it('rejects malformed templates and escapes all attribute content',()=>{
  expect(()=>renderPortableOverlay('not a template','chat','')).toThrow();
  const html=renderPortableOverlay(template,'chat','x="><script>alert(1)</script>&a=1');
  const doc=new DOMParser().parseFromString(html,'text/html');
  expect(doc.querySelectorAll('script')).toHaveLength(1);
  expect(doc.body.dataset.portableQuery).toBe('x="><script>alert(1)</script>&a=1');
 });
 it('does not connect a default channel when no sources are selected',()=>{
  const q=createPortableQuery('wall','',[]);
  expect(new URLSearchParams(q).get('live')).toBe('0');expect(readViewerSources(q)).toEqual([]);
 });
});
