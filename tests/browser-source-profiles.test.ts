import {afterEach,describe,it,expect,vi} from 'vitest';
import {browserProfileSourceUrl,publishBrowserSourceProfile,subscribeBrowserSourceProfile,readBrowserSourceProfile,listBrowserSourceProfiles,deleteBrowserSourceProfile,BROWSER_PROFILE_PREFIX} from '../src/browser-source-profiles';
import {readViewerSources} from '../src/channel-choice';
import {readOptions} from '../src/options';
afterEach(()=>localStorage.clear());
describe('browser-only named profiles',()=>{
 it('uses a portable snapshot fallback and preserves the selected sources without credentials',()=>{
  const url=browserProfileSourceUrl({view:'chat',name:'main',query:'font=31&token=secret&preview=1'},[{platform:'twitch',channel:'Garden'}]);
  const params=new URL(url,'https://example.test/overlay-kit/').searchParams;
  expect(params.get('profile')).toBe('main');expect(params.get('profileMode')).toBe('browser');
  expect(readOptions(params.toString(),'chat').font).toBe(31);
  expect(readViewerSources(params)).toEqual([{platform:'twitch',channel:'garden'}]);
  expect(url).not.toContain('secret');expect(params.has('preview')).toBe(false);
 });
 it('hydrates existing settings, updates only the matching view/name and disposes listeners',()=>{
  const apply=vi.fn(),status=vi.fn();
  publishBrowserSourceProfile({view:'chat',name:'main',query:'font=31&token=secret'});
  const sub=subscribeBrowserSourceProfile('chat','main',apply,status);
  try{
   expect(apply.mock.lastCall?.[0].font).toBe(31);expect(status).toHaveBeenLastCalledWith('connected');
   publishBrowserSourceProfile({view:'events',name:'main',query:'eventFont=40'});
   publishBrowserSourceProfile({view:'chat',name:'other',query:'font=45'});
   expect(apply).toHaveBeenCalledTimes(1);
   publishBrowserSourceProfile({view:'chat',name:'main',query:'font=36'});
   expect(apply.mock.lastCall?.[0].font).toBe(36);
   window.dispatchEvent(new StorageEvent('storage',{key:BROWSER_PROFILE_PREFIX+'chat:main',newValue:'malformed'}));
   expect(apply).toHaveBeenCalledTimes(2);
   expect(localStorage.getItem(BROWSER_PROFILE_PREFIX+'chat:main')).not.toContain('secret');
  }finally{sub.dispose();}
  publishBrowserSourceProfile({view:'chat',name:'main',query:'font=42'});
  expect(apply).toHaveBeenCalledTimes(2);
 });
 it('waits without overwriting the URL fallback and handles cross-document updates and deletion',()=>{
  const apply=vi.fn(),status=vi.fn(),key=BROWSER_PROFILE_PREFIX+'chat:main';
  const sub=subscribeBrowserSourceProfile('chat','main',apply,status);
  try{
   expect(status).toHaveBeenLastCalledWith('waiting');expect(apply).not.toHaveBeenCalled();
   const value=JSON.stringify({view:'chat',name:'main',query:'font=37'});
   localStorage.setItem(key,value);window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}));
   expect(apply.mock.lastCall?.[0].font).toBe(37);
   localStorage.removeItem(key);window.dispatchEvent(new StorageEvent('storage',{key,newValue:null}));
   expect(status).toHaveBeenLastCalledWith('waiting');expect(apply).toHaveBeenCalledTimes(1);
  }finally{sub.dispose();}
 });
 it('bounds new profiles and rejects malformed names without replacing saved profiles',()=>{
  for(let i=0;i<64;i++)publishBrowserSourceProfile({view:'chat',name:'p'+i,query:'font=30'});
  expect(()=>publishBrowserSourceProfile({view:'chat',name:'overflow',query:'font=31'})).toThrow(/limit/i);
  expect(()=>publishBrowserSourceProfile({view:'chat',name:'../bad',query:'font=31'})).toThrow();
  expect(publishBrowserSourceProfile({view:'chat',name:'p0',query:'font=32'}).query).toBe('font=32');
 });
});

it('lists only valid scoped records and requires an expected saved version for edits/deletion',()=>{
 const one={view:'chat' as const,name:'main',query:'font=31'};
 publishBrowserSourceProfile(one,null);
 publishBrowserSourceProfile({view:'events',name:'main',query:'eventFont=41'},null);
 localStorage.setItem(BROWSER_PROFILE_PREFIX+'chat:bad',JSON.stringify({...one,name:'wrong'}));
 expect(listBrowserSourceProfiles('chat')).toEqual([one]);
 expect(readBrowserSourceProfile('chat','main')).toEqual(one);
 expect(()=>publishBrowserSourceProfile({...one,query:'font=32'},null)).toThrow(/changed|exists/i);
 publishBrowserSourceProfile({...one,query:'font=33'},one.query);
 expect(()=>publishBrowserSourceProfile({...one,query:'font=34'},one.query)).toThrow(/changed/i);
 expect(()=>deleteBrowserSourceProfile('chat','main',one.query)).toThrow(/changed/i);
 const status=vi.fn(),apply=vi.fn(),sub=subscribeBrowserSourceProfile('chat','main',apply,status);
 deleteBrowserSourceProfile('chat','main','font=33');
 expect(status).toHaveBeenLastCalledWith('waiting');expect(apply).toHaveBeenCalledTimes(1);
 expect(readBrowserSourceProfile('events','main')).toBeDefined();
 expect(readBrowserSourceProfile('chat','main')).toBeUndefined();
 sub.dispose();
});
