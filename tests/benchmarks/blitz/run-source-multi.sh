#!/usr/bin/env bash
# Side-by-side independent source lifecycle/semantic checks.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
exe=$1
fixtures=$2
work=$3
[[ -f "$work/.blitz-probe-owned" ]]
output=$(mktemp -d "$work/source-multi.XXXXXX")
for mode in gpu mixed software; do
    if [[ $mode == software && ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} != 1 ]]; then
        continue
    fi
    mkdir -p "$output/$mode"
    cp "$fixtures"/stage-*.html "$output/$mode/"
    if [[ $mode == software ]]; then
        LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=2 timeout 100 xvfb-run -a "$exe" "$output/$mode" --source-multi 2>&1 | tee "$output/$mode.log"
    else
        arg=--source-multi
        [[ $mode != mixed ]] || arg=--source-multi-mixed
        timeout 100 "$exe" "$output/$mode" "$arg" 2>&1 | tee "$output/$mode.log"
    fi
    python3 "$base/gpu_multi_source_pixels.py" "$output/$mode"
done
