#!/usr/bin/env bash
# Stream normalized synthetic events through the adapter and actual source.
set -euo pipefail
base=$(cd -- "$(dirname -- "$0")" && pwd)
exe=$1
work=$2
[[ -f "$work/.blitz-probe-owned" ]]
output=$(mktemp -d "$work/source-events.XXXXXX")
python3 "$base/run-source-events.py" "$exe" "$output/gpu"
if [[ ${BLITZ_PROBE_SOFTWARE_NEGATIVE:-0} == 1 ]]; then
    python3 "$base/run-source-events.py" "$exe" "$output/cpu" --software
fi
