import logging
from datetime import date, datetime, timezone
from threading import Lock
from time import time

from fastapi import HTTPException
from nba_api.stats.endpoints import leaguedashplayerstats, leaguestandingsv3, playerindex
from nba_api.stats.static import teams
from services.cache import get_cache, set_cache

_lock = Lock()
logger = logging.getLogger(__name__)


def current_season():
    today = date.today()
    year = today.year if today.month >= 10 else today.year - 1
    return f"{year}-{(year + 1) % 100:02d}"


def rows(endpoint, season, **kwargs):
    response = endpoint(season=season, timeout=8, **kwargs)
    return next(iter(response.get_normalized_dict().values()))


def load_dashboard(season):
    franchises = {
        t["id"]: {**t, "roster": [], "stats": None}
        for t in sorted(teams.get_teams(), key=lambda t: t["full_name"])
    }
    for p in rows(playerindex.PlayerIndex, season):
        if p["ROSTER_STATUS"] != 1 or p["TEAM_ID"] not in franchises:
            continue
        team = franchises[p["TEAM_ID"]]
        team["roster"].append({
            "PLAYER_ID": p["PERSON_ID"],
            "PLAYER_NAME": f"{p['PLAYER_FIRST_NAME'] or ''} {p['PLAYER_LAST_NAME']}".strip(),
            "TEAM_ID": team["id"], "TEAM_ABBREVIATION": team["abbreviation"],
            "NUM": p["JERSEY_NUMBER"], "POSITION": p["POSITION"],
        })
    if any(not t["roster"] for t in franchises.values()):
        raise ValueError("Incomplete NBA roster feed")

    missing = []
    try:
        for record in rows(leaguestandingsv3.LeagueStandingsV3, season):
            franchises[record["TeamID"]]["conference"] = record["Conference"]
            franchises[record["TeamID"]]["stats"] = {
                "wins": record["WINS"], "losses": record["LOSSES"]
            }
    except Exception:
        logger.exception("Could not load standings")
    if any(t["stats"] is None for t in franchises.values()):
        missing.append("classement")

    try:
        stats = {p["PLAYER_ID"]: p for p in rows(
            leaguedashplayerstats.LeagueDashPlayerStats, season, per_mode_detailed="PerGame"
        )}
        for team in franchises.values():
            for player in team["roster"]:
                line = stats.get(player["PLAYER_ID"], {})
                for key in ("PTS", "REB", "AST", "STL", "BLK", "PLUS_MINUS"):
                    player[key] = line.get(key)
        if not stats:
            missing.append("statistiques")
    except Exception:
        logger.exception("Could not load player stats")
        missing.append("statistiques")

    return {"season": season, "teams": list(franchises.values()), "missing": missing,
            "updated": datetime.now(timezone.utc).isoformat()}


def dashboard():
    season = current_season()
    key = f"dashboard_v2_{season}"
    with _lock:
        cached = get_cache(key)
        if cached:
            age = time() - datetime.fromisoformat(cached["updated"]).timestamp()
            if age < (60 if cached["missing"] else 900):
                return cached
        try:
            data = load_dashboard(season)
        except Exception as exc:
            logger.exception("Could not refresh rosters")
            if cached:
                return {**cached, "stale": True}
            raise HTTPException(503, "NBA data unavailable") from exc
        set_cache(key, data)
        return data
