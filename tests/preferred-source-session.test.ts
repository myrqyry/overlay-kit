import {afterEach,describe,expect,it,vi} from 'vitest';
import {createPreferredSourceSession} from '../src/preferred-source-session';
import type {PreferredLiveCapability} from '../src/browser-live-client';
import type {ViewerSource} from '../src/channel-choice';
import type {SharedPacket} from '../src/shared-browser-transport';
import {saveBrowserYouTubeSharing} from '../src/youtube-browser-key';
import {TWITCH_ACCOUNT_STORAGE} from '../src/twitch-browser-account';
const pages:PreferredLiveCapability={mode:'browser',platform:'twitch',platforms:['twitch','kick','youtube'],channel:null};
const twitch={platform:'twitch',channel:'garden'} as const,kick={platform:'kick',channel:'garden'} as const,youtube={platform:'youtube',channel:'jfKfPfyJRdk'} as const;
const packet:SharedPacket={type:'event',value:{type:'clear'}};
const handles:Array<{dispose():void}>=[];
afterEach(()=>{handles.splice(0).forEach(h=>h.dispose());localStorage.clear();});
function fixture(capability=pages,preview=false){
 const starts:{source:ViewerSource;receive:(packet:SharedPacket)=>void;dispose:ReturnType<typeof vi.fn>}[]=[];
 const open=(source:ViewerSource,receive:(packet:SharedPacket)=>void)=>{
  const dispose=vi.fn();starts.push({source,receive,dispose});return {dispose};
 };
 const receive=vi.fn(),before=vi.fn(),remove=vi.fn(),onOpen=vi.fn();
 const session=createPreferredSourceSession(capability,{receive,onOpen,onRemove:remove,beforeCredentialReconnect:before,...(preview?{previewOpen:open}:{})},open);
 handles.push(session);
 return {session,starts,receive,before,remove,onOpen};
}
describe('preferred document source lifecycle',()=>{
 it('reconnects only the changed provider and discards stale packets',()=>{
  const {session,starts,before,receive}=fixture();
  session.sync([twitch,kick,youtube]);
  saveBrowserYouTubeSharing(true);
  expect(starts.map(s=>s.source)).toEqual([twitch,kick,youtube,youtube]);
  expect(starts[2]!.dispose).toHaveBeenCalledOnce();
  expect(starts[0]!.dispose).not.toHaveBeenCalled();
  expect(before).toHaveBeenCalledExactlyOnceWith(youtube);
  starts[2]!.receive(packet);expect(receive).not.toHaveBeenCalled();
  starts[3]!.receive(packet);expect(receive).toHaveBeenCalledWith(youtube,packet);
  window.dispatchEvent(new StorageEvent('storage',{key:TWITCH_ACCOUNT_STORAGE}));
  expect(starts.at(-1)?.source).toEqual(twitch);
  expect(starts[1]!.dispose).not.toHaveBeenCalled();
  session.dispose();saveBrowserYouTubeSharing(false);
  expect(starts).toHaveLength(5);
  expect(starts.every(s=>s.dispose.mock.calls.length===1)).toBe(true);
 });
 it('keeps parent-owned previews and hosted relay sources independent of local credentials',()=>{
  const child=fixture(pages,true),hosted=fixture({mode:'hosted',platform:'twitch',platforms:['twitch','youtube'],channel:null,websocketPath:'/api/live'});
  for(const f of [child,hosted])f.session.sync([twitch,youtube,kick]);
  saveBrowserYouTubeSharing(true);window.dispatchEvent(new StorageEvent('storage',{key:TWITCH_ACCOUNT_STORAGE}));
  expect(child.starts).toHaveLength(3);expect(hosted.starts).toHaveLength(2);
  child.session.reconnect(twitch);expect(child.starts).toHaveLength(4);
  expect(child.before).not.toHaveBeenCalled();
 });
 it('does not reopen removed sources or create sessions after disposal',()=>{
  const {session,starts}=fixture();
  session.sync([twitch,youtube]);session.sync([twitch]);
  saveBrowserYouTubeSharing(true);expect(starts).toHaveLength(2);
  session.dispose();session.sync([twitch,kick]);session.reconnect(twitch);
  expect(starts).toHaveLength(2);
 });
});
