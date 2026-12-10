"""Independent pixels for snapshots, not a DOM-existence test."""
from PIL import Image
import sys
W,H=640,360
ROWS=[['a','b','c'],['a','b','c','d'],['a','c','d'],[],['b','c'],['c']]
COLORS={'a':(128,232,176),'b':(245,176,112),'c':(185,170,255),'d':(121,201,255)}
def check(image,stage):
    im=image.convert('RGBA'); assert im.size==(W,H),im.size
    for i in range(4):
        y=20+72*i
        if i>=len(ROWS[stage]):
            assert im.crop((20,y,460,y+64)).getchannel('A').getbbox() is None,('stale pixels',stage,i)
            continue
        panel=im.getpixel((445,y+32))
        assert all(abs(a-b)<=6 for a,b in zip(panel,(40,80,120,128))),('panel',stage,i,panel)
        badge=list(im.crop((28,y+16,60,y+48)).getdata())
        assert sum(g>140 and b>120 and a>200 and g-r>25 for r,g,b,a in badge)>100,('missing badge',stage,i)
        name=COLORS[ROWS[stage][i]]
        text=list(im.crop((70,y+4,260,y+35)).getdata())
        assert sum(a>200 and all(abs(v-c)<30 for v,c in zip((r,g,b),name)) for r,g,b,a in text)>8,('wrong name or row',stage,i,name)
        body=list(im.crop((70,y+30,430,y+62)).getdata())
        assert sum(a>200 and max(r,g,b)-min(r,g,b)>30 for r,g,b,a in body)>60,('missing emote',stage,i)
    for xy in [(0,0),(639,359),(500,50),(10,100)]: assert im.getpixel(xy)[3]==0,('outside',xy,im.getpixel(xy))
    if stage==3: assert im.getchannel('A').getbbox() is None
    return {'stage':stage,'rows':len(ROWS[stage]),'visible_pixels':sum(a>0 for a in im.getchannel('A').getdata())}
if __name__=='__main__': print(check(Image.open(sys.argv[1]),int(sys.argv[2])))
