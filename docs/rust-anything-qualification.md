# Rust Anything qualification

2026-11-28. Test-only experiment, based on development commit 6a6e4b2.
Tool: rust-anything 5.0.2, upstream HEAD
7314757bde8bb75be41e138d291c20f3d3211931. The Linux x86-64 release archive
SHA-256 matched its published release asset digest
0675501ea116cc45de8d55470283e860c0b7c498f3d9431ad1c42638b280995b.
No global installation, agent setup, automatic port, external model,
or production source replacement. All third-party tool files and generated
crates were isolated outside the checkout.

## Reproduce

With Rust Anything 5.0.2, Node 24 and the existing Rust wasm32 toolchain:

```sh
RUST_ANYTHING_BIN=/path/to/rust-anything node tests/benchmarks/physics/run-rust-anything-probe.mjs
```

Optional BENCH_TMPDIR chooses scratch storage and KEEP_PROBE=1 retains the
generated cases/crates for inspection. The harness copies the numeric
part of the actual wall solver into a temporary package and compiles the
existing experimental Rust solver (wall.rs) without Cargo dependencies.
It invokes bridge, record, and diff using an explicitly supplied module;
it does not invoke enable, go, setup, or the full gate. The published
5.0.2 CLI record help did not expose the sandbox option described by
the checkout documentation. Only isolated, inspected numeric code and
synthetic inputs were used; no claim of tool-enforced sandboxing.

## Critical negative control

The original advanceWallCollisions mutates bodies and returns void.
Two explicit cases with nonzero motion/overlap were recorded. Both
recorded undefined, with no post-call body state. A JS module that did
nothing matched 2/2 cases. The generated Rust binding also accepted
owned JSON values and returned unit, so it did not preserve the
mutation contract across the generated bridge.

An isolated adapter exposed the complete post-call bodies as the return
value of simulateWall, without changing the original numeric algorithm.
With 89 explicit deterministic valid inputs (including zero/negative
dt, oversized art, overlap on both axes, sparse/dense distributions
and 1–1000 bodies), the identity/no-op adapter failed 78 cases and
passed 11 genuinely unchanged cases. The tool reported 70/70 source
lines covered. The compiled existing WASM kernel, invoked through a
custom Node module and explicit output adapter, matched 89/89 with
default exact comparison. This is a successful recording/diff
qualification, not a generated bridge build or complete gate pass.

## Decision

Use an observable-state adapter and negative controls before trusting
a migration parity result. Explicitly capture mutation, errors,
ordering, persistent state, and relevant side effects, as applicable.
Line coverage and matching return values alone are insufficient.
Keep tested caller contracts, actual workload benchmarks, and the
original fallback. The generated 5.0.2 crate requires Rust 1.97;
the installed Rust 1.93.1 compiled the existing standalone kernel
but is below that requirement. No toolchain update or full generated
crate gate was attempted. Inputs are finite and bounded to the
existing kernel capacity; this is not arbitrary input/fuzz coverage.
Existing independent Chromium parity/benchmark remains the relevant
performance evidence. No shipping Rust integration.

## Full generated bridge gate, after compiler update

Rustup stable was updated to Rust/Cargo 1.100.1, retaining the
wasm32-unknown-unknown target, Clippy, rustfmt and existing
wasm-bindgen CLI 0.2.130. The generated crate's Rust 1.97
minimum is no longer a blocker.

```sh
RUST_ANYTHING_BIN=/path/to/rust-anything BENCH_TMPDIR=/dev/shm \
  node tests/benchmarks/physics/run-rust-anything-probe.mjs --full-gate
```

The optional full-gate path first qualifies the existing standalone WASM,
then copies the verified Cargo.lock into the fresh generated crate,
runs the actual gate against its unfinished stub, installs the reviewed
test-only port, and runs the complete gate again. It uses a temporary
Cargo target unless CARGO_TARGET_DIR is explicitly set. Rust Anything
5.0.2, a compatible Rust compiler, wasm-bindgen CLI 0.2.130 and Cargo
dependency access/cache are required. No generated binding files or
binaries are committed. The test-only port and dependency lockfile are
preserved as wall-generated-port.rs and wall-generated.Cargo.lock.

The stub failed the implementation and behavior checks (0/89).
The completed safe port passed all 15 gate checks, including fmt,
Clippy, cargo test (5 tests total: 3 port tests, 7 port assertions,
2 generated tests), lockfile, no unsafe code, size, no stubs, literal
check, API, and exact 89/89 behavior with the tool-reported 70/70
covered source lines. The full sequence was independently reproduced
with a newly generated crate, using the generated wasm-bindgen Node
bridge rather than the earlier custom adapter. No known-difference
exceptions or tolerance relaxation. The identity control still failed
78/89 cases. Generated WASM was 279,467 bytes in the first successful
build, compared with the earlier standalone kernel's 22,283 bytes
(different ABI/features/toolchain; not a like-for-like speed comparison).

This qualifies the generated bridge for the recorded finite-body
explicit-output contract, not arbitrary JavaScript objects, mutation
identity, non-finite body fields or unbounded numeric ranges. No
full application cutover, generated bridge performance claim, browser
or native OBS qualification, automatic enable, global Rust Anything
setup, or change to the production dependency graph. Keep TypeScript
in production given the earlier DOM-inclusive performance evidence.
