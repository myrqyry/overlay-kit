"""Independent oracle for actual scene draws, which use premultiplied alpha."""
import pathlib
import sys
from PIL import Image
from snapshot_pixels import W, H, check

directory = pathlib.Path(sys.argv[1])
for i, stage in enumerate((0,1,3,3,1,3,0,3,2,3)):
    data = bytearray((directory/f'source-{i}.rgba').read_bytes())
    assert len(data)==W*H*4
    for j in range(0,len(data),4):
        a=data[j+3]
        assert all(c<=a for c in data[j:j+3]), ('not premultiplied',i,j)
        if a:
            for c in range(j,j+3):
                data[c]=min(255,(data[c]*255+a//2)//a)
    print('SOURCE',i,check(Image.frombytes('RGBA',(W,H),bytes(data)),stage))
print('PASS: all ten actual scene captures')
