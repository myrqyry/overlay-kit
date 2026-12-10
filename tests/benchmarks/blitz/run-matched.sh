#!/usr/bin/env bash
# Optional isolated comparison. Never install the module into the normal OBS profile.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(cd "$base/../../.." && pwd)
if [[ -z ${BLITZ_PROBE_WORKDIR:-} ]]; then
  export BLITZ_PROBE_WORKDIR=$(mktemp -d "${BLITZ_PROBE_SCRATCH:-/dev/shm}/blitz-qualification.XXXXXX")
  touch "$BLITZ_PROBE_WORKDIR/.blitz-probe-owned"
fi
[[ -f "$BLITZ_PROBE_WORKDIR/.blitz-probe-owned" ]]
BLITZ_PROBE_OBS=1 "$base/run.sh"
(cd "$repo"; pnpm exec vitest run tests/benchmarks/blitz/snapshot.test.ts tests/benchmarks/blitz/event-adapter.test.ts; pnpm exec tsx "$base/snapshot.ts" "$BLITZ_PROBE_WORKDIR/snapshots")
export PYTHONDONTWRITEBYTECODE=1
(cd "$BLITZ_PROBE_WORKDIR/probe"; CARGO_HOME="$BLITZ_PROBE_WORKDIR/cargo" CARGO_BUILD_JOBS="${BLITZ_PROBE_JOBS:-2}" cargo test --lib --locked)
ctest --test-dir "$BLITZ_PROBE_WORKDIR/obs-build" --output-on-failure
python3 "$base/snapshot_session_test.py" "$BLITZ_PROBE_WORKDIR"
python3 "$base/keyed_pixels_test.py" "$BLITZ_PROBE_WORKDIR"
python3 "$base/matched_obs.py" "$BLITZ_PROBE_WORKDIR" --mode all "$@"
