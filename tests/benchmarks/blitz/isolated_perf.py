"""Report warm serialized frame timings (not GPU completion or FPS)."""
import json
import re
import statistics
import sys
from pathlib import Path

s=Path(sys.argv[1]).read_text()
patterns={
    "render_us": r"worker\] render rev=(\d+) size=640x360 us=(\d+)",
    "exchange_us": r"frame rev=(\d+) bytes=921600 exchange_us=(\d+) receive_us=\d+",
    "receive_us": r"frame rev=(\d+) bytes=921600 exchange_us=\d+ receive_us=(\d+)",
    "upload_call_us": r"upload rev=(\d+) us=(\d+)",
}
out={}
for key,pattern in patterns.items():
    values={int(rev):int(us) for rev,us in re.findall(pattern,s)}
    assert all(i in values for i in range(1,14)), (key, values)
    warm=[values[i] for i in range(2,14)]
    out[key]={"cold":values[1],"warm_median":statistics.median(warm),"warm_max":max(warm),"warm_n":len(warm)}
print(json.dumps(out,indent=2))
