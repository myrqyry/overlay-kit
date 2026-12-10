/** Local desktop media metadata only; never forwards URLs, tokens or raw DBus. */
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

import {normalizeSystemMedia,type SystemMediaSnapshot} from '../src/system-media-contract';
export {normalizeSystemMedia} from '../src/system-media-contract';
export function createSystemMediaReader(load:()=>Promise<unknown>,clock=()=>performance.now()){
 let expires=-Infinity,cached:SystemMediaSnapshot|null=null,pending:Promise<SystemMediaSnapshot|null>|undefined,closed=false;
 return {
  read():Promise<SystemMediaSnapshot|null>{
   if(closed)return Promise.resolve(null);
   if(pending)return pending;
   if(clock()<expires)return Promise.resolve(cached);
   pending=Promise.resolve().then(load).then(normalizeSystemMedia,()=>null).then(result=>{
    if(closed)return null;
    cached=result;expires=clock()+1000;
    return result;
   }).finally(()=>{pending=undefined;});
   return pending;
  },
  close(){closed=true;cached=null;}
 };
}
const exec=promisify(execFile);
export async function readLinuxSystemMedia():Promise<unknown>{
 if(process.platform!=='linux')throw Error('Linux MPRIS provider unavailable');
 const script=fileURLToPath(new URL('./system-media.py',import.meta.url));
 const {stdout}=await exec('/usr/bin/python3',[script],{timeout:3000,maxBuffer:256*1024,encoding:'utf8'});
 return JSON.parse(stdout);
}
