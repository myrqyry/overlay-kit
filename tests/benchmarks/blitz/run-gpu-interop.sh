#!/usr/bin/env bash
# Isolated explicit hardware gate; never install into the normal OBS profile.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(cd "$base/../../.." && pwd)
if [[ -z ${BLITZ_PROBE_WORKDIR:-} ]]; then
  export BLITZ_PROBE_WORKDIR=$(mktemp -d "${BLITZ_PROBE_SCRATCH:-/dev/shm}/blitz-qualification.XXXXXX")
  touch "$BLITZ_PROBE_WORKDIR/.blitz-probe-owned"
fi
work=$BLITZ_PROBE_WORKDIR
[[ -f "$work/.blitz-probe-owned" ]]
BLITZ_PROBE_GPU=1 BLITZ_PROBE_OBS=1 BLITZ_PROBE_INTEROP=1 "$base/run.sh"
(cd "$repo"; pnpm exec tsx "$base/snapshot.ts" "$work/snapshots")
export PYTHONDONTWRITEBYTECODE=1 XDG_RUNTIME_DIR="$work/xdg"
exe="$work/obs-build/blitz-gpu-obs-probe"
# Negative control: software path must not silently select another Vulkan GPU.
# On a software driver with actual export support, UUID matching may succeed;
# this specific negative gate is for the tested Mesa llvmpipe configuration.
if [[ ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} == 1 ]]; then
  rc=0; LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=2 timeout 45 xvfb-run -a "$exe" "$work/snapshots" > "$work/gpu-interop-software.log" 2>&1 || rc=$?
  [[ "$rc" == 77 ]] || { cat "$work/gpu-interop-software.log"; echo "Expected unsupported status 77, got $rc" >&2; exit 1; }
fi
timeout 45 "$exe" "$work/snapshots" | tee "$work/gpu-interop-obs.log"
python3 "$base/gpu_obs_pixels.py" "$work" | tee "$work/gpu-interop-pixels.log"
timeout 90 "$exe" "$work/snapshots" --slots | tee "$work/gpu-interop-slots.log"
python3 "$base/gpu_slot_pixels.py" "$work" | tee "$work/gpu-interop-slot-pixels.log"
if [[ ${BLITZ_PROBE_COMPARE_REBUILD:-0} == 1 ]]; then
  for mode in rebuild retained; do
    mkdir -p "$work/$mode-comparison/snapshots"
    cp "$work/snapshots"/stage-*.html "$work/$mode-comparison/snapshots/"
    arg=--slots
    [[ $mode != rebuild ]] || arg=--slots-rebuild
    timeout 90 "$exe" "$work/$mode-comparison/snapshots" "$arg" > "$work/$mode-comparison.log" 2>&1
    python3 "$base/gpu_slot_pixels.py" "$work/$mode-comparison"
  done
  python3 "$base/gpu_slot_compare.py" "$work" | tee "$work/gpu-slot-comparison.json"
fi
ctest --test-dir "$work/obs-build" --output-on-failure
timeout 70 "$exe" "$work/snapshots" --concurrent 2>&1 | tee "$work/gpu-interop-concurrent.log"
python3 "$base/gpu_concurrent_pixels.py" "$work/snapshots"
timeout 90 "$exe" "$work/snapshots" --source 2>&1 | tee "$work/gpu-native-source.log"
python3 "$base/gpu_native_source_pixels.py" "$work/snapshots"
"$base/run-source-fallback.sh" "$exe" "$work/snapshots" "$work"
"$base/run-source-multi.sh" "$exe" "$work/snapshots" "$work"
"$base/run-source-resize.sh" "$exe" "$work/snapshots" "$work"
"$base/run-source-events.sh" "$exe" "$work"
"$base/run-module-package.sh" "$work/obs-build" "$work/snapshots" "$work"
"$base/run-isolated-module.sh" "$work/obs-build" "$work/snapshots" "$work"
