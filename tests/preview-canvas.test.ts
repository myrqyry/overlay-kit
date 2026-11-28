import {describe,it,expect} from 'vitest';
import {restorePreviewCanvases,normalizePreviewCanvas,fitPreviewScale} from '../src/preview-canvas';
describe('preview canvas geometry and persistence',()=>{
 it('preserves responsive defaults and independent overlay settings',()=>{
  const restored=restorePreviewCanvases({chat:{mode:'fixed',width:320,height:900,backdrop:'light'}});
  expect(restored.chat).toEqual({mode:'fixed',width:320,height:900,backdrop:'light'});
  expect(restored.wall.mode).toBe('responsive');
  expect(restored.wall.backdrop).toBe('checker');
  expect(restored.avatars).not.toBe(restored.events);
 });
 it('bounds dimensions and rejects invalid modes and backdrops',()=>{
  expect(normalizePreviewCanvas({mode:'fixed',width:1,height:99999,backdrop:'url(evil)'})).toEqual({mode:'fixed',width:64,height:4096,backdrop:'checker'});
  expect(normalizePreviewCanvas({mode:'bogus',width:'no',height:NaN})).toEqual({mode:'responsive',width:1280,height:720,backdrop:'checker'});
 });
 it('fits without stretching or upscaling and safely ignores hidden panels',()=>{
  expect(fitPreviewScale(800,500,1920,1080)).toBeCloseTo(800/1920);
  expect(fitPreviewScale(800,500,320,900)).toBeCloseTo(500/900);
  expect(fitPreviewScale(800,500,320,200)).toBe(1);
  expect(fitPreviewScale(0,500,320,200)).toBe(0);
 });
});
