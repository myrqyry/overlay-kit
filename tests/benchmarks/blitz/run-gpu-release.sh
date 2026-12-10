#!/usr/bin/env bash
# Reuse the pinned qualification source/cache, but keep all release build
# outputs on an explicitly selected scratch filesystem (including NTFS).
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(cd "$base/../../.." && pwd)
: "${BLITZ_PROBE_WORKDIR:?Select an existing marked debug qualification directory}"
: "${BLITZ_PROBE_RELEASE_WORKDIR:?Select a dedicated marked release cache directory}"
source_work=$(realpath "$BLITZ_PROBE_WORKDIR")
work=$(realpath "$BLITZ_PROBE_RELEASE_WORKDIR")
[[ "$source_work" != "$work" && -f "$source_work/.blitz-probe-owned" && -f "$work/.blitz-probe-owned" ]]
[[ $(git -C "$source_work/blitz" rev-parse HEAD) == 56fe76f189d1c5b092d82d96f59b77728e5adcce ]]
[[ -z $(git -C "$source_work/blitz" status --porcelain) ]]
mkdir -p "$work/tmp" "$work/target" "$work/rebuild-comparison/snapshots" "$work/retained-comparison/snapshots"
# Use the same source path as the debug qualification to reuse Cargo metadata.
# Do not run simultaneously with a debug runner sharing this source directory.
export CARGO_HOME="$source_work/cargo" CARGO_TARGET_DIR="$work/target" TMPDIR="$work/tmp"
export CARGO_BUILD_JOBS="${BLITZ_PROBE_JOBS:-2}"
export XDG_RUNTIME_DIR="$source_work/xdg" PYTHONDONTWRITEBYTECODE=1
cp "$base/Cargo.toml.template" "$source_work/probe/Cargo.toml"
cp "$base/Cargo.lock" "$source_work/probe/Cargo.lock"
cp "$base/main.rs" "$base/lib.rs" "$base/gpu_interop.rs" "$source_work/probe/src/"
(cd "$source_work/probe"; cargo build --release --locked --offline --features interop) 2>&1 | tee "$work/build.log"
cmake -S "$base" -B "$work/obs-build" -DBLITZ_PROBE_INTEROP=ON -DCMAKE_BUILD_TYPE=Release -DBLITZ_PROBE_LIB="$work/target/release/liboverlay_blitz_probe.so" 2>&1 | tee "$work/cmake.log"
cmake --build "$work/obs-build" --target blitz-gpu-obs-probe blitz-gpu-publication-test -j2 2>&1 | tee -a "$work/cmake.log"
# Generate fresh fixtures rather than depending on preexisting capture files.
(cd "$repo"; pnpm exec tsx "$base/snapshot.ts" "$work/rebuild-comparison/snapshots")
cp "$work/rebuild-comparison/snapshots"/stage-*.html "$work/retained-comparison/snapshots/"
for mode in rebuild retained; do
  arg=--slots
  [[ "$mode" != rebuild ]] || arg=--slots-rebuild
  timeout 90 "$work/obs-build/blitz-gpu-obs-probe" "$work/$mode-comparison/snapshots" "$arg" > "$work/$mode-comparison.log" 2>&1
  python3 "$base/gpu_slot_pixels.py" "$work/$mode-comparison"
done
python3 "$base/gpu_slot_compare.py" "$work" release | tee "$work/gpu-slot-comparison.json"
ctest --test-dir "$work/obs-build" -R '^blitz-gpu-publication$' --output-on-failure
timeout 70 "$work/obs-build/blitz-gpu-obs-probe" "$work/retained-comparison/snapshots" --concurrent 2>&1 | tee "$work/concurrent.log"
python3 "$base/gpu_concurrent_pixels.py" "$work/retained-comparison/snapshots"
timeout 90 "$work/obs-build/blitz-gpu-obs-probe" "$work/retained-comparison/snapshots" --source 2>&1 | tee "$work/native-source.log"
python3 "$base/gpu_native_source_pixels.py" "$work/retained-comparison/snapshots"
"$base/run-source-fallback.sh" "$work/obs-build/blitz-gpu-obs-probe" "$work/retained-comparison/snapshots" "$work"
"$base/run-source-multi.sh" "$work/obs-build/blitz-gpu-obs-probe" "$work/retained-comparison/snapshots" "$work"
"$base/run-source-resize.sh" "$work/obs-build/blitz-gpu-obs-probe" "$work/retained-comparison/snapshots" "$work"
"$base/run-source-events.sh" "$work/obs-build/blitz-gpu-obs-probe" "$work"
"$base/run-module-package.sh" "$work/obs-build" "$work/retained-comparison/snapshots" "$work"
"$base/run-isolated-module.sh" "$work/obs-build" "$work/retained-comparison/snapshots" "$work"
