"""Hardware oracle: retained ordinary texture and staging buffer vs fresh GPU reference."""
import ctypes as C
import sys
from pathlib import Path
import numpy as np

lib=C.CDLL(sys.argv[1])
lib.blitz_gpu_open_sized.argtypes=[C.c_void_p,C.c_uint32,C.c_uint32]
lib.blitz_gpu_open_sized.restype=C.c_void_p
lib.blitz_gpu_close.argtypes=[C.c_void_p]
for name in ('blitz_gpu_reference_rgba','blitz_gpu_retained_rgba'):
    fn=getattr(lib,name)
    fn.argtypes=[C.c_void_p,C.c_char_p,C.c_size_t,C.c_void_p,C.c_size_t]
    fn.restype=C.c_int
uuid=bytes.fromhex(sys.argv[2].replace('-',''))
fixtures=Path(sys.argv[3])
for w,h in [(640,360),(513,320),(801,420)]:
    fresh=lib.blitz_gpu_open_sized(uuid,w,h)
    retained=lib.blitz_gpu_open_sized(uuid,w,h)
    assert fresh and retained
    try:
        a=np.empty((h,w,4),dtype=np.uint8);b=np.empty_like(a)
        for n in (0,1,2,3,0,0,2,1,3,0):
            html=(fixtures/f'stage-{n}.html').read_bytes().replace(b'width:440px',b'width:calc(100% - 40px)')
            for fn,ctx,out in ((lib.blitz_gpu_reference_rgba,fresh,a),(lib.blitz_gpu_retained_rgba,retained,b)):
                assert fn(ctx,html,len(html),out.ctypes.data,out.nbytes)==0
            delta=np.abs(a.astype(np.int16)-b.astype(np.int16))
            assert np.array_equal(a[:,:,3],b[:,:,3])
            assert delta.max()<=1 and np.count_nonzero(np.any(delta,axis=2))<=w*h*.001,(w,h,n,delta.max())
            if n==3:assert not b.any()
            before=b.copy()
            assert lib.blitz_gpu_retained_rgba(retained,b'invalid',7,b.ctypes.data,b.nbytes)==1
            assert np.array_equal(before,b)
        print(f'PASS: {w}x{h} 10 fresh/retained comparisons and invalid-output preservation')
    finally:
        lib.blitz_gpu_close(retained);lib.blitz_gpu_close(fresh)
