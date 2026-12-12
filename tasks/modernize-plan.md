# ROBO SURVIVORS: v2 presentation pass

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

## Verification

Use localhost with tracking enabled, never production submissions. Baseline
Playwright runs on Chromium 1280×720, touch 390×844 and 844×390 and WebKit
iPhone 14 emulation exercised starting, movement or dash, Esc pause, pointer
quit, restart, lethal damage, initials and submission. Per session: two
run_start, two run_end, one hs_submit, matching score sid, no page errors.
Repeat after each change, inspect screenshots and run qa_game and qa_reliable
(offline, 503s, reload and visibility). No performance claims or tuning in
this batch. Keep screenshots and test fixtures outside the public repository.
