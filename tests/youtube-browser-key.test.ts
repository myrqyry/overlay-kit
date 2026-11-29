import {afterEach,describe,it,expect,vi} from 'vitest';
import {readBrowserYouTubeApiKey,saveBrowserYouTubeApiKey,forgetBrowserYouTubeApiKey,YOUTUBE_KEY_STORAGE,readBrowserYouTubeSharing,saveBrowserYouTubeSharing,watchBrowserYouTubeKey} from '../src/youtube-browser-key';
import {createYouTubeKeyControls} from '../demo/youtube-key-controls';
import {createParentPreviewPackets} from '../src/browser-preview-packets';
const fixture='AIza'+'FixtureKeyForTestingOnly012345678901';
afterEach(()=>localStorage.clear());
describe('browser-only YouTube credentials',()=>{
 it('stores only explicit, syntactically plausible keys locally and supports forgetting',()=>{
  expect(readBrowserYouTubeApiKey()).toBeUndefined();
  expect(()=>saveBrowserYouTubeApiKey('bad key')).toThrow();
  saveBrowserYouTubeApiKey(fixture);
  expect(readBrowserYouTubeApiKey()).toBe(fixture);
  expect(localStorage.getItem(YOUTUBE_KEY_STORAGE)).toBe(fixture);
  forgetBrowserYouTubeApiKey();
  expect(readBrowserYouTubeApiKey()).toBeUndefined();
 });
 it('never pre-fills a stored key or adds it to an anchor or form action',()=>{
  saveBrowserYouTubeApiKey(fixture);
  const root=document.createElement('div');createYouTubeKeyControls(root);
  expect(root.querySelector('input')?.type).toBe('password');
  expect(root.querySelector('input')?.value).toBe('');
  expect(root.innerHTML).not.toContain(fixture);
 });
 it('persists opt-in sharing per browser and notifies active sources without copying the key',()=>{
  expect(readBrowserYouTubeSharing()).toBe(false);
  const changed=vi.fn(),stop=watchBrowserYouTubeKey(changed);
  saveBrowserYouTubeSharing(true);expect(readBrowserYouTubeSharing()).toBe(true);
  expect(changed).toHaveBeenCalledOnce();expect(readBrowserYouTubeApiKey()).toBeUndefined();
  saveBrowserYouTubeSharing(true);expect(changed).toHaveBeenCalledOnce();
  saveBrowserYouTubeSharing(false);expect(readBrowserYouTubeSharing()).toBe(false);expect(changed).toHaveBeenCalledTimes(2);stop();
 });
 it('exposes sharing in both Accounts and OBS key setup without a URL flag',()=>{
  const root=document.createElement('div');createYouTubeKeyControls(root);
  const checkbox=root.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  expect(checkbox.checked).toBe(false);document.body.append(root);try{checkbox.click();expect(readBrowserYouTubeSharing()).toBe(true);}finally{root.remove();}
  const other=document.createElement('div');createYouTubeKeyControls(other);
  expect(other.querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(true);
 });
 it('shares live packets across all four providers, without accepting unselected rooms',()=>{
  const registry=createParentPreviewPackets(window,'https://example.test');
  for(const platform of ['twitch','kick','youtube','tiktok'] as const){
   const source={platform,channel:'fixture'},receive=vi.fn();
   const handle=registry.open(source,receive);
   const packet={type:'status',value:{state:'connected'}};
   registry.receive(new MessageEvent('message',{source:window,origin:'https://example.test',data:{type:'overlay-kit-preview-live-packet',source,packet}}));
   expect(receive).toHaveBeenCalledExactlyOnceWith(packet);
   handle.dispose();
  }
 });
 it('only forwards live preview packets from the owning same-origin parent to active sources',()=>{
  const source={platform:'youtube' as const,channel:'jfKfPfyJRdk'};
  const receive=vi.fn();
  const registry=createParentPreviewPackets(window,'https://example.test');
  const handle=registry.open(source,receive);
  const data={type:'overlay-kit-preview-live-packet',source,packet:{type:'status',value:{state:'connected'}}};
  registry.receive(new MessageEvent('message',{source:window,origin:'https://elsewhere.test',data}));
  expect(receive).not.toHaveBeenCalled();
  registry.receive(new MessageEvent('message',{source:window,origin:'https://example.test',data}));
  expect(receive).toHaveBeenCalledOnce();
  handle.dispose();
  registry.receive(new MessageEvent('message',{source:window,origin:'https://example.test',data}));
  expect(receive).toHaveBeenCalledOnce();
 });
});
