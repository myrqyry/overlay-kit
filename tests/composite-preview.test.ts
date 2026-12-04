import {expect,it,vi} from 'vitest';
import {compositePreviewCanvas,createLocalBackdrop} from '../src/preview-canvas';
it('uses one common 720p canvas without altering the independent preview settings',()=>{
 const settings={mode:'fixed' as const,width:420,height:900,backdrop:'dark' as const};
 expect(compositePreviewCanvas('busy')).toEqual({mode:'fixed',width:1280,height:720,backdrop:'busy'});
 expect(settings).toEqual({mode:'fixed',width:420,height:900,backdrop:'dark'});
 expect(compositePreviewCanvas('bad').backdrop).toBe('checker');
});
it('owns a single accepted image, revokes replacement and clear, and rejects oversize or unsupported files',async()=>{
 const create=vi.fn((file:Blob)=>'blob:'+file.size),revoke=vi.fn(),decode=vi.fn(async()=>({width:1920,height:1080}));
 const onChange=vi.fn(),owner=createLocalBackdrop({create,revoke,decode,onChange});
 const a=new File(['abc'],'shot.png',{type:'image/png'}),b=new File(['abcd'],'shot.webp',{type:'image/webp'});
 expect(await owner.select(a)).toBe(true);expect(onChange).toHaveBeenLastCalledWith('blob:3');
 expect(await owner.select(b)).toBe(true);expect(revoke).toHaveBeenCalledWith('blob:3');
 expect(await owner.select(new File(['x'],'bad.svg',{type:'image/svg+xml'}))).toBe(false);
 expect(await owner.select(new File([new Uint8Array(16*1024*1024+1)],'large.jpg',{type:'image/jpeg'}))).toBe(false);
 expect(create).toHaveBeenCalledTimes(2);owner.clear();expect(revoke).toHaveBeenCalledWith('blob:4');expect(onChange).toHaveBeenLastCalledWith(null);
 owner.dispose();
});
it('releases invalid and superseded images, including a pending decode at disposal',async()=>{
 const create=vi.fn((file:Blob)=>'blob:'+file.size),revoke=vi.fn(),onChange=vi.fn();
 const pending=new Map<string,(size:{width:number;height:number})=>void>();
 const owner=createLocalBackdrop({create,revoke,onChange,decode:url=>new Promise(resolve=>pending.set(url,resolve))});
 const file=(n:number)=>new File([new Uint8Array(n)],'test.png',{type:'image/png'});
 const a=owner.select(file(1)),b=owner.select(file(2));
 expect(revoke).toHaveBeenCalledWith('blob:1');
 pending.get('blob:2')!({width:400,height:300});expect(await b).toBe(true);
 pending.get('blob:1')!({width:400,height:300});expect(await a).toBe(false);
 const c=owner.select(file(3));pending.get('blob:3')!({width:10000,height:10000});expect(await c).toBe(false);
 expect(onChange).toHaveBeenLastCalledWith('blob:2');expect(revoke).toHaveBeenCalledWith('blob:3');
 const d=owner.select(file(4));owner.dispose();pending.get('blob:4')!({width:400,height:300});expect(await d).toBe(false);
 expect(revoke.mock.calls.flat().sort()).toEqual(['blob:1','blob:2','blob:3','blob:4']);
});
