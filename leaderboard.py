#!/usr/bin/env python3
"""
ROBO SURVIVORS — Global Leaderboard API
Lightweight FastAPI server with JSON file storage.
Endpoints:
  GET  /api/scores        → all-time top 200 plus the last 8 days (client builds the 3 boards)
  POST /api/scores        → submit a new score
  GET  /api/scores/health → health check
"""

import json
import os
import time
import re
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, field_validator

app = FastAPI(title="ROBO SURVIVORS Leaderboard")

# Allow requests from any origin (game is served from same domain via Nginx proxy)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# First-party analytics + admin portal API (/api/events, /api/admin/*)
from analytics import router as analytics_router, record_score  # noqa: E402
app.include_router(analytics_router)

# Storage
SCORES_FILE = Path(os.environ.get("RS_SCORES_FILE", "/var/www/robosurvivors/scores.json"))
MAX_SCORES = 200  # all-time scores kept regardless of age
# Daily and weekly boards need every recent score, not just the all-time top 200:
# a new player's first run can be far below the all-time cutoff but still top today.
# Keep everything from the last 8 days (covers a full Monday-to-Monday week in any
# time zone) and cap it so the file can't grow without bound.
RECENT_MS = 8 * 24 * 60 * 60 * 1000
MAX_RECENT = 5000

def load_scores():
    if SCORES_FILE.exists():
        try:
            with open(SCORES_FILE, "r") as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return []
    return []

def retain_scores(scores, now_ms=None):
    """All-time top MAX_SCORES plus every score from the last RECENT_MS, best first."""
    now_ms = int(time.time() * 1000) if now_ms is None else now_ms
    scores = sorted(scores, key=lambda s: s["score"], reverse=True)
    keep = scores[:MAX_SCORES]
    recent = [s for s in scores[MAX_SCORES:] if s.get("timestamp", 0) >= now_ms - RECENT_MS]
    keep += recent[:MAX_RECENT]
    keep.sort(key=lambda s: s["score"], reverse=True)
    return keep

def save_scores(scores):
    scores = retain_scores(scores)
    tmp = str(SCORES_FILE) + ".tmp"
    with open(tmp, "w") as f:
        json.dump(scores, f)
    os.replace(tmp, str(SCORES_FILE))  # atomic write
    return scores


class ScoreSubmission(BaseModel):
    initials: str
    score: int
    wave: int = 1
    level: int = 1
    sid: Optional[str] = None  # anonymous tracker session id (robosurvivors.com build only)

    @field_validator("initials")
    @classmethod
    def validate_initials(cls, v):
        v = v.strip().upper()
        if not re.match(r'^[A-Z0-9]{1,3}$', v):
            raise ValueError("Initials must be 1-3 alphanumeric characters")
        return v

    @field_validator("score")
    @classmethod
    def validate_score(cls, v):
        if v < 0 or v > 999_999_999:
            raise ValueError("Invalid score")
        return v


PUBLIC_FIELDS = ("initials", "score", "wave", "level", "timestamp")


@app.get("/api/scores")
def get_scores():
    """Return all stored scores (client handles filtering/display). Public fields only."""
    scores = load_scores()
    return {"scores": [{k: s[k] for k in PUBLIC_FIELDS if k in s} for s in scores]}


@app.post("/api/scores")
def submit_score(submission: ScoreSubmission, request: Request):
    """Submit a new high score."""
    scores = load_scores()

    entry = {
        "initials": submission.initials,
        "score": submission.score,
        "wave": submission.wave,
        "level": submission.level,
        "timestamp": int(time.time() * 1000),  # milliseconds, matches JS Date.now()
    }

    scores.append(entry)
    scores = save_scores(scores)
    record_score(request, entry, submission.sid)  # private source log; never raises

    # Find rank (1-indexed)
    rank = next((i + 1 for i, s in enumerate(scores) if s["timestamp"] == entry["timestamp"] and s["score"] == entry["score"]), -1)

    return {"success": True, "rank": rank, "total": len(scores)}


@app.get("/api/scores/health")
def health():
    return {"status": "ok", "scores_count": len(load_scores())}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8090)
