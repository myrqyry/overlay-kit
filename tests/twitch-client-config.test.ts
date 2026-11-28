// @vitest-environment node
import {describe,expect,it} from 'vitest';
import {mkdtempSync,rmSync,writeFileSync,chmodSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readTwitchClientConfig,resolveTwitchClientConfig} from '../server/twitch-client';

describe('private Twitch application configuration',()=>{
 it('loads only complete owner-private credentials; a complete explicit environment pair overrides the file',()=>{
  const dir=mkdtempSync(join(tmpdir(),'twitch-client-private-'));
  try {
   const path=join(dir,'twitch.json');
   const saved={clientId:'saved-id',clientSecret:'saved-secret'};
   writeFileSync(path,JSON.stringify(saved),{mode:0o600});
   expect(readTwitchClientConfig(path)).toEqual(saved);
   expect(resolveTwitchClientConfig({},path)).toEqual(saved);
   expect(resolveTwitchClientConfig({OVERLAY_TWITCH_CLIENT_ID:'other'},path)).toBeUndefined();
   expect(resolveTwitchClientConfig({OVERLAY_TWITCH_CLIENT_ID:'other',OVERLAY_TWITCH_CLIENT_SECRET:'other-secret'},path)).toEqual({clientId:'other',clientSecret:'other-secret'});
   chmodSync(path,0o644);
   expect(readTwitchClientConfig(path)).toBeUndefined();
   chmodSync(path,0o600);writeFileSync(path,JSON.stringify({...saved,clientSecret:''}));
   expect(readTwitchClientConfig(path)).toBeUndefined();
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
});
