import {describe,it,expect,vi} from 'vitest';
import {createPreviewLiveGate} from '../src/preview-live';

describe('preview live gate',()=>{
  it('does not enter live mode merely because a transport connected',()=>{
    const enter=vi.fn();const leave=vi.fn();
    const gate=createPreviewLiveGate({preview:true,onEnter:enter,onLeave:leave});
    gate.connectivityChanged(true);
    expect(gate.isLive()).toBe(false);
    expect(enter).not.toHaveBeenCalled();
  });

  it('enters on first actual live content and restores preview only after all sources disconnect',()=>{
    const enter=vi.fn();const leave=vi.fn();
    const gate=createPreviewLiveGate({preview:true,onEnter:enter,onLeave:leave});
    gate.contentArrived();
    expect(gate.isLive()).toBe(true);
    expect(enter).toHaveBeenCalledTimes(1);
    gate.contentArrived();
    expect(enter).toHaveBeenCalledTimes(1);
    gate.connectivityChanged(true);
    expect(leave).not.toHaveBeenCalled();
    gate.connectivityChanged(false);
    expect(gate.isLive()).toBe(false);
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('is inert outside studio preview mode',()=>{
    const enter=vi.fn();const leave=vi.fn();
    const gate=createPreviewLiveGate({preview:false,onEnter:enter,onLeave:leave});
    gate.contentArrived();gate.connectivityChanged(false);
    expect(gate.isLive()).toBe(false);
    expect(enter).not.toHaveBeenCalled();expect(leave).not.toHaveBeenCalled();
  });
});

it('keeps live content through retry states but returns to fixtures after terminal removal',async()=>{
 const {hasLiveSourceIntent}=await import('../src/preview-live');
 const leave=vi.fn(),gate=createPreviewLiveGate({preview:true,onEnter:vi.fn(),onLeave:leave});
 gate.contentArrived();
 for(const state of ['reconnecting','connecting','connected'] as const){
  gate.connectivityChanged(hasLiveSourceIntent(state));
  expect(gate.isLive()).toBe(true);
 }
 expect(leave).not.toHaveBeenCalled();
 gate.connectivityChanged(hasLiveSourceIntent('error'));
 expect(leave).toHaveBeenCalledOnce();
});
