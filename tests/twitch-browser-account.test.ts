import {afterEach,describe,it,expect,vi} from 'vitest';
import {createBrowserTwitchAccount} from '../src/twitch-browser-account';
const config={clientId:'test-public-client',redirectUri:'https://example.test/overlay-kit/twitch-setup.html'};
const token='synthetic-test-token';
const validate=()=>Response.json({client_id:config.clientId,user_id:'10',login:'garden',scopes:['user:read:chat','channel:read:polls'],expires_in:3600});
const setup=(fetcher:typeof fetch=vi.fn(async()=>validate()))=>createBrowserTwitchAccount(config,{fetcher,random:()=> 'a'.repeat(64)});
afterEach(()=>{localStorage.clear();sessionStorage.clear();vi.unstubAllGlobals();});
describe('static Twitch account',()=>{
 it('generates an explicit read-only implicit authorization request and accepts only a matching one-time callback',async()=>{
  const a=setup(),url=new URL(a.begin());
  expect(url.origin).toBe('https://id.twitch.tv');expect(url.searchParams.get('response_type')).toBe('token');
  expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);expect(url.searchParams.get('scope')).toContain('channel:read:polls');
  expect(url.searchParams.get('scope')).toContain('moderator:read:chat_messages');
  expect(url.searchParams.get('scope')).not.toMatch(/manage:|channel:moderate/);
  expect(await a.complete('#state=wrong&access_token='+token+'&token_type=bearer')).toBe(false);
  expect(a.read()).toBeUndefined();
  a.begin();expect(await a.complete('#state='+ 'a'.repeat(64)+'&access_token='+token+'&token_type=bearer')).toBe(true);
  expect(a.read()).toMatchObject({clientId:config.clientId,accessToken:token,channel:'garden'});
  expect(await a.complete('#state='+ 'a'.repeat(64)+'&access_token='+token+'&token_type=bearer')).toBe(false);
  expect(a.forChannel('other')).toBeUndefined();expect(a.forChannel('GARDEN')?.accessToken).toBe(token);
 });
 it('does not restore a signed-out account from an in-flight validation',async()=>{
  let resolve!: (r:Response)=>void;const a=setup(vi.fn(()=>new Promise<Response>(r=>resolve=r)));
  a.begin();const result=a.complete('#state='+ 'a'.repeat(64)+'&access_token='+token+'&token_type=bearer');
  await a.signOut();resolve(validate());expect(await result).toBe(false);expect(a.read()).toBeUndefined();
 });
 it('clears the local grant immediately and revokes remotely without putting credentials in URLs',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(validate()).mockResolvedValueOnce(new Response('',{status:200}));
  const a=setup(fetcher);a.begin();await a.complete('#state='+ 'a'.repeat(64)+'&access_token='+token+'&token_type=bearer');
  expect(await a.signOut()).toBe(true);expect(a.read()).toBeUndefined();
  expect(fetcher.mock.calls[1]?.[0]).toBe('https://id.twitch.tv/oauth2/revoke');
  expect(String(fetcher.mock.calls[1]?.[1]?.body)).toContain(token);
 });
 it('fails closed on validation mismatch and missing required permission',async()=>{
  const a=setup(vi.fn(async()=>Response.json({client_id:'wrong',user_id:'10',login:'garden',scopes:[],expires_in:3600})));
  a.begin();expect(await a.complete('#state='+ 'a'.repeat(64)+'&access_token='+token+'&token_type=bearer')).toBe(false);
  expect(a.read()).toBeUndefined();
 });
});
