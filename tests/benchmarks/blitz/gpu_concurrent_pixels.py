"""Check actual OBS callback test-target captures; no oracle on video thread."""
import pathlib
import sys
from PIL import Image
from snapshot_pixels import W, H, check

directory=pathlib.Path(sys.argv[1])
for i,stage in enumerate((0,3,3,2,3,0,3,3)):
    image=Image.frombytes('RGBA',(W,H),(directory/f'concurrent-{i}.rgba').read_bytes())
    print('CONCURRENT',i,check(image,stage))
print('PASS: all eight concurrent OBS callback captures')
