"""Report a matched fixture schedule, not an end-to-end performance benchmark."""
import json
import pathlib
import re
import statistics
import sys

work=pathlib.Path(sys.argv[1])
build=sys.argv[2] if len(sys.argv)==3 else 'debug'
if len(sys.argv)>3 or build not in ('debug','release'):
    raise SystemExit('usage: gpu_slot_compare.py WORKDIR [debug|release]')
def read(mode):
    log=(work/f'{mode}-comparison.log').read_text()
    rows=[dict(slot=int(slot),generation=int(generation),stage=int(stage),
               capture=bool(int(capture)),producer_ms=float(ms))
          for slot,generation,stage,capture,ms in re.findall(
              r'slot=(\d+) generation=(\d+) stage=(\d+) capture=(\d+) producer_ms=([\d.]+)',log)]
    assert len(rows)==22 and 'PASS: 22 generations' in log
    assert [r['generation'] for r in rows]==list(range(1,23))
    assert sum(r['capture'] for r in rows)==13
    warm=[r['producer_ms'] for r in rows[1:]]
    return dict(first_ms=rows[0]['producer_ms'],warm_median_ms=statistics.median(warm),
                warm_max_ms=max(warm),frames=rows)
rebuild=read('rebuild')
retained=read('retained')
def schedule(run):
    return [(r['slot'],r['generation'],r['stage'],r['capture']) for r in run['frames']]
assert schedule(rebuild)==schedule(retained)
report=dict(resolution=[640,360],build=build,warm_updates=21,
            rebuild=rebuild,retained=retained,
            median_ratio=rebuild['warm_median_ms']/retained['warm_median_ms'],
            scope='Producer render and synchronization only; oracle calls outside timing.')
print(json.dumps(report,indent=2))
