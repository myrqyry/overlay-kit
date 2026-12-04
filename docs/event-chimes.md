# Alert chimes and trusted local clips

Events → Presentation → Alert chime retains Off, Auto, Bell, Pluck, Arcade and Soft, and adds Marimba, Glass chord, Lo-fi, Fanfare and Sparkle. The original auto mappings and default-off behavior remain unchanged. New families have original short synthesized phrases, tapered PCM endpoints and a peak cap of 0.8. Subscription/gift-subscription tiers 2/2000 and 3/3000 transpose the new families up three and seven semitones respectively; tier 1 and unknown tiers use the original pitch. Studio auditions use the same tier selection. Legacy chimes are not transposed.

Interrupting a running voice schedules a 15 ms exponential release to 0.0001 (linear to zero at very low gain), followed by source stop and onended cleanup. One retiring voice may overlap one active voice. Extremely rapid replacement can immediately retire the older fading voice to maintain that bound; suspended contexts and disposal use immediate cleanup. This reduces discontinuities but is not a universal click-free guarantee. Synthesized buffer variants are cached in a bounded 12-entry FIFO. Existing autoplay, explicit audition, volume and alert queue semantics remain.

## Local clip API

Trusted custom hosts can use the public package entry:

```ts
import {createEventChimes} from '@myrqyry/overlay-kit';

const audio = createEventChimes();
// Call unlock from a real user gesture. File is an explicitly selected local Blob.
await audio.unlock();
if (await audio.setLocalClip(file)) audio.playLocal(35);
await audio.setLocalClip(null); // clear the clip and stop playback
audio.dispose();
```

One successfully decoded clip is retained per player. Input must be a nonempty Blob of at most 2 MiB with a recognized audio MIME (WAV, MPEG, Ogg, WebM, FLAC, MP4 or AAC variants); actual decoder support depends on the browser. Decoded clips must be no longer than five seconds, mono/stereo, and at a sample rate from 8 to 192 kHz, with finite PCM. Samples are peak-capped at 0.8 and tapered at both ends over up to 15 ms. A failed replacement leaves the previous clip available. Only one decode can be in flight; clear/disposal prevents a late result from becoming active. Input and retained decoded sizes are bounded, but compressed files may temporarily expand inside the browser decoder before duration validation. MIME is not a security sandbox; select trusted files.

This is an explicit local-host API, not a stock Studio file importer or portable audio preset. Custom hosts may integrate it through the existing injected EventChimes interface if desired. There are no remote URLs, automatic downloads, persistent clips or provider requests. Local playback follows the existing autoplay policy and does not queue delayed live sounds.

## Qualification

Three initial regressions failed, then passed; two additional tests verify tier propagation and bounded voice/cache ownership. The jsdom Blob fixture required an explicit arrayBuffer implementation and complete mock AudioBuffer typing. All 24 focused tests and all 1,020 tests in 195 files passed, along with TypeScript and local/hosted/Pages/portable builds. Actual Chromium Studio audition played all five new families, compared tier pitch via PCM zero crossings, recorded a native AudioParam 15 ms release schedule, and verified silent preview. A generated local WAV was decoded and played in the real Web Audio graph with zero endpoints; invalid MIME and six-second decoded clip were rejected. The custom context was closed. This validates graph scheduling and PCM data, not captured device output or subjective click-free listening. Native OBS CEF and actual audio device output remain untested.
