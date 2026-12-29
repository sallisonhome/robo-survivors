# ROBO SURVIVORS — Lessons Learned

A running log of corrections from the user. Every entry pairs a mistake with a rule to prevent it next time.

## 3D impacts: inspect the zero-time frame

**Mistake:** Stompy's inherited full-screen white Canvas flash turned the
whole arena gray even though the underlying WebGL effect was localized.

**Rule:** Capture activation at zero elapsed time as well as during decay.
Check the final composite, including the HUD and distant background. Add
localized light before bloom, scale it with the session flash setting and
use elapsed seconds rather than counting frames for its duration.

---

## 2026-05-27 — Guessing about portrait mode

**Mistake:** Claimed twin-stick games "play badly in portrait" and recommended landscape-only submission without testing. Made architectural assumptions about the touch HUD layout I had never verified.

**Reality:** Portrait mode actually works great — sticks at bottom, BOMB/DASH buttons on the right, playfield uses vertical space well.

**Rule:** Before making any claim about how the game looks or feels in any orientation, viewport, or input mode — **run Playwright with that exact viewport and screenshot it.** No exceptions, no guessing from intuition or first principles.

---

## 2026-05-27 — Mid-task deploys without QA or PR

**Mistake:** Throughout earlier sessions, committed directly to `main` and ran `deploy_website` without a PR, without showing QA evidence, and without asking before deploying.

**Rule:** Every feature gets a branch + PR. Every change gets Playwright QA. Every deploy gets confirmation from the user first. See CLAUDE.md "Non-Negotiable Working Rules".

---

## 2026-10-22 — Droplet web root is a public git checkout (discovery, not a correction)

**Finding:** `/var/www/robosurvivors` is a `git clone` of this repo and Nginx served *everything* in it: `/.git/`, `/.venv/`, `leaderboard.py`, `setup-leaderboard.sh`, `CLAUDE.md`, raw `scores.json`. Verified with curl from outside before the admin-portal work.

**Rule:** Never put databases, secrets, or env files under `/var/www/robosurvivors`. Server data lives in `/var/lib/robosurvivors/`, secrets in `/etc/robosurvivors/` (root-only). `deploy/nginx-hardening.conf` blocks dotfiles, server code, docs and data; any new server-side file type must be checked against it. The repo is public — never commit passwords or password hashes; they go in GitHub Actions secrets.

---

## 2026-10-22 — Deploy path: GitHub CLI from the cloud workspace (correction)

**Mistake:** After merge I handed the user an SSH command as part of the deploy path, then tried routing work through the DGX Spark. The user corrected: "use github cli as we always do" and "work on cloud from this computer not the spark".

**Rule:** Deploys run from the cloud workspace with `gh workflow run deploy.yml -R sallisonhome/robo-survivors --ref main`, then watch the run and read its log with `gh run view --log` — the same pattern as HMAP. Do not route work through the Spark or other local devices unless the user asks. If a one-time server bootstrap is unavoidable, say so *before* merge, give one QA'd paste-run command, and use the user's web console session.

## 2026-10-22 — The Droplet is shared (discovery)

**Finding:** 104.236.239.46 has the hostname `saber-apps-suite` and also serves the Saber Intelligence Suite (`http://104.236.239.46/`, `/signal/`). The default Nginx access log mixes all sites (the first backfill saw 3,736 non-Robo page loads).

**Rule:** Deploy changes must touch only the Nginx site whose `root` is `/var/www/robosurvivors` and only the `robo-leaderboard` service. After every deploy, check that `http://104.236.239.46/` and `/signal/` still return 200. Never reboot the server or restart Nginx/shared services as part of a Robo Survivors deploy (reload after `nginx -t` only).

---

## 2026-10-26 — A real phone run was invisible to the admin (verification gap)

**What happened:** The user played on robosurvivors.com on their phone (Oct 24, wave 14, AJB 544,225 on the board), but the admin had no run, no high-score event and no wave past 1–2. Live tests on the current code (desktop in the user's own browser, plus an emulated iPhone with touch) recorded every event correctly. The score could not be attributed because the leaderboard stored no source and the tracker shared nothing with it. The most likely cause is a tab opened before the Oct 22 deploy, still running pre-tracking code.

**Rules:**
- Instrumentation must be verifiable against an independent record. Every score submission now logs its source (Origin header) and tracker sid privately, and the admin flags any robosurvivors.com score without a tracked run.
- Client changes must reach long-lived tabs. `StaleCheck` reloads a tab at the title screen when `game.js`'s ETag changes. Old tabs from before this release still can't be reached.
- When QA-ing tracking, test the user's actual device path on the live site (mobile + touch), not only the local emulation.

---

## 2026-10-26 — Root cause: tracker dropped events on any failed send (correction to my own diagnosis)

**Mistake:** I told the user their missing Oct 24 phone run most likely came from an old pre-tracking tab. The new Recent sessions table then showed a mobile session tracked for ~41.6 h with 0 runs over that window, so the tracker was alive and lost the run. The real bug: `flush()` removed events from the queue *before* the request succeeded and ignored failures (`.catch(() => {})`, no `r.ok` check). One network blip or a backgrounded app lost run_start/run_end for good while later heartbeats still arrived. Reproduced on WebKit with the then-live code: offline blip mid-run → `{heartbeat, visit, session_start}`, no run events.

**Rules:**
- Telemetry must be at-least-once: keep events until the server confirms them, persist the queue, retry with backoff, and dedupe server-side by event id.
- QA tracking on the engine the user actually uses (iPhone = WebKit, via `p.webkit` + `devices['iPhone 14']`) and under failure (offline, 5xx, reload with unsent queue, background/foreground), not only the happy path in Chromium.
- Don't present a likely cause as the answer when the data can't distinguish it. Say what's unknown and add the instrumentation that will tell.

## 2026-12-12: Verify whether the player is alive before testing pause

The scripted five-second movement in qa_game can hit a fatal obstacle before
Escape. During the 1.5-second animation the state is still playing. Test live
pause/resume/quit separately from repeated Escape during death; assert one
run_end per run and its reason, not just the final screen.

Keep a fresh local score fixture per suite. Repeated high-score tests fill
the board; an equal score may no longer qualify. For offline recovery check
hs_submit as well as run_start and run_end, not just an empty queue.

## 2026-12-12: Validate the control premise before changing projection

Mouse clicks target menus; there is no mouse aim. Treat an input method
as a gameplay change, not a rendering fix. Check the actual input vectors
against rendered floor positions, not just the camera formula. Also check
the RNG stream: drawing a Prog consumes random numbers even offscreen.

## 2026-12-12: Audio is coupled to gameplay randomness

The original playNoise samples Math.random and shares a voice limit with
playTone. Adding even a deterministic tone to that pool can suppress later
noise calls and change the simulation. Give new presentation layers their
own budget and private noise generator, connecting to the same SFX bus.

## 2026-12-12: Audio-on parity needs loaded samples and a frozen clock

With audio initialized, two things make the simulation depend on wall-clock
timing, in the old code as well as new: playSample falls back to procedural
noise (Math.random) until rescue/smartbomb/wave5 WAVs finish decoding, and
playNoise frees MAX_CONCURRENT_SFX slots only when sounds actually end. A parity
run that skips these flips the RNG stream at random (base vs base differed).
Wait for sampleBuffers to load and suspend audioCtx before stepping the loop,
then repeat the run several times. Keep new audio layers off both paths.

## 2026-12-12: Loop points in mp3 must sit inside identical audio

WebKit's decodeAudioData keeps ~42 ms of mp3 encoder padding that Chromium
trims, so every timestamp shifts. Put loopStart/loopEnd inside a region where
both sides are sample-identical copies (here 0.1 s past the crossfade seam),
and render the loop with OfflineAudioContext on both engines to check the seam.

## 2026-12-12: Daily/weekly boards need the server to keep recent scores

The server kept only the all-time top 200 (cutoff 113,000) and discarded every
other submission on save, while the client built the daily and weekly boards by
filtering that list by date. New scores never reached those boards, yet the game
still asked for initials because the empty boards "qualified" them. The private
score log proved it: 7 logged submissions, none on the board. Storage rules must
match every view built from the data. The server now keeps the top 200 plus all
scores from the last 8 days. Regression: `python3 tasks/board-retention.test.py`.
## 2026-12-12: Quality governors must judge sustained load, on frame time

The first auto-quality rule dropped a tier after one second with 13+ frames over
21 ms, only sampled during play, and never climbed back. A hitchy run start or an
iPhone Low Power Mode 30 fps cap turned bloom off for the session while the demo
kept it, so the demo looked better than the game. Judge slowness against the
device's own refresh (measured where the 3D arena isn't drawn), skip a grace period
at the start of each play stretch, require several slow windows in a row, allow
recovery, and drive every timer from frame deltas so tests can simulate time.
Regression: `node tasks/quality-governor.test.js`.

## 2026-12-23: Touch targets must be checked against each other at every size

DASH scaled with the screen while the idle aim stick sat at a fixed offset. On
an unfolded iPhone Duo (951x585) and iPads they overlapped, so resting a thumb
on the stick fired a dash, burned the 3 s cooldown, and made the next DASH press
look dead. QA had only used iPhone 14 sizes. Test control geometry and the
aim-lift-dash sequence with real touches on foldable and tablet sizes, open and
closed: `python3 tasks/touch-layout-qa.py <url> <label>`.

## 2026-12-29: Every screen needs a touch exit and a browser Back path

The controls screen handled keys, gamepad and mouse but never taps, and its BACK
row was drawn off-screen on landscape phones. With no history entry, browser Back
left the site. For each menu screen, test on touch: enter, leave with a visible
button, and leave with browser Back, at landscape-phone heights. Share one layout
function between drawing and hit-testing, and one activation function between
input types (the mouse copy had drifted and referenced an undefined constant).
Add history entries only after a real user gesture, or browsers skip them.
Regression: `python3 tasks/menu-back-qa.py <url>`.
