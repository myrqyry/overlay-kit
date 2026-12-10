#!/usr/bin/env bash
# Exercise the same registered source with a rejected adapter and optionally
# with Mesa software GL. Keep captures separate from the GPU source oracle.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
exe=$1
fixtures=$2
work=$3
[[ -f "$work/.blitz-probe-owned" ]]
output=$(mktemp -d "$work/source-fallback.XXXXXX")
mkdir -p "$output/wrong-uuid"
cp "$fixtures"/stage-*.html "$output/wrong-uuid/"
timeout 90 "$exe" "$output/wrong-uuid" --source-wrong-uuid 2>&1 | tee "$output/wrong-uuid.log"
python3 "$base/gpu_native_source_pixels.py" "$output/wrong-uuid"
if [[ ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} == 1 ]]; then
    mkdir -p "$output/software"
    cp "$fixtures"/stage-*.html "$output/software/"
    LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=2 timeout 90 xvfb-run -a "$exe" "$output/software" --source 2>&1 | tee "$output/software.log"
    python3 "$base/gpu_native_source_pixels.py" "$output/software"
fi
