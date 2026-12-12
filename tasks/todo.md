# Prototype: device playtest polish

- [x] Quiet arena and compare 521-enemy fixtures.
- [ ] Scale all eight weapon visuals and audio by level.
- [ ] Give Stompy a heavier entrance and stride.
- [ ] Stage bomb shockwave and disintegration without a blown-out center.
- [ ] Label upgrade levels consistently in both renderers.
- [ ] Bring 3D projectile and weapon effects into attract mode.
- [ ] Check parity and lifecycle per item, then retries and tier costs.

# Prototype: optional 60-degree arena renderer

- [x] Preserve simulation, input, HUD and overlay geometry; add WebGL2 and fallback.
- [x] Test both modes and fallback, timing tiers, directions, lifecycle and analytics.
- [x] Compare matched screenshots; document tradeoffs and recommendation.

# Modernize v2: presentation

- [x] Audit baseline and document scope in modernize-plan.md
- [x] Separate initials countdown and verify submission
- [x] Ignore pause only during pending death; verify live pause and death events
- [x] Improve title and pause legibility
- [x] Separate crowded HUD elements
- [x] Measure heavy scene and cull rendering without changing RNG
- [x] Bound HiDPI resolution, preserve logical coordinates and check rotation
- [x] Evaluate accessible effects, audio and browser lifecycle
- [x] Review evidence and prepare draft for PR approval
- [x] Approved #5: weekly top 25 and qualification share Monday 00:00 America/New_York
- [x] Approved daily reset: TODAY and qualification share midnight America/New_York

### Daily reset review

Both boards use the same New York midnight helper. Across Chromium and WebKit
in New York, Los Angeles, London and Tokyo, 8,019 time checks per combination
matched zoneinfo for daily and weekly cutoffs and the prior weekly implementation.
Checked every minute across the 23-hour days March 8, 2026 and March 14, 2027,
the 25-hour day November 1, 2026 and two ordinary Sundays. Both 01:30 scores
survived the fall-back transition. Tested daily-only qualification, ties and
rank 25, four live lifecycle profiles and eight analytics recovery scenarios.

### Weekly reset review

Chromium and WebKit each matched an independent zoneinfo oracle in New York,
Los Angeles, London and Tokyo. Per engine/zone: 864 hourly and boundary
checks including the weeks of March 8 and November 1, 2026, March 14, 2027,
an ordinary Sunday and the year change. Sunday entries remained until Monday
midnight. Fixture checks covered rank 25 and ties. This first weekly change
left daily device-local until the subsequent daily approval. All-time unchanged.

### Local review

Chromium desktop 1280×720, touch 390×844 and 844×390, and WebKit iPhone
14 emulation: start, move or dash, pause, resume, pause, quit, restart,
lethal damage, repeated Escape and initials submission passed. One quit
and one death per two-run session, single hs_submit, matching score sid,
no page errors. Retry suite: eight scenarios across the two engines, no
duplicates or pending queue. StaleCheck deferred reload to title and kept sid.
Only emulation, not a real handset, notch, audio output or controller test.

Effect tiles respond to click or tap from pause; the existing pause opener
is still Escape or controller Start. Tested zero shake, zero bomb flash,
mute, alternate HUD toggle and restoration. Gesture and visibility tests
observed running audio contexts and six decoded samples. At DPR 1, 1.25, 2
and 3, portrait to landscape and back preserved logical touch targets.
The browser's default safe viewport stays in place. No fullscreen control.

Twenty-four Chromium synthetic title-key events applied by the next frame
both before and after; no change to input polling. Keep flash timing and
particle behavior unchanged pending a separate high-refresh display test.

### Local render check

Chromium 1280×720, seeded paused wave 10 plus 400 enemies (521 total).
Three paired runs vs 06340fd, 120 frames each after warmup. Median of
mean drawWorld JS times 2.41 to 0.77 ms; median p95 3.1 to 1.4 ms.
RAF remained about 60 FPS, p95 interval 16.7 to 16.8 ms. No FPS gain claimed.
Enemy filter arrays in 120 active wave-system ticks: 240 to 0. Not a GC
pause measurement. Separate fixed-time, font-ready parity fixture compared
three zoom levels, all nine types, RNG state and enemy data: identical.

# Admin portal (feat/admin-portal) — 2026-10-22

Requested: admin portal on robosurvivors.com for visits, sessions and engagement KPIs; password supplied by user.
Decisions (user): anonymous localStorage visitor id = yes · backfill from Nginx logs = yes · deploy via GitHub CLI.

- [x] Verify live site == repo main (game.js md5 match), map hook points in game.js
- [x] analytics.py: /api/events ingest, admin login/logout/me, /api/admin/stats (SQLite outside web root)
- [x] game.js Analytics module: visit, session_start, heartbeat(30s), run_start(input), run_end(reason/score/wave/level/secs), hs_submit; live-domain only, opt-out flag
- [x] Title-screen disclosure line
- [x] admin/index.html dashboard (24h/7d/30d/all, KPIs, trend, wave distribution, breakdowns, log history)
- [x] deploy/backfill_nginx_logs.py (bot + other-site filtering, idempotent, hashed visitors)
- [x] deploy/deploy.sh + robo-deploy + nginx-hardening.conf + .github/workflows/deploy.yml (manual dispatch)
- [x] Local QA: Playwright desktop / mobile portrait / mobile landscape, auth, lockout, KPI-vs-SQL, real nginx config test
- [x] User approves → push + PR #1, set repo secrets
- [x] Merged (e4eb94a) → one-time key install via web console → `gh workflow run deploy.yml` (run 39836809024) → live verification

## Review
- Deploy run 39836809024: success. 9 server checks + external checks passed. Backfill imported 154 page views (Oct 8–22), with 31,103 bot lines and 3,736 other-site page loads excluded.
- Live: game.js matches main; the game plays and quits normally; /api/events returns 200; /admin login works on desktop + mobile; cookie is Secure, HttpOnly and SameSite=Strict; logout returns 401.
- Hardening live: /.git, /.venv, setup script, scores.json return 404; the leaderboard still has 200 scores; Saber suite / and /signal/ return 200.
- First recorded in-game visit (Oct 22, 3:04 PM ET) is QA traffic from the cloud workspace.
