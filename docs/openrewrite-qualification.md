# OpenRewrite TypeScript qualification

2026-11-28, based on 6c4f632 (synchronized to private development main).
The old openrewrite/rewrite-javascript repository was archived on
2025-05-12. Current JavaScript/TypeScript implementation lives in
openrewrite/rewrite. The published @openrewrite/rewrite 8.120.0
package uses the Moderne Source Available License. The published
library was installed in an isolated scratch directory with lifecycle
scripts disabled. No Moderne CLI, external service, account setup,
global install, source upload, or runtime dependency.

The official CLI's private-repository license is separate from the
source-available library's own-code usage. See:
https://docs.openrewrite.org/licensing/openrewrite-licensing
and https://docs.openrewrite.org/authoring-recipes/javascript-recipe-development-environment .
This direct-library experiment is not a qualification of the CLI or
commercial distribution rights.

## Reproduce

Create an external temporary directory and install the pinned package:

```sh
tool_dir=$(mktemp -d)
npm install --prefix "$tool_dir" --ignore-scripts --no-audit --no-fund --save-exact @openrewrite/rewrite@8.120.0
REWRITE_TOOL_DIR="$tool_dir" node tests/benchmarks/rewrite/probe.mjs
```

The probe invokes the actual library parser, printer, visitor and
AddParseIntRadix recipe. It checks a forbidden renderer transport
import and permitted normalized data/helper imports; the editor is
allowed to connect sources. The recipe fixture preserves its comment,
adds an explicit decimal radix, and is idempotent on that fixture.
The dry run does not apply recipe output.

All 93 TypeScript files under src/ and demo/ parsed and printed
byte-for-byte equivalently (UTF-8 text), no parse errors or mismatches.
The nine explicitly listed renderer modules had zero direct forbidden
static imports, and no files were changed by the built-in radix dry run.
No changes were required to the production source.

The probe deliberately uses parseOnly, not type attribution. It checks
only selected static import boundaries, not transitive dependencies,
dynamic imports, re-exports, aliased package resolution, or actual
resource ownership. It does not claim proof of absence of resource
leaks or automatic refactoring safety. A recipe fixture passing does
not justify changing implicit radix semantics for arbitrary inputs.
The future recipes for geometry and lifecycle should characterize
scope, aliases, ownership and cleanup paths before being used to fix
anything. Prefer report-only checks and negative controls first.
No new package added to Overlay Kit or its lockfile; no deployment.

## Resource and geometry review

The optional second probe uses the same real OpenRewrite visitor:

```sh
REWRITE_TOOL_DIR="$tool_dir" node tests/benchmarks/rewrite/lifecycle-probe.mjs
```

Fifteen positive/negative fixtures cover literal document/window events,
matching named callback removal, differing target/capture, unknown capture,
inline handlers, once/signal options, mixed geometry reads and style
writes within explicit loops, batched loops, nested function boundaries,
and irrelevant comment/string text. The probe checks exact parse/print
round trips before visiting. No source is rewritten.

The 93-file corpus produced three unpaired global listener leads
(document keydown, window storage, document visibilitychange), all in
demo/studio.ts and all registered once for the lifetime of that page.
There is no evidence of repeated mount/unmount leakage. Eleven other
global additions use once/signal options: pagehide handlers and the
live platform picker, source chips and workspace tab actions, whose
dispose methods abort their controllers. A signal option by itself
does not prove an abort actually occurs. These are review categories,
not certified safe/unsafe outcomes.

One explicit loop contains layout reads and style writes:
src/renderers.ts, syncFloatingNameplateNotch, reads frame/offset
geometry and sets clipPath for paint-outline rings. clip-path affects
painting rather than box layout, so the scan alone does not establish
a forced-layout bottleneck. No speculative production edit.

The rules are deliberately syntactic: static same-file callback name,
event, receiver and capture matching; no binding identity, control-flow,
call-graph, alias, computed event name, timer/RAF/observer or DOM ownership
proof. Nested function bodies are excluded from outer loop counts.
The geometry rule cannot detect interleaving hidden in helper calls
or distinguish guaranteed layout-invalidating writes. Separate browser
profiling and lifecycle tests are required before acting on leads.
No production code, dependency graph or existing test suite changed.
