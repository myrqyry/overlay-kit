#!/usr/bin/env bash
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
exe=$1
fixtures=$2
work=$3
[[ -f "$work/.blitz-probe-owned" ]]
output=$(mktemp -d "$work/source-resize.XXXXXX")
mkdir -p "$output/gpu"
cp "$fixtures"/stage-*.html "$output/gpu/"
timeout 100 "$exe" "$output/gpu" --source-resize 2>&1 | tee "$output/gpu.log"
python3 "$base/gpu_resize_pixels.py" "$output/gpu"
if [[ ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} == 1 ]]; then
    mkdir -p "$output/cpu"
    cp "$fixtures"/stage-*.html "$output/cpu/"
    LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=2 timeout 100 xvfb-run -a "$exe" "$output/cpu" --source-resize 2>&1 | tee "$output/cpu.log"
    python3 "$base/gpu_resize_pixels.py" "$output/cpu"
fi
