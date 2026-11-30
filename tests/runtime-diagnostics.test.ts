// @vitest-environment jsdom
import {describe,it,expect,vi} from 'vitest';
import {createRuntimeDiagnostics,summarizeFrameGaps,diagnosticsRequested} from '../demo/runtime-diagnostics';

describe('opt-in runtime diagnostics',()=>{
  it('requires an explicit debug flag',()=>{
    for(const query of ['','?debug=0','?debug=no','?foo=1'])expect(diagnosticsRequested(query)).toBe(false);
    for(const query of ['?debug=1','?debug=true'])expect(diagnosticsRequested(query)).toBe(true);
  });
  it('calculates percentiles and slow gaps without claiming OBS dropped frames',()=>{
    expect(summarizeFrameGaps([16,16,16,16,80])).toMatchObject({p50:16,p95:80,p99:80,worst:80,slow:1});
    expect(summarizeFrameGaps([NaN,0,-10,Infinity])).toBeNull();
  });
  it('publishes bounded samples, stops while hidden, resumes fresh and disposes idempotently',()=>{
    const callbacks=new Map<number,FrameRequestCallback>();
    let next=0,hidden=false;
    const request=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{callbacks.set(++next,cb);return next;});
    const cancel=vi.spyOn(window,'cancelAnimationFrame').mockImplementation(id=>{callbacks.delete(id);});
    const visibility=vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
    const host=document.createElement('div');document.body.append(host);
    const count=vi.fn(()=>7);
    const step=(t:number)=>{const pair=Array.from(callbacks.entries())[0]!;callbacks.delete(pair[0]);pair[1](t);};
    const diagnostic=createRuntimeDiagnostics(host,'wall',count);
    try{
      expect(callbacks.size).toBe(1);
      for(let i=0;i<=1000;i++)step(i);
      const state=diagnostic.snapshot()!;
      expect(state.samples).toBe(250);expect(state.fps).toBe(1000);
      expect(state.p95).toBe(1);expect(state.active).toBe(7);expect(count).toHaveBeenCalledTimes(1);
      hidden=true;document.dispatchEvent(new Event('visibilitychange'));
      expect(callbacks.size).toBe(0);expect(diagnostic.snapshot()).toBeNull();
      hidden=false;document.dispatchEvent(new Event('visibilitychange'));
      for(let i=0;i<=60;i++)step(100000+i*17);
      expect(diagnostic.snapshot()?.p95).toBe(17);
      expect(diagnostic.snapshot()?.fps).toBeLessThan(60);
      diagnostic.dispose();diagnostic.dispose();
      expect(callbacks.size).toBe(0);expect(host.childElementCount).toBe(0);
      document.dispatchEvent(new Event('visibilitychange'));expect(callbacks.size).toBe(0);
    }finally{diagnostic.dispose();host.remove();request.mockRestore();cancel.mockRestore();visibility.mockRestore();}
  });
});
