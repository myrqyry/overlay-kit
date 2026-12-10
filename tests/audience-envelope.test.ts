import {describe,it,expect,vi} from 'vitest';
import {parseAudienceEnvelope,createAudienceGlow} from '../src/audience-envelope';
import {readOptions,writeOptions,normalizeOptions} from '../src/options';
const sample={version:1,scope:'twitch:room',session:'1',level:.8,participants:4,timestamp:10000};
describe('scoped audience observation',()=>{
 it('round trips the wall-only creative control',()=>{
  expect(readOptions('','wall').wallAudienceGlow).toBe(false);
  const query=writeOptions(normalizeOptions({wallAudienceGlow:true}),'wall');
  expect(query).toContain('audienceGlow=1');
  expect(readOptions('?'+query,'wall').wallAudienceGlow).toBe(true);
  expect(writeOptions(normalizeOptions({wallAudienceGlow:true}),'chat')).not.toContain('audienceGlow');
 });
 it('rejects foreign, stale, future and malformed observations',()=>{
  expect(parseAudienceEnvelope(JSON.stringify(sample),'twitch:room',10000)).toEqual(sample);
  for(const change of [{scope:'kick:room'},{timestamp:9249},{timestamp:10001},{level:2},{participants:257},{session:'0'},{version:2}]){
   expect(parseAudienceEnvelope(JSON.stringify({...sample,...change}),'twitch:room',10000)).toBeNull();
  }
 });
 it('updates a single existing wall style and expires at the original deadline',()=>{
  vi.useFakeTimers();vi.setSystemTime(10000);
  try{
   const root=document.createElement('div');
   const glow=createAudienceGlow(root);
   expect(glow.receive(sample)).toBe(true);
   expect(root.style.getPropertyValue('--wall-audience-filter')).toContain('drop-shadow');
   vi.advanceTimersByTime(400);
   expect(glow.receive(sample)).toBe(false);
   vi.advanceTimersByTime(351);
   expect(root.style.getPropertyValue('--wall-audience-filter')).toBe('');
   expect(glow.receive({...sample,timestamp:10751})).toBe(true);
   glow.remove('kick:room');expect(root.style.getPropertyValue('--wall-audience-filter')).not.toBe('');
   glow.remove('twitch:room');expect(root.style.getPropertyValue('--wall-audience-filter')).toBe('');
   glow.dispose();expect(vi.getTimerCount()).toBe(0);
  }finally{vi.useRealTimers();}
 });
});
