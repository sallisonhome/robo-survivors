# ROBO SURVIVORS — Lessons Learned

A running log of corrections from the user. Every entry pairs a mistake with a rule to prevent it next time.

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

---

## 2026-10-26 — The phone session's data points at `keepalive` fetches (evidence, after PR #6 counts)

**Data (live, from PR #6 per-session counts):** The Oct 23–25 mobile session (`vid 1r1b4i…`) holds 4× `session_start` + 4× `visit` with **one** sid, all `returning:false`, arriving from Oct 23 1:17 PM to Oct 25 6:56 AM ET. It has **0 heartbeats and 0 runs**, while the user's score POST (plain fetch, no keepalive) from that period succeeded. A real reload would create a new sid or set `returning:true`, so these are one first-load request delivered 4 times. Every later tracker request from that tab (all `keepalive: true` at the time) never arrived.

**Conclusion:** This strongly fits the phone's browser holding and replaying `keepalive` POSTs instead of delivering them normally. It isn't reproducible in emulation, so it's unproven until a real-phone run lands. PR #6 removed `keepalive` from normal sends; `sendBeacon` still covers page close.

**Rule:** Don't use `keepalive: true` for routine telemetry. Use a plain `fetch` with confirm-then-dequeue retries, and reserve `sendBeacon` for page-hide. Verify telemetry on a real phone before calling a tracking fix done.
