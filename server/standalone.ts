/** Standalone local host: the webhook listener never shares the editor port. */
import {createLiveServer,type LiveServerOptions} from './http';
import {readKickClientConfig} from './kick-client';
import {KICK_OFFICIAL_EVENTS,type KickOfficialEventType} from '@myrqyry/chatbus';
import {createKickSubscriptionRegistry,createKickWebhookIngress,createKickWebhookKeyCache,openKickSqliteDeliveryStore,type KickSqliteDeliveryStore} from '@myrqyry/chatbus/server';
import {lstatSync,writeFileSync,unlinkSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {createHash,type KeyObject} from 'node:crypto';

export interface StandaloneKickConfig {
 port:number;
 stateDir:string;
 events?:readonly KickOfficialEventType[];
 /** Test/host key loader; production uses Kick's official public key. */
 loadKey?:()=>Promise<KeyObject|string>;
}
export function readStandaloneKickConfig(env:NodeJS.ProcessEnv=process.env):StandaloneKickConfig|undefined{
 const flag=env.OVERLAY_KICK_WEBHOOK_ENABLED,port=env.OVERLAY_KICK_WEBHOOK_PORT,stateDir=env.OVERLAY_KICK_WEBHOOK_STATE_DIR;
 if(flag===undefined&&port===undefined&&stateDir===undefined)return undefined;
 if(flag==='0'&&port===undefined&&stateDir===undefined)return undefined;
 if(flag!=='1'||!port||!/^\d+$/.test(port)||!stateDir||!isAbsolute(stateDir))throw Error('Kick webhook requires explicit enable, port and absolute private state directory');
 const n=Number(port);
 if(!Number.isSafeInteger(n)||n<1024||n>65535)throw Error('Invalid Kick webhook port');
 return {port:n,stateDir};
}

export async function createStandaloneHost(options:LiveServerOptions={},config?:StandaloneKickConfig){
 if(!config){
  const live=await createLiveServer(options);
  let closing:Promise<void>|undefined;
  return {address:live.address,live,kickWebhookAddress:undefined as string|undefined,close:()=>closing??=live.close()};
 }
 if(options.kickWebhookHost||options.kickBindings?.length)throw Error('Conflicting Kick webhook host configuration');
 if(!Number.isInteger(config.port)||config.port<0||config.port>65535||(config.port>0&&config.port<1024))throw Error('Invalid Kick webhook port');
 if(config.port!==0&&config.port===(options.port??5220))throw Error('Kick webhook must use a separate listener');
 const client=options.kickClient??readKickClientConfig();
 if(!client)throw Error('Kick webhook host requires private app credentials');
 if(!isAbsolute(config.stateDir))throw Error('Kick webhook requires an absolute private state directory');
 const info=lstatSync(config.stateDir),uid=process.getuid?.();
 if(!info.isDirectory()||(info.mode&0o077)!==0||(uid!==undefined&&info.uid!==uid))throw Error('Kick webhook requires an owner-private state directory');
 const events=[...new Set(config.events??KICK_OFFICIAL_EVENTS)];
 if(!events.length||events.some(e=>!KICK_OFFICIAL_EVENTS.includes(e)))throw Error('Invalid Kick webhook events');
 // One local host owns this directory. After an abnormal exit, an operator
 // must verify the prior process is gone before removing the stale lock.
 const lock=join(config.stateDir,'receiver.lock');
 writeFileSync(lock,String(process.pid)+'\n',{flag:'wx',mode:0o600});
 const appNamespace=createHash('sha256').update(client.clientId).digest('hex').slice(0,32);
 const registry=createKickSubscriptionRegistry();
 let store:KickSqliteDeliveryStore|undefined,ingress:Awaited<ReturnType<typeof createKickWebhookIngress>>|undefined,live:Awaited<ReturnType<typeof createLiveServer>>|undefined;
 const release=async()=>{
  try{await ingress?.close();}finally{
   try{await live?.close();}finally{
    try{store?.close();}finally{unlinkSync(lock);}
   }
  }
 };
 try{
  store=openKickSqliteDeliveryStore(join(config.stateDir,appNamespace+'-deliveries.sqlite'));
  // Start ingress before restoring OAuth or registering subscriptions.
  ingress=await createKickWebhookIngress({port:config.port,registry,deliveryStore:store,keyCache:createKickWebhookKeyCache({load:config.loadKey}),
   onEvent(event){
    if(!live?.kickCoordinator)throw Error('Kick relay not ready');
    // Inactive channels and deliberately suppressed overlapping native
    // events are acknowledged, not queued for a later overlay session.
    live.kickCoordinator.receiveOfficial(event);
   }});
  live=await createLiveServer({...options,kickClient:client,kickWebhookHost:{registry,ownershipFile:join(config.stateDir,appNamespace+'-owned.json'),events}});
  const running=live;
  let closing:Promise<void>|undefined;
  return {address:running.address,live:running,kickWebhookAddress:ingress.address,close:()=>closing??=release()};
 }catch(error){
  await release();
  throw error;
 }
}
