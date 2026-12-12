# 60° arena prototype

Use the same URL with `?render=2d` or `?render=3d` (default here). Both
play the full game, not a scripted wave. No gameplay, control, score,
analytics or rules changes. Mouse aim would be an optional **MAJOR** proposal
requiring approval, not a feature of either mode.

**First preview (344e55c) observations:** I prefer the new
player's outline and direction marker, the distinct tracked tanks and
armored Hulks, and Stompy's size and gold silhouette. On a phone the
rescue cross and rim help distinguish civilians, but replace the explicit
nearby SAVE label. Bloom obscures small details when enemies overlap, and
the blue bomb effect can wash out the center. The four-card upgrade text
remains small in portrait in both modes. I'd offer 3D as a choice only
after verifying frame pacing and enemy recognition on real devices.

## Compare on device

Try `/?render=3d&perf=1` and `/?render=2d&perf=1`. While playing, look
under the score for the actual renderer and tier, fps and p95 frame time
(lower is better; 16.7 ms is one 60 Hz frame). The readout refreshes about
twice per second over up to 120 recent gameplay frames. It resets after a
menu or tier change. It measures frame spacing, not GPU execution time,
and sends nothing. Compare similar waves after the tier settles, then try
`/?render=3d&quality=high&perf=1` to pin bloom on. Remove `perf=1` for
unobstructed play.

## Design

A small, local WebGL2 renderer uses four instanced solids, a tiled floor,
directional and rim shading, emissive highlights, moving pools of light
under shots and explosions, and a quarter-resolution bloom pass. The light
pools illuminate the floor, not a per-pixel simulation of light on other
robots. Chain lightning also tints nearby armor by distance to the bolt.
Weapon models share these meshes. The 2D canvas draws energy arcs,
rings, enemy shots, particles, text, touch controls, HUD and menus, and
owns all pointer input.

I chose custom WebGL2 over Three.js because this fixed camera, four shapes
and two post-processing passes fit in one script without a scene graph,
loader or runtime dependency. The cost is maintaining shader, buffer
and fallback code ourselves. Revisit Three.js if the design needs rigged
animation, authored models, shadows or more camera angles.

At the first preview (344e55c), the added client payload relative to ede3ab6
is **20,837 bytes raw / 7,718 bytes gzip** (per-file gzip -9n differences).
Of this, arena.js is 18,718 / 6,954 bytes. Both modes fetch it; only 3D
initializes it. No new remote dependencies, model files or textures.

Orthographic elevation is 60°. Compensating for vertical foreshortening
keeps ground coordinates identical to 2D; height projects upward by
0.57735 times Z. The camera and controls never rotate. The renderer consumes
the original Prog glitch RNG after chain lightning and decrements hit
flashes as before, including offscreen Progs.

## Performance at first preview (344e55c)

Override automatic selection with `&quality=high` (bloom, up to 1.5×),
`&quality=medium` (no bloom, 1×), or `&quality=low` (no bloom, 0.72×).
The arena has a 2.2 MP cap; UI resolution is unchanged. Auto starts high,
dropping a tier if more than 12 of 60 gameplay frames exceed 21 ms
(ignores gaps ≥500 ms). Reload to retry high. No WebGL2, shader failure,
context loss or a rendering exception returns to 2D.

Headless Linux, 1280×720 CSS pixels. Chromium reported SwiftShader;
WebKit's exposed GPU string is not hardware verification. Mean / p95
requestAnimationFrame intervals in ms over 40 intervals after warmup.
These are static paused scenes including the pause UI, not simulation
benchmarks or hardware phone results. Seed 2701, wave 1 (27 enemies)
versus wave 10 plus 400 extra enemies (521 total), spawn effects cleared.
Offscreen entities count toward population, not necessarily draw calls.

| Browser / DPR | Mode | Wave 1, ms | Wave 10, ms |
|---|---|---:|---:|
| Chromium / 1 | 2d | 16.7 / 16.8 | 16.7 / 16.8 |
| Chromium / 1 | high | 62.5 / 83.4 | 93.7 / 100.1 |
| Chromium / 1 | medium | 31.7 / 50.0 | 66.7 / 83.4 |
| Chromium / 1 | low | 21.7 / 33.3 | 55.0 / 66.8 |
| Chromium / 3 | 2d | 16.7 / 16.7 | 16.7 / 16.8 |
| Chromium / 3 | high | 125.4 / 150.0 | 158.3 / 183.3 |
| Chromium / 3 | medium | 35.8 / 50.0 | 67.9 / 83.3 |
| Chromium / 3 | low | 24.2 / 33.4 | 56.7 / 66.7 |
| WebKit / 1 | 2d | 118.9 / 126.0 | 130.4 / 142.0 |
| WebKit / 1 | high | 69.7 / 73.0 | 77.7 / 94.0 |
| WebKit / 1 | medium | 54.3 / 58.0 | 60.6 / 67.0 |
| WebKit / 1 | low | 51.9 / 58.0 | 56.5 / 61.0 |
| WebKit / 3 | 2d | 497.4 / 520.0 | 506.8 / 536.0 |
| WebKit / 3 | high | 322.3 / 356.0 | 331.4 / 351.0 |
| WebKit / 3 | medium | 275.3 / 298.0 | 281.4 / 305.0 |
| WebKit / 3 | low | 273.7 / 311.0 | 276.5 / 303.0 |

The heavy scene did not reach 60 fps on any 3D tier. Chromium strongly
favored 2D here; WebKit was slower across the board, especially at DPR 3,
and the 3D path actually outpaced 2D there. The low tier saves only world
rendering work, not overlay cost. Do not extrapolate to native Safari.

## Verification at first preview

- Replayed 35 fixed-clock frames in Chromium and WebKit against ede3ab6.
  RNG, player, enemy, civilian and bullet state matched in both modes.
- Tested keyboard (8 angles), simulated gamepad axes and touch sticks
  (32 angles each), for move and aim. Measured the centers of floor
  probes drawn by the real mesh shader: max error 0.199° at 130 px
  across 144 checks per browser. Card centers selected the intended
  upgrade by click/tap, including after rotation. No physical pad tested.
- In each mode, desktop, touch portrait, touch landscape and WebKit
  iPhone emulation passed play, pause, resume, quit, restart, death and
  initials submission. Confirmed matching session IDs and quit/death order.
  Eight retry cases per mode covered offline submission, three 503s,
  reload and backgrounding on both engines. No duplicate events or backlog.
- Both browsers returned to 2D with WebGL disabled, shader compilation
  failure, a thrown draw error and WebGL context loss. Injected slow
  intervals stepped the default tier from high to medium to low.
- Inspected 42 paired-view captures: desktop, portrait and landscape,
  seven scenes in each mode. These are seeded comparison fixtures, not
  organic runs. High tier was pinned, transient announcements cleared,
  and actors placed in view for the early and special-wave comparisons.

## Playtest changes

Dimmer blue floor nodes and lower-contrast seams retain motion cues.
All eight WEAPONS entries run from level 1 to 8. Added an independent
procedural voice per effect, scaling length, pitch and harmonic content
with level. These use the existing SFX gain, not the original RNG or
voice budget. No samples replaced. Medium and low reduce ornamental
geometry, branches, particles and smoke.

| Weapon | Visual progression | Additional sound |
|---|---|---|
| Orbital Shield | Larger satellites and curved trails | Ascending chime |
| Homing Missiles | Finned bodies, exhaust, impact rings | Ignition rush and impact |
| Shockwave Pulse | Widening double edge and segmented wake | Descending pressure hit |
| Chain Lightning | Branches, halo, violet at the top, nearby armor and floor lit | Gated crackle |
| Flame Trail | Taller layered tongues, drifting embers and smoke | Filtered roar |
| Spread Shot | Longer gold tracers and larger light pools | Percussive snap |
| Mine Layer | More studs, blinking lamp, pulsed blast perimeter | Arm tone and detonation |
| Plasma Wave | Wider violet crests and afterimages | Swept harmonics |

Mine blast rings read the placed object's radius, including the AOE
multiplier at drop time: (50 + 12 × level) × multiplier. The separate
40-unit proximity trigger is unchanged. A mine that expires naturally
does not trigger the new blast animation.

Stompy gains heavier armor, a weighted stride, entry rings, debris, a
short title and a bass layer alongside the original samples. Two additive
lights replace the white veil for 160 ms, before bloom and behind UI. The smart
bomb now pushes light outward from the player instead of filling the
center with bloom. The camera kicks follow shake, and disabling flash
removes the chromatic pulse. Neither effect supplies damage or timing
to the simulation. Both modes now use Lvl labels with extra portrait
card space. The 3D demo uses actual AI bullets and cycles silent cosmetic
weapon effects; these extra visuals do not hit targets or affect score.
Include arsenal.js alongside arena.js, game.js and index.html.

## Playtest verification

- Repeated deterministic comparisons against ede3ab6 for each item in
  Chromium and WebKit. Final 47-frame fixture covered all eight weapons,
  a mine trigger, Stompy and bomb. Both modes matched RNG, per-frame
  trace and final player, enemies, humans, bullets and weapon state.
  A separate 100-frame demo test sampled all four effect phases and
  matched AI, projectiles, actors and RNG. This checks the fixtures,
  not every possible simulation state.
- Four lifecycle profiles passed for each item, both modes for labels
  and final build. Eight retry scenarios passed per mode without duplicate
  events or queued leftovers. Auto-tier and four fallback tests passed
  again on both browsers.
- Inspected staged high-tier desktop and phone portrait/landscape captures
  at levels 1, 4 and 8, plus four Stompy, bomb and demo frames per layout.
  Checked tap/click selection after rotation. Verified generated audio
  buffers and gain routing on both engines, not device speaker balance.

## Wave 10 with all eight weapons at Lvl 8

Same headless paused 521-enemy scene and 40 measured RAF intervals as
above; 1280×720 CSS pixels. Each cell is mean / p95 in milliseconds.
Pinned tier verified. Staged 60 flame segments, 12 mines, six arcs, four
plasma waves, 13 shots, missile impact, orbitals and shockwave together.
This deliberately exceeds a normal loadout. Repeated Chromium DPR 3 and
WebKit DPR 1 separately because the first pass overlapped other QA.

| Browser / DPR | 2D | High | Medium | Low |
|---|---:|---:|---:|---:|
| Chromium / 1 | 16.7 / 16.7 | 135.8 / 183.4 | 131.7 / 150.0 | 119.6 / 133.4 |
| Chromium / 3 | 16.7 / 16.7 | 220.4 / 333.3 | 91.7 / 116.7 | 84.2 / 116.7 |
| WebKit / 1 | 210.1 / 312.0 | 99.8 / 109.0 | 80.1 / 86.0 | 70.1 / 75.0 |
| WebKit / 3 | 852.3 / 1394.0 | 428.6 / 671.0 | 332.7 / 409.0 | 297.8 / 333.0 |

No 3D tier met a 16.7 ms frame budget here. Host load and software rendering
can dominate these timings. They do not predict phone or desktop GPU speed.


## Stompy voice and tension music (2026-12-12)

- Voice: ElevenLabs-designed "Warlord 2" (user's pick from the audition). The
  account's 30 custom-voice slots are full, so the three lines are cut from the
  approved preview take at STT-verified word boundaries rather than re-generated.
  Files: stompy-{activated,smash,stomping}-{mech,raw}.mp3. Mech FX is the default;
  `?voice=raw` loads the dry take for comparison.
- Loudness: every line is -16 LUFS with peaks below -1.5 dBFS and plays at unity
  gain (STOMPY_VOICE_GAIN). The old WAVs needed 8x; the callouts clipped by about 5 dB
  and the activation sat about 9 dB below them.
- Music: ElevenLabs "Pulse" bed (stompy-music.mp3), on its own source through
  musicGain (so the Sound setting applies). It fades in on activation, drops out
  while paused, game over or in the demo, fades over Stompy's final 2.5 s, and
  stops when Stompy ends or the run resets. The loop seam is a beat-matched 1.5 s
  crossfade appended after the untouched track.
- QA: lifecycle (activate, pause, resume, level-up, fade, end, game over, reset,
  demo) on Chromium and WebKit in 2D and 3D, mech and raw; offline-rendered loop
  seam on both engines; audio-on replay parity, 3 of 3 runs on both engines.
