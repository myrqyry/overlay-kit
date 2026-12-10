import {it,expect,vi} from 'vitest';
import {choosePlayer,mountNowPlaying} from '../src/now-playing';
const a={id:'org.mpris.MediaPlayer2.a',title:'<b>Literal</b>',artist:'Artist',album:'Album',status:'Playing' as const,positionMs:5000,durationMs:10000};
const b={...a,id:'org.mpris.MediaPlayer2.b',title:'Second',status:'Paused' as const};
it('prefers playing, retains active player on ties, respects explicit selection',()=>{
 expect(choosePlayer([b,a],'auto',b.id)).toEqual(a);
 expect(choosePlayer([a,{...b,status:'Playing'}],'auto',b.id)?.id).toBe(b.id);
 expect(choosePlayer([b,a],b.id)).toEqual(b);
 expect(choosePlayer([a],b.id)).toBeNull();
 expect(choosePlayer([{...a,status:'Stopped'}],'auto')).toBeNull();
});
it('renders literal text, progress, pause and disappearance without rebuilding nodes',async()=>{
 const root=document.createElement('main');
 const load=vi.fn().mockResolvedValueOnce({version:1,players:[a]}).mockResolvedValueOnce({version:1,players:[b]}).mockResolvedValueOnce({version:1,players:[]});
 const widget=mountNowPlaying(root,{load,intervalMs:60000});
 try{
  await widget.refresh();
  const title=root.querySelector('.np-title');
  expect(title?.textContent).toBe(a.title);expect(title?.children.length).toBe(0);
  expect(root.querySelector('progress')?.value).toBe(.5);
  await widget.refresh();
  expect(root.querySelector('.np-title')).toBe(title);
  expect(root.dataset.state).toBe('paused');
  await widget.refresh();expect(root.hidden).toBe(true);expect(title?.textContent).toBe('');
 }finally{widget.dispose();}
});
it('does not overlap requests or apply a late result after disposal',async()=>{
 const root=document.createElement('main');let finish!:(value:unknown)=>void;
 const load=vi.fn(()=>new Promise<unknown>(resolve=>{finish=resolve;}));
 const widget=mountNowPlaying(root,{load,intervalMs:60000});
 const pending=widget.refresh();const duplicate=widget.refresh();
 expect(load).toHaveBeenCalledTimes(1);widget.dispose();
 finish({version:1,players:[a]});await Promise.all([pending,duplicate]);
 expect(root.hidden).toBe(true);expect(root.textContent).toBe('');
});

it('updates artwork and clears stale covers on missing or changed tracks',async()=>{
 const root=document.createElement('main');
 const artwork='data:image/jpeg;base64,/9j/2Q==';
 const load=vi.fn().mockResolvedValueOnce({version:1,players:[{...a,artwork}]}).mockResolvedValueOnce({version:1,players:[b]});
 const widget=mountNowPlaying(root,{load,intervalMs:60000});
 try{
  await widget.refresh();const cover=root.querySelector<HTMLImageElement>('.np-artwork')!;
  expect(cover.getAttribute('src')).toBe(artwork);
  await widget.refresh();expect(cover.hidden).toBe(true);expect(cover.hasAttribute('src')).toBe(false);
 }finally{widget.dispose();}
});
