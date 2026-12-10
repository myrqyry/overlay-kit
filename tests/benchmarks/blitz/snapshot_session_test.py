"""Direct native regression: retained worker state, real pixels, bounded ABI."""
import ctypes, pathlib, sys, time
from PIL import Image
from snapshot_pixels import check, W, H
work=pathlib.Path(sys.argv[1]);lib=ctypes.CDLL(str(work/'probe/target/debug/liboverlay_blitz_probe.so'))
new=lib.blitz_probe_session_new;new.argtypes=[ctypes.c_uint32,ctypes.c_uint32];new.restype=ctypes.c_void_p
render=lib.blitz_probe_session_render;render.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t];render.restype=ctypes.c_int
free=lib.blitz_probe_session_free;free.argtypes=[ctypes.c_void_p];free.restype=None
assert not new(0,H) and not new(1281,H)
ctx=new(W,H);assert ctx
try:
    buf=ctypes.create_string_buffer(W*H*4);saved=None
    for stage in (0,1,2,3,0):
        html=(work/'snapshots'/f'stage-{stage}.html').read_bytes();t=time.monotonic()
        assert render(ctx,html,len(html),buf,len(buf))==0
        elapsed=1000*(time.monotonic()-t);im=Image.frombytes('RGBA',(W,H),buf.raw);print(check(im,stage),round(elapsed,2),'ms',flush=True)
        if stage==0:
            if saved is None:saved=buf.raw
            else:assert saved==buf.raw,'restored frame changed'
        invalid=b'<div>invalid shell</div>';before=buf.raw
        assert render(ctx,invalid,len(invalid),buf,len(buf))==1
        assert render(ctx,html,len(html),buf,len(buf)-1)==1
        assert before==buf.raw,'invalid call mutated output'
finally:free(ctx)
