# Distribution and release readiness

Review date: 2026-11-28. This is an engineering and provenance review,
not legal clearance or authorization to make a repository public.

**Source-release licensing disposition:** all identified dependency-code
redistribution gaps have been addressed through source-only distribution
and preserved notices. This is the reviewed distribution method, not a
claim that every possible downstream deployment or redistribution is licensed.

## Publication provenance update (2026-11-30)

The vendored Chatbus tree is identical to the published commit
`4b729a20a14d418d81d03d9d04b87eb6e476ca2e`. The previous local pin
`261743e5d9b5e1c7f05a67a7c15cdd7d919b056a` has the same Git tree
hash. The current pin resolves in the public upstream repository.
The review and unpublished-revision notes below describe the earlier
2026-11-28 candidate, not the current publication state.

## Development checkpoint (2026-12-04)

The current development branch adds the December 3–4 feature and reliability work described in the [development update](development-update-2026-12-04.md). The current pinned Chatbus revision remains the published `4b729a20a14d418d81d03d9d04b87eb6e476ca2e`. No new source archive or production deployment has been qualified by this documentation update. The tracked development repository and public source snapshot are distinct; synchronizing the development branch is not public release authorization. The original review below is preserved as historical evidence.

## License scope

- Overlay Kit and the pinned Chatbus source snapshot both use the
  unmodified Elastic License 2.0. Chatbus upstream source, package manifest,
  LICENSE and NOTICE are pinned to the upstream commit
  `01f7cd144e407f658510d3f473039d3784527387`. The upstream repository is
  https://github.com/myrqyry/chatbus. This development revision is not yet
  published upstream; public export is pending publication of that exact
  commit and a fresh release-readiness check.
- The installed production dependency inventory covers 70 package versions.
  Most are MIT, Apache-2.0, BSD or other permissive terms. The complete known
  license and copyright texts and the exact version identifiers are in
  [THIRD_PARTY_NOTICES.txt](../THIRD_PARTY_NOTICES.txt).
- The Colorway data-only snapshot contains 167 palettes with original credits, generated from published upstream commit `505b3aba643aabc27bdac6da562af586d392c8c8`. The GPLv3 license and per-theme attribution are retained separately; no native Qt implementation or artwork is copied. See [palette provenance](../licenses/colorway/README.md).
- GSAP 3.15.0 is under the [standard no-charge license](https://gsap.com/standard-license/),
  not an OSI license. Its FAQ explicitly distinguishes niche visual tools
  from animation builders competing with Webflow. Overlay Kit is a streaming
  chat/emote effects editor rather than a general website animation builder,
  so retaining GSAP appears consistent with that distinction. This is a
  project-level interpretation, not written permission from Webflow.
  If the intended scope changes toward general visual animation authoring,
  obtain clarification or replace GSAP; downloading it separately would
  not change those terms. The build retains both original GSAP/CSSPlugin
  copyright headers and the notice links.
- Five production packages omit complete standalone license text from their
  installed package root. Buf and tiktok-live-proto notices are recovered
  from their exact sources. agent-base 6.0.2, https-proxy-agent 5.0.1 and
  tiktok-live-api-sdk 0.4.0-beta1 declare MIT in their published manifests.
  Their known upstream notices are included for users who install them.
  **Resolution for source distribution:** the generated hosted entrypoints
  contain only Overlay Kit and its licensed first-party Chatbus snapshot.
  All third-party npm packages are installed directly from the original
  package registry with the frozen lockfile; none of their implementation
  code is included in the source archive. The build enforces that boundary
  through esbuild's input and external-import metadata. Exact historical
  notice-file recovery is therefore not a source-release prerequisite.
  The fallback provenance remains recorded in
  [the manifest](../licenses/upstream/sources.json) for transparency.
- Kick role SVGs are fetched at runtime by Chatbus and are absent from the
  clean source/build. The official compact Kick platform mark is retrieved directly from Kick’s CDN, not bundled. The browser-only role endpoint acquires the current role artwork on demand without storing graphics in the build. This is platform identification, not endorsement or a license grant. Native remote provider art and optional personal
  artwork retain their own rights. The service-identifying pictograms,
  platform names and screenshots are not a grant of platform trademark or
  asset rights. Runtime fetching is undocumented and not proof of permission
  for hosted redistribution. Review applicable platform terms if hosting.

Run `pnpm licenses:generate` after an intentional dependency update and
review the diff; `pnpm licenses:check` regenerates the expected inventory
in memory and fails if either tracked copy differs. Production builds run
this check before compiling. The built editor serves the project LICENSE,
NOTICE and third-party notices without watermarking the overlay output.
Development-only dependencies are not redistributed by the runtime build.

## Public source boundary

The public repository starts from a reviewed source snapshot, with no
development Git history, local optional artwork, credentials or internal
project records. The development repository and its history are maintained
separately. Source snapshots are scanned for secrets, reviewed for the
allowlisted payload and built from a fresh frozen dependency install.

## Source-only release candidate

From a clean committed checkout:

```sh
pnpm install --frozen-lockfile
pnpm licenses:check
pnpm build
pnpm test
pnpm build:pages
pnpm release:source /absolute/path/overlay-kit-source.zip
```

The exporter uses an explicit Git-tracked path allowlist at HEAD, rejects
known sensitive paths and copied legacy role SVGs, and refuses a dirty
working tree or overwriting an archive. It excludes .git, .meristem,
ignored configuration, dependencies, build output and local artwork.
The result contains the source, lockfile, notices, approved docs and
reproducible first-party hosted JS entrypoints; npm implementation code
is external and installed normally with pnpm. Verify an extracted candidate with a current
secret scanner and a fresh frozen install/build before publishing. A scan
is not permission to publish. Native OBS CEF and actual hosted production
verification are tracked separately.

## Fresh-export qualification: 2026-11-28

Candidate development commit `4314f9850fcbd10de420bdf8db58cdc12021dbf4`.
A clean Git archive contained 527 allowlisted files, no internal work-state
records, Git metadata or installed dependencies; all 98 upstream vendored
files matched the local pinned Chatbus commit exactly. The extracted
archive passed a fresh offline frozen-lockfile install, normal build,
810 tests across 155 files, and the default unconfigured Pages build.
Both builds generated the portable overlay template; the 70-version
notice inventory passed. A registry production dependency audit returned
zero advisories (69 dependencies including optional dependencies, per
the audit report). This is a point-in-time check, not a security guarantee.

The actual extracted Pages build at the project subpath passed real
anonymous Twitch shared-worker delivery, survivor and blocked-worker
fallback, and real Twitch source-profile recovery, stale editor conflict
and deletion/snapshot fallback. Kick widget and YouTube account
sharing/revocation tests used upstream fixtures. The default build hid
Twitch sign-in and rejected authenticated worker ports. No real Twitch
or Google credentials, native OBS retest, external deployment or
dependency changes were involved.

The candidate archive SHA-256 was
`a848c48da74f71d9d8ccd3cb071247ff4a5693cff327bd44459779dae3109310`.
A limited text-pattern check found no matches for private-key headers
or common GitHub, OpenAI, AWS and Google key formats. A dedicated
current secret scanner was unavailable; comprehensive scan and final
public-diff review remain release gates. The exact pinned Chatbus
revision is still unpublished; the upstream main observed at this
check was `3154287af43c99b0153b8c455737ce5bfcbea59d`.
The public Overlay Kit main remained
`854170199cc10e4e1cd60543783ae576d2f25a30`.
The pinned Chatbus revision includes earlier companion-process
development commits; inspect that upstream publication scope before
publishing. Neither repository was changed remotely.

### Publication and rollback sequence

1. Review the intended Chatbus history for publication and publish the
   exact pinned commit, or choose a separately reviewed public revision
   and re-vendor/rebuild/requalify the candidate. Verify the remote
   contains the selected revision.
2. Refresh the reviewed source archive and complete a dedicated secret
   scan and public-diff review, including notices and docs. Leave
   Twitch account authorization unconfigured unless a dedicated-origin
   storage trust review, registration and real consent tests are complete.
3. Prepare a normal commit in the existing public checkout from the
   reviewed export, preserving public history. Recheck remote main and
   verify the workflow's build/test/Pages result before promoting.
   Pushing public main triggers automatic Pages deployment; do not use
   that branch merely to stage an unreviewed candidate.
4. After an authorized deployment, confirm the deployed commit, editor
   and all source URLs, real public Twitch/Kick delivery and optional
   setup flows. If a regression requires rollback, revert the public
   update with a normal commit and verify the resulting Pages deployment.
   Do not rewrite public or development history.

No publication is authorized by this document alone.
