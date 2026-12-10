#!/usr/bin/env bash
# Optional upstream qualification; no global installation or OBS profile changes.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
revision=56fe76f189d1c5b092d82d96f59b77728e5adcce
if [[ -n ${BLITZ_PROBE_WORKDIR:-} ]]; then
  work=$BLITZ_PROBE_WORKDIR
  [[ -f "$work/.blitz-probe-owned" ]] || { echo 'Refusing unmarked workdir' >&2; exit 1; }
else
  work=$(mktemp -d "${BLITZ_PROBE_SCRATCH:-/dev/shm}/blitz-qualification.XXXXXX")
  touch "$work/.blitz-probe-owned"
fi
printf 'Qualification artifacts: %s\n' "$work"
if [[ ! -d "$work/blitz/.git" ]]; then
  git init -q "$work/blitz"
  git -C "$work/blitz" fetch --depth=1 https://github.com/DioxusLabs/blitz "$revision"
  git -C "$work/blitz" checkout --detach FETCH_HEAD
fi
[[ $(git -C "$work/blitz" rev-parse HEAD) == "$revision" ]]
[[ -z $(git -C "$work/blitz" status --porcelain) ]]
mkdir -p "$work/probe/src" "$work/cargo" "$work/xdg"
chmod 700 "$work/xdg"
cp "$base/Cargo.toml.template" "$work/probe/Cargo.toml"
cp "$base/Cargo.lock" "$work/probe/Cargo.lock"
cp "$base/main.rs" "$base/lib.rs" "$base/gpu_interop.rs" "$work/probe/src/"
features=()
if [[ ${BLITZ_PROBE_GPU:-0} == 1 ]]; then features=(--features gpu); fi
if [[ ${BLITZ_PROBE_INTEROP:-0} == 1 ]]; then features=(--features interop); fi
(cd "$work/probe"; CARGO_HOME="$work/cargo" CARGO_BUILD_JOBS="${BLITZ_PROBE_JOBS:-2}" cargo build --locked "${features[@]}")
exe="$work/probe/target/debug/overlay-blitz-probe"
python3 -c 'from PIL import Image; import sys; Image.new("RGBA",(320,240)).save(sys.argv[1])' "$work/blank.png"
if python3 "$base/check.py" "$work/blank.png" >/dev/null 2>&1; then echo 'Blank control unexpectedly accepted'; exit 1; fi
/usr/bin/time -f 'elapsed=%e max_rss_kib=%M' "$exe" "$base/fixture.html" "$work/cpu.png" cpu
python3 "$base/check.py" "$work/cpu.png"
if python3 "$base/check.py" "$work/cpu.png" removed >/dev/null 2>&1; then echo 'Stale row control unexpectedly accepted'; exit 1; fi
python3 "$base/check.py" "$work/cpu.png.removed.png" removed
if [[ ${BLITZ_PROBE_GPU:-0} == 1 ]]; then
  WGPU_BACKEND="${WGPU_BACKEND:-vulkan}" XDG_RUNTIME_DIR="$work/xdg" /usr/bin/time -f 'elapsed=%e max_rss_kib=%M' "$exe" "$base/fixture.html" "$work/gpu.png" gpu
  python3 "$base/check.py" "$work/gpu.png"
  python3 "$base/check.py" "$work/gpu.png.removed.png" removed
fi
if [[ ${BLITZ_PROBE_CHROMIUM:-1} == 1 ]]; then
  timeout 30 "${CHROMIUM:-chromium}" --headless --disable-gpu --no-first-run --no-default-browser-check --user-data-dir="$work/chromium-profile" --window-size=320,240 --default-background-color=00000000 --screenshot="$work/chromium.png" "file://$base/fixture.html" > "$work/chromium.log" 2>&1
  python3 "$base/check.py" "$work/chromium.png"
fi
if [[ ${BLITZ_PROBE_OBS:-0} == 1 ]]; then
  cmake -S "$base" -B "$work/obs-build" -DBLITZ_PROBE_INTEROP="${BLITZ_PROBE_INTEROP:-0}" -DBLITZ_PROBE_LIB="$work/probe/target/debug/liboverlay_blitz_probe.so"
  cmake --build "$work/obs-build" -j2
  LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=2 timeout 25 xvfb-run -a "$work/obs-build/blitz-obs-probe" "$base/fixture.html" > "$work/obs-software.log" 2>&1
  grep -E 'Loading up OpenGL|Native OBS output' "$work/obs-software.log"
  if [[ ${BLITZ_PROBE_OBS_HARDWARE:-0} == 1 ]]; then
    timeout 25 "$work/obs-build/blitz-obs-probe" "$base/fixture.html" > "$work/obs-hardware.log" 2>&1
    grep -E 'Loading up OpenGL|Native OBS output' "$work/obs-hardware.log"
  fi
fi
