"""Actual scene captures at native sizes, not scaled 640x360 captures."""
import pathlib
import sys
from PIL import Image
from snapshot_pixels import ROWS, COLORS

schedule=[(640,360,0),(513,320,0),(801,420,1),(801,420,1),(801,420,3),(704,400,3),(640,360,0)]
directory=pathlib.Path(sys.argv[1])
for n,(w,h,stage) in enumerate(schedule):
    data=bytearray((directory/f'resize-{n}.rgba').read_bytes())
    assert len(data)==w*h*4
    for i in range(0,len(data),4):
        a=data[i+3]
        assert all(c<=a for c in data[i:i+3])
        if a:
            for c in range(i,i+3):
                data[c]=min(255,(data[c]*255+a//2)//a)
    im=Image.frombytes('RGBA',(w,h),bytes(data))
    for row in range(4):
        y=20+row*72
        if row>=len(ROWS[stage]):
            assert im.crop((0,y,w,y+64)).getchannel('A').getbbox() is None
            continue
        assert all(abs(a-b)<=6 for a,b in zip(im.getpixel((w-35,y+32)),(40,80,120,128)))
        badge=list(im.crop((28,y+16,60,y+48)).getdata())
        assert sum(g>140 and b>120 and a>200 and g-r>25 for r,g,b,a in badge)>100
        name=COLORS[ROWS[stage][row]]
        assert sum(a>200 and all(abs(v-c)<30 for v,c in zip((r,g,b),name)) for r,g,b,a in im.crop((70,y+4,260,y+35)).getdata())>8
        assert sum(a>200 and max(r,g,b)-min(r,g,b)>30 for r,g,b,a in im.crop((70,y+30,430,y+62)).getdata())>60
    assert im.crop((w-20,0,w,h)).getchannel('A').getbbox() is None
    assert im.crop((0,0,20,h)).getchannel('A').getbbox() is None
    if stage==3: assert im.getchannel('A').getbbox() is None
    print('RESIZE',n,w,h,'stage',stage,'visible',sum(a>0 for a in im.getchannel('A').getdata()))
assert (directory/'resize-2.rgba').read_bytes()==(directory/'resize-3.rgba').read_bytes()
print('PASS: seven resized scene captures, responsive edge, identities, invalid-size preservation')
