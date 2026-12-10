#!/usr/bin/env bash
# No changes to normal OBS; stage the isolated source and child into owned scratch.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
build=$1
fixtures=$2
work=$3
[[ -f "$work/.blitz-probe-owned" ]]
out=$(mktemp -d "$work/isolated-qualification.XXXXXX")
cmake --build "$build" --target blitz-isolated-qualification blitz-isolated-worker blitz-module-host -j2
cmake --install "$build" --prefix "$out/package" --component blitz-isolated
package="$out/package/blitz-isolated-qualification"
mkdir -p "$package/data"
if readelf -d "$package/bin/64bit/blitz-isolated-qualification.so" | grep -q liboverlay_blitz_probe; then
    echo 'unexpected renderer dependency in host'; exit 1
fi
for mode in disabled normal crash hang burst remove resize resize-hang benchmark benchmark-fresh software resize-cpu benchmark-cpu; do
    if [[ ( "$mode" == software || "$mode" == *-cpu ) && ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} != 1 ]]; then continue; fi
    mkdir "$out/$mode"
    cp "$fixtures"/stage-*.html "$out/$mode/"
    if [[ "$mode" == software || "$mode" == *-cpu ]]; then
        arg=normal; [[ "$mode" != *-cpu ]] || arg="${mode%-cpu}"
        LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=2 timeout 75 xvfb-run -a "$build/blitz-module-host" "$package" "$out/$mode" "--isolated-$arg" 2>&1 | tee "$out/$mode.log"
    else
        timeout 60 "$build/blitz-module-host" "$package" "$out/$mode" "--isolated-$mode" 2>&1 | tee "$out/$mode.log"
    fi
    log="$out/$mode.log"
    if [[ "$mode" == disabled ]]; then
        grep -q 'PASS: module opt-in gate refused registration' "$log"
        continue
    fi
    grep -q 'unload created=1 destroyed=1' "$log"
    if [[ "$mode" != resize* && "$mode" != remove ]]; then grep -q 'PASS: malformed snapshot blanked' "$log"; fi
    if [[ "$mode" == normal || "$mode" == resize || "$mode" == resize-hang || "$mode" == benchmark || "$mode" == benchmark-fresh || "$mode" == remove ]]; then
        grep -q 'blitz-isolated-worker] backend=gpu' "$log"
        if grep -q 'started cpu' "$log"; then exit 1; fi
    else
        grep -q 'blitz-isolated-worker] backend=cpu' "$log"
    fi
    if [[ "$mode" == crash ]]; then
        grep -q 'injected abort' "$log"; grep -q 'status=134' "$log"
    fi
    if [[ "$mode" == hang || "$mode" == burst || "$mode" == remove || "$mode" == resize-hang ]]; then
        grep -q 'injected hang' "$log"; grep -q 'status=9' "$log"
    fi
    python3 - "$log" <<'PY'
import re,sys
from pathlib import Path
s=Path(sys.argv[1]).read_text()
started=re.findall(r'\[blitz-isolated\] started \w+ pid=(\d+)',s)
reaped=re.findall(r'\[blitz-isolated\] reaped pid=(\d+) status=',s)
assert started and sorted(started)==sorted(reaped),(started,reaped)
print("PASS: every started child reaped",started)
PY
    if [[ "$mode" == remove ]]; then
        grep -q 'PASS: removed pending hung source' "$log"
    elif [[ "$mode" == resize* ]]; then
        python3 "$base/gpu_resize_pixels.py" "$out/$mode"
    elif [[ "$mode" == benchmark* ]]; then
        python3 "$base/gpu_module_pixels.py" "$out/$mode" --benchmark
        python3 "$base/isolated_perf.py" "$log"
        if [[ "$mode" == benchmark-fresh ]]; then grep -q "document=fresh" "$log"; else grep -q "document=retained" "$log"; fi
    elif [[ "$mode" == burst ]]; then
        grep -q 'PASS: no stale pixels during hung render and superseding clear' "$log"
        python3 "$base/gpu_module_pixels.py" "$out/$mode" --burst
    else
        python3 "$base/gpu_module_pixels.py" "$out/$mode"
    fi
done
for mode in gpu cpu; do
    if [[ "$mode" == cpu && ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} != 1 ]]; then continue; fi
    args=()
    [[ "$mode" != cpu ]] || args+=(--software)
    python3 "$base/run-source-events.py" "$build/blitz-module-host" "$out/relay-$mode" --isolated-package "$package" "${args[@]}"
    grep -q 'PASS: isolated module accepted eight relay snapshots, rejected two stale revisions' "$out/relay-$mode/obs.log"
    grep -q 'unload created=1 destroyed=1' "$out/relay-$mode/obs.log"
    grep -q "blitz-isolated-worker] backend=$mode" "$out/relay-$mode/obs.log"
done
node "$base/relay-worker-wire-test.mjs" "$package/bin/64bit/lib/relay-worker.cjs"
node "$base/relay-worker-wire-test.mjs" "$package/bin/64bit/lib/relay-worker.cjs" --rolling
for mode in gpu cpu; do
    if [[ "$mode" == cpu && ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} != 1 ]]; then continue; fi
    args=()
    [[ "$mode" != cpu ]] || args+=(--software)
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/configured-$mode" "${args[@]}"
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/artwork-$mode" --artwork "${args[@]}"
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/mixed-artwork-$mode" --mixed-artwork "${args[@]}"
    if [[ ${BLITZ_PROBE_SOAK:-0} == 1 ]]; then
        python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/soak-$mode" --soak "${args[@]}"
    fi
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/presentation-$mode" --presentation "${args[@]}"
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/policy-$mode" --policy "${args[@]}"
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/retain-fence-$mode" --retain-fence "${args[@]}"
    python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/stress-$mode" --stress "${args[@]}"
    if [[ ${BLITZ_PROBE_ROLLING_COMPARE:-0} == 1 ]]; then
        python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/rolling-strict-$mode" --rolling "${args[@]}"
        python3 "$base/run-configurable-live.py" "$build/blitz-module-host" "$package" "$out/rolling-retained-$mode" --rolling --retain "${args[@]}"
    fi
done
if [[ ${BLITZ_PROBE_GUI_LIVE:-0} == 1 ]]; then
    mkdir -p "$out/gui/snapshots"
    touch "$out/gui/.blitz-probe-owned"
    BLITZ_PROBE_ISOLATED_PACKAGE="$package" python3 "$base/matched_obs.py" "$out/gui" --mode native-live-module
fi
printf 'Isolated qualification package: %s\n' "$package"
