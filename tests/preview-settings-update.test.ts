import {describe,it,expect,vi} from 'vitest';
import {updatePreviewFrame,suspendPreviewFrame,createFramePreview,isLiveRangePreview,diffPreviewSettings} from '../src/preview-settings';
import {DEFAULT_OPTIONS} from '../src/options';

describe('studio preview settings updates',()=>{
  it('boots by navigation once, then updates settings in the existing iframe',()=>{
    const postMessage=vi.fn();
    const frame={src:'about:blank',dataset:{},contentWindow:{postMessage}} as unknown as HTMLIFrameElement;
    expect(updatePreviewFrame(frame,'chat.html?preview=1',DEFAULT_OPTIONS,'http://local')).toBe('reload');
    expect(frame.src).toContain('chat.html?preview=1');
    frame.dataset.previewReady='true';
    const previous=frame.src;
    expect(updatePreviewFrame(frame,'chat.html?preview=1&font=31',{...DEFAULT_OPTIONS,font:31},'http://local')).toBe('update');
    expect(frame.src).toBe(previous);
    expect(postMessage).toHaveBeenCalledWith({type:'overlay-kit-preview-settings',settings:{...DEFAULT_OPTIONS,font:31}},'http://local');
  });

  it('discards a suspended runtime and boots fresh with the latest settings on resume',()=>{
    const postMessage=vi.fn();
    const frame={src:'chat.html?preview=1',dataset:{previewReady:'true'},contentWindow:{postMessage}} as unknown as HTMLIFrameElement;
    suspendPreviewFrame(frame);
    expect(frame.src).toBe('about:blank');
    expect(frame.dataset.previewReady).toBe('false');
    suspendPreviewFrame(frame);
    expect(updatePreviewFrame(frame,'chat.html?preview=1&font=42',{...DEFAULT_OPTIONS,font:42},'http://local')).toBe('reload');
    expect(frame.src).toContain('font=42');
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('can explicitly reload when the source identity changes',()=>{
    const postMessage=vi.fn();
    const frame={src:'chat.html?preview=1',dataset:{previewReady:'true'},contentWindow:{postMessage}} as unknown as HTMLIFrameElement;
    expect(updatePreviewFrame(frame,'chat.html?preview=1&channel=next',DEFAULT_OPTIONS,'http://local',true)).toBe('reload');
    expect(frame.src).toContain('channel=next');
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe('transient range preview',()=>{
  it('coalesces a burst to the latest value and cancels stale scheduled work',()=>{
    const frames=new Map<number,FrameRequestCallback>();let id=0;
    const send=vi.fn();
    const preview=createFramePreview<string>(send,{
      request:callback=>{frames.set(++id,callback);return id;},
      cancel:handle=>{frames.delete(handle);},
    });
    preview.queue('20');preview.queue('30');preview.queue('40');
    expect(frames.size).toBe(1);expect(send).not.toHaveBeenCalled();
    const [handle,run]=Array.from(frames.entries())[0]!;frames.delete(handle);run(0);
    expect(send).toHaveBeenCalledExactlyOnceWith('40');
    preview.queue('50');preview.cancel();
    expect(frames.size).toBe(0);expect(send).toHaveBeenCalledTimes(1);
    preview.queue('60');
    expect(frames.size).toBe(1);
  });
  it('keeps destructive capacity and timing controls commit-only',()=>{
    for(const key of ['font','usernameSize','backgroundAlpha','wallSize','wallSpeed','avatarSize','eventFont'] as const)
      expect(isLiveRangePreview(key)).toBe(true);
    for(const key of ['max','wallMax','avatarsMax','ttl','repeatWindow','letterEnterMs','eventDuration'] as const)
      expect(isLiveRangePreview(key)).toBe(false);
  });
  it('passes only changed renderer settings',()=>{
    const previous={fontSize:20,showNames:true,letterEnter:'typewriter'};
    expect(diffPreviewSettings(previous,{...previous,fontSize:32})).toEqual({fontSize:32});
    expect(diffPreviewSettings(previous,{...previous})).toEqual({});
  });
});
