"""Independent semantic pixel checks on imported GPU and CPU fallback frames."""
import ctypes, pathlib, sys
from PIL import Image
from snapshot_pixels import check, W, H
work=pathlib.Path(sys.argv[1]);directory=work/'snapshots'
lib=ctypes.CDLL(str(work/'probe/target/debug/liboverlay_blitz_probe.so'))
render=lib.blitz_probe_snapshot_rgba
render.argtypes=[ctypes.c_char_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t,ctypes.c_uint32,ctypes.c_uint32];render.restype=ctypes.c_int
for i,stage in enumerate((0,1,2,3,0)):
    gpu=Image.frombytes('RGBA',(W,H),(directory/f'gpu-obs-{i}.rgba').read_bytes());print('GPU',check(gpu,stage))
    html=(directory/f'stage-{stage}.html').read_bytes();buf=ctypes.create_string_buffer(W*H*4)
    assert render(html,len(html),buf,len(buf),W,H)==0
    print('CPU',check(Image.frombytes('RGBA',(W,H),buf.raw),stage))
print('PASS: independent semantic pixel checks on all five GPU and CPU frames')
