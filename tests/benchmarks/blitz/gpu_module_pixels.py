"""Independent oracle for scene frames captured by the relocated module host."""
import pathlib
import sys
from PIL import Image
from snapshot_pixels import W,H,check

directory=pathlib.Path(sys.argv[1])
schedule=(0,3,2,3,0) if sys.argv[2:]==["--burst"] else (0,1,2,3,0)
if sys.argv[2:]==["--benchmark"]: schedule=tuple(i%4 for i in range(13))
for i,stage in enumerate(schedule):
    data=bytearray((directory/f'module-{i}.rgba').read_bytes())
    assert len(data)==W*H*4
    for j in range(0,len(data),4):
        a=data[j+3]
        assert all(c<=a for c in data[j:j+3])
        if a:
            for c in range(j,j+3):data[c]=min(255,(data[c]*255+a//2)//a)
    print('MODULE',i,check(Image.frombytes('RGBA',(W,H),bytes(data)),stage))
print(f"PASS: {len(schedule)} independent packaged-module scene pixel checks")
