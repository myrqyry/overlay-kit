"""Semantic pixel oracle for the fixed reusable-slot schedule."""
import pathlib
import sys
from PIL import Image
from snapshot_pixels import W,H,check

# These are the actual captured generations in gpu_obs_probe.cpp (0-based).
expected = [(0,0),(1,1),(2,2),(3,3),(6,1),(7,2),(8,0),
            (11,3),(14,2),(17,1),(19,3),(20,1),(21,1)]
directory = pathlib.Path(sys.argv[1])/'snapshots'
for generation, stage in expected:
    path=directory/f'slot-{generation}-stage-{stage}.rgba'
    image=Image.frombytes('RGBA',(W,H),path.read_bytes())
    print('SLOT',generation+1,check(image,stage))
print(f'PASS: {len(expected)} reusable-slot semantic pixel checks')
