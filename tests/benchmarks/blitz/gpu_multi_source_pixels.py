"""Independent semantic oracle for two actual side-by-side OBS scene sources."""
import pathlib
import sys
from PIL import Image
from snapshot_pixels import W, H, check

schedule = [(0,2),(3,2),(3,1),(0,1),(3,1),(3,0),(2,0),
            (3,0),(1,0),(3,0),(3,3),(3,2),(3,3)]
directory = pathlib.Path(sys.argv[1])
for n, stages in enumerate(schedule):
    data = bytearray((directory/f'multi-{n}.rgba').read_bytes())
    assert len(data) == 2*W*H*4
    for j in range(0,len(data),4):
        a=data[j+3]
        assert all(c<=a for c in data[j:j+3]), ('not premultiplied',n,j)
        if a:
            for c in range(j,j+3):
                data[c]=min(255,(data[c]*255+a//2)//a)
    image=Image.frombytes('RGBA',(2*W,H),bytes(data))
    for side,stage in enumerate(stages):
        crop=image.crop((side*W,0,(side+1)*W,H))
        print('MULTI',n,'left' if side==0 else 'right',check(crop,stage))
print('PASS: 26 independent source regions in 13 simultaneous scene captures')
