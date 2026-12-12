# ROBO SURVIVORS: v2 modernization

Baseline: 7617e48. Line references below are to game.js at that commit.
No build step, backend changes, new dependencies, release or merge.

## DNA to preserve

- Keep fixed-step arena simulation and independent movement/aim, keyboard, mouse,
  gamepad and touch sticks, dash and smart bombs. Both orientations, no rotation gate.
- Enemy roster (1465–1850): weaving grunts, persistent human-hunting hulks,
  static electrodes, drifting spheroids spawning strafing enforcers, spiraling
  quarks spawning tanks with bouncing shots, brains converting humans into
  zigzagging progs. Preserve targeting, damage, movement, drops and spawn rates.
- Human rescue and loss, five-wave survivor cycles, brain waves and fanfare
  every fifth wave, escalating speeds and cycle bomb awards (2273–2464, 3886–4058).
- Keep XP gems, upgrade choices, eight weapons and twelve passives, Stompy
  and smart bombs (2710–2916, 3669–3885), scoring, three initials, countdown,
  daily, weekly and all-time boards (1351–1382, 5122–5142, 5579–5755).
- Preserve neon pixel art, Press Start 2P, procedural effects and all six WAVs.
  START GAME / VIEW HIGH SCORES / VIEW & MAP CONTROLS, title/demo/boards
  attract cycle and ANONYMOUS PLAY STATS ONLY - NO PERSONAL DATA stay intact.
- Preserve Analytics, persisted retry queue without keepalive, heartbeat, run
  and score events, StaleCheck, same-origin /api/scores with sid, local fallback
  and all storage formats (5761–6059).

## Audit and proposed changes

1. **MINOR: initials screen.** At 6060–6175 the timer at 86% height
   sits on NEXT/DONE at 82% in all four baseline captures. In short landscape
   the up arrows crowd the initials prompt. Move the countdown to its own row,
   fit heading and prompts, keep button and slot coordinates. Small effort,
   low risk. Check 20s and final seconds, all three taps and one score POST.
2. **MINOR: menu legibility.** At 4640–4690 the 30px title animation advance
   spans 390px before glyph width, clipping narrow displays. Inactive text
   uses #666 at 40% opacity and the disclosure is #333 on near-black.
   At 6662–6689 pause uses dark inactive options over live scenery. Fit the
   animated and settled title, raise contrast and improve pause backdrop
   without moving any hitboxes. Small effort, low risk. Capture title,
   both selections, resume, quit and return from scores.
3. **MINOR: combat HUD.** At 4177–4216, 4251–4264 and 4370–4395 the
   minimap starts at y=50 over cycle and rescue warnings; bomb dots at
   h-36 run into the portrait health bar. Long scores and human-loss
   text have no width budget. Separate these regions without changing
   gameplay or touch geometry. Medium effort, moderate layout risk. Test
   long scores, low survivor count, bomb count, Stompy and short landscape.
4. **MAJOR: pause input.** No touch opener and fixed Esc/Start at 6468–6476
   despite pause bindings at 5348–5378. Consider a touch pause target and
   honoring configured bindings. Medium effort, moderate accidental-input
   risk. Test simultaneous sticks, remapping and resume on hardware.
5. **MAJOR: weekly boundary.** At 1374–1380 and 5122–5140, Sunday (day 0)
   computes next Monday as the start. Confirm intended week and timezone
   before changing qualification or display. Small effort, high fairness
   risk. Test Sun/Mon rollover, DST, ties and qualification vs displayed ranks.

## Engineering and accessibility candidates

6. **MINOR: measured rendering work.** drawEnemies (1932) visits the entire
   arena and 4063–4068 allocate two arrays per active tick. Profile a seeded
   heavy wave before/after; cull off-camera drawing only, preserve RNG and
   flash decay and compare exact frame pixels. Medium effort/risk.
7. **MINOR: HiDPI.** 6270–6273 use CSS resolution even at DPR 3. Bound
   backing pixels, preserve world, HUD and touch coordinates including the
   transform at 6720. Medium effort/risk. Check DPR 1/2/3, rotate, frame cost.
8. **MINOR: opt-in reduced effects.** Shake at 4091 and flashes at 3838 and
   6726 are full strength. Respect OS motion preference; consider a compact
   pause panel for shake, flashes, tint and volume, no saved settings.
   Medium effort/risk. Verify defaults, toggles and restored effects, Stompy
   voice bypasses master gain (3618). No new menu routes.
9. **MINOR: gesture audio.** startGame (6238) runs inside the frame loop,
   not the initiating gesture. Prime on gesture and retry interrupted audio
   on foreground. Small effort, moderate risk. Test suspended context,
   background and WebKit, no changes to samples.
10. **MINOR: timing and feedback.** Inspect frame-counted flashes and shake
    (1954, 4091, 6726), keep fixed simulation and input polling. Medium
    effort/risk. Compare 60/120 Hz decay, input-to-frame and pause. Do not
    add particles that consume simulation RNG or pool capacity.
11. **MINOR: viewport safety.** Inspect resize and redundant listeners
    (6269–6282), keep browser-inset defaults unless physical notch evidence
    warrants extending into unsafe areas. Small effort, moderate risk.
    Test orientation, browser fullscreen resize and touch coordinates.

## Other options requiring approval

12. **MAJOR: optional CRT/bloom.** Add a cabinet look. Medium effort/risk:
    art and GPU load; compare readability and frame cost with effects off/on.
13. **MAJOR: adaptive synth music.** Build tension on brain waves. Medium
    effort/risk: audio identity; test mix against cues and background resume.
14. **MAJOR: spawner and upgrade pair.** Introduce new counterplay. Large
    effort/high risk: roster and balance; compare survival and scoring curves.
15. **MAJOR: cosmetic rescue milestones.** Reward repeated rescues. Large
    effort/medium risk: progression and persistence; test old saves and resets.
16. **MAJOR: seeded daily challenge.** Same starting conditions per day.
    Large effort/high risk: RNG and ranking; verify deterministic replays
    across engines, refresh boundaries and separate boards.
17. **MAJOR: achievement cabinet.** Showcase feats. Medium effort/risk:
    menu and storage; test once-only awards, offline and reset.
18. **MAJOR: haptics.** Optional tactile cues. Small effort/medium risk:
    device feedback; check supported controllers and no-API fallback.
19. **MAJOR: timed rescue sprint.** Short-session mode. Large effort/high
    risk: scoring and waves; verify timers and leaderboard isolation.
20. **MAJOR: CrazyGames parity.** Port approved changes separately. Medium
    effort/high risk: platform integration; test platform lifecycle and data isolation.

## Verification

Use localhost with tracking enabled, never production submissions. Baseline
Playwright runs on Chromium 1280×720, touch 390×844 and 844×390 and WebKit
iPhone 14 emulation exercised starting, movement or dash, Esc pause, pointer
quit, restart, lethal damage, initials and submission. Per session: two
run_start, two run_end, one hs_submit, matching score sid, no page errors.
Repeat after each change, inspect screenshots and run qa_game and qa_reliable
(offline, 503s, reload and visibility). Report measured performance with
fixture conditions. Keep screenshots and test fixtures outside the public repository.
