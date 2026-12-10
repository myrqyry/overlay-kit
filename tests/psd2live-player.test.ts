// @vitest-environment node
import {describe,it,expect} from 'vitest'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {createLiveServer} from '../server/http'
describe('portable character distribution',()=>{
 it('keeps the local player snapshot intact and serves actual module/WASM MIME types',async()=>{
  const root=resolve('public'),dir=join(root,'vendor/psd2live-player')
  const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'))
  for(const [name,hash] of Object.entries(manifest.files)){
   expect(createHash('sha256').update(await readFile(join(dir,name))).digest('hex'),name).toBe(hash)
  }
  const server=await createLiveServer({port:0,restore:false,root,source:{connect(){return {close(){}}},emotes:async()=>({complete:true,emotes:{}})},cosmetics:()=>({resolve:async()=>null})})
  try{
   const url=server.address+'/vendor/psd2live-player/'
   const js=await fetch(url+'page.mjs')
   expect(js.status).toBe(200)
   expect(js.headers.get('content-type')).toContain('text/javascript')
   const wasm=await fetch(url+'assets/p2l_runtime.wasm')
   expect(wasm.headers.get('content-type')).toBe('application/wasm')
   expect(WebAssembly.validate(await wasm.arrayBuffer())).toBe(true)
   expect((await fetch(url+'player.html')).status).toBe(200)
  }finally{await server.close()}
 })
})
