import {describe,it,expect} from 'vitest';
import {createPortableQuery,renderPortableOverlay} from '../src/portable-overlay';
import {readOptions} from '../src/options';
import {readViewerSources} from '../src/channel-choice';
const template='<!doctype html><html><body data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"><main></main><script>/* built runtime */</script></body></html>';
describe('portable overlay snapshots',()=>{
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
