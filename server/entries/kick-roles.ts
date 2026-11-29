import type {IncomingMessage,ServerResponse} from 'node:http';
import {loadKickRoleArtwork} from '@myrqyry/chatbus';
import type {KickRoleBodies} from '@myrqyry/chatbus/kick-artwork';
import {validateKickRoles} from '../../src/kick-role-runtime';

/** Narrow public artwork endpoint, never an arbitrary proxy. Kick's page
 * assets cannot be read cross-origin by an ordinary browser. No user input
 * controls the upstream request. Chatbus coalesces and bounds discovery. */
export function createKickRolesHandler(load:(channel:string)=>Promise<KickRoleBodies>=loadKickRoleArtwork){
  return async function kickRoles(req:IncomingMessage,res:ServerResponse){
    const headers={'content-type':'application/json; charset=utf-8',
      'access-control-allow-origin':'*','cache-control':'no-store'};
    if(req.method!=='GET'){res.writeHead(405,{...headers,allow:'GET'});res.end('{}');return;}
    if(req.url?.includes('?')){res.writeHead(400,headers);res.end('{}');return;}
    try{
      const roles=validateKickRoles(await load('gaules'));
      const count=Object.keys(roles).length;
      if(!count){res.writeHead(503,headers);res.end('{}');return;}
      res.writeHead(200,{...headers,'cache-control':count===4?'public, max-age=3600, s-maxage=21600':'public, max-age=60, s-maxage=600'});
      res.end(JSON.stringify({schema:1,roles}));
    }catch{res.writeHead(503,headers);res.end('{}');}
  };
}
export default createKickRolesHandler();
