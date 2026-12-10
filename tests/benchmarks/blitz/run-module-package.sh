#!/usr/bin/env bash
# Stage a relocatable experimental module into owned scratch only.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
build=$1
fixtures=$2
work=$3
[[ -f "$work/.blitz-probe-owned" ]]
out=$(mktemp -d "$work/module-qualification.XXXXXX")
cmake --build "$build" --target blitz-native-qualification blitz-module-host -j2
cmake --install "$build" --prefix "$out/package" --component blitz-qualification
package="$out/package/blitz-native-qualification"
mkdir -p "$package/data" "$out/host" "$out/gui/snapshots"
cp "$fixtures"/stage-*.html "$out/host/"
cp "$fixtures"/stage-*.html "$out/gui/snapshots/"
touch "$out/gui/.blitz-probe-owned"
timeout 60 "$build/blitz-module-host" "$package" "$out/host" --disabled 2>&1 | tee "$out/disabled.log"
timeout 60 "$build/blitz-module-host" "$package" "$out/host" 2>&1 | tee "$out/host.log"
grep -q 'backend=gpu' "$out/host.log"
grep -q 'unload created=1 destroyed=1' "$out/host.log"
python3 "$base/gpu_module_pixels.py" "$out/host"
mkdir "$out/import-failure"
cp "$fixtures"/stage-*.html "$out/import-failure/"
timeout 60 "$build/blitz-module-host" "$package" "$out/import-failure" --fail-import 2>&1 | tee "$out/import-failure.log"
grep -q 'import GL error 0x501' "$out/import-failure.log"
grep -q 'startup import failed at slot 1; unpublished rollback=1' "$out/import-failure.log"
grep -q 'backend=cpu' "$out/import-failure.log"
grep -q 'source retired epochs=2' "$out/import-failure.log"
grep -q 'unload created=1 destroyed=1' "$out/import-failure.log"
python3 "$base/gpu_module_pixels.py" "$out/import-failure"
mkdir "$out/pool-failure"
cp "$fixtures"/stage-*.html "$out/pool-failure/"
timeout 60 "$build/blitz-module-host" "$package" "$out/pool-failure" --fail-pool 2>&1 | tee "$out/pool-failure.log"
grep -q 'Blitz injected startup FD export failure' "$out/pool-failure.log"
grep -q 'GPU pool initialization failed; falling back' "$out/pool-failure.log"
grep -q 'backend=cpu' "$out/pool-failure.log"
grep -q 'unload created=1 destroyed=1' "$out/pool-failure.log"
python3 "$base/gpu_module_pixels.py" "$out/pool-failure"
for mode in fail-forward fail-reverse retry-fence; do
    mkdir "$out/$mode"
    cp "$fixtures"/stage-*.html "$out/$mode/"
    timeout 60 "$build/blitz-module-host" "$package" "$out/$mode" "--$mode" 2>&1 | tee "$out/$mode.log"
    grep -q 'backend=gpu' "$out/$mode.log"
    grep -q 'unload created=1 destroyed=1' "$out/$mode.log"
    if [[ "$mode" == retry-fence ]]; then
        grep -q 'fence retry confirmed original submission completed' "$out/$mode.log"
        if grep -q 'backend=cpu' "$out/$mode.log"; then exit 1; fi
    else
        grep -q 'recoverable producer failure; retiring GPU epoch' "$out/$mode.log"
        grep -q 'backend=cpu' "$out/$mode.log"
        grep -q 'source retired epochs=2' "$out/$mode.log"
    fi
    python3 "$base/gpu_module_pixels.py" "$out/$mode"
done
if [[ ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} == 1 ]]; then
    BLITZ_PROBE_MODULE_PACKAGE="$out/package" python3 "$base/matched_obs.py" "$out/gui" --mode native-gpu-module
fi
printf 'Staged qualification package: %s\n' "$package"
