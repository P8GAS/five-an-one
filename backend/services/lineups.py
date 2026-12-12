from concurrent.futures import ThreadPoolExecutor
from datetime import date
import logging
from threading import Lock
from time import time

from nba_api.stats.endpoints.boxscoretraditionalv3 import BoxScoreTraditionalV3
from nba_api.stats.endpoints.leaguegamelog import LeagueGameLog

from services.cache import get_cache, set_cache
from services.dashboard import current_season, rows

logger = logging.getLogger(__name__)
_lock = Lock()


def game_starters(game_id):
    key = f"starting_five_{game_id}"
    try:
        cached = get_cache(key)
        if cached:
            return cached
        box = BoxScoreTraditionalV3(game_id=game_id, timeout=8)
        teams = {}
        for p in box.get_normalized_dict()["PlayerStats"]:
            if not (p["position"] or "").strip():
                continue
            teams.setdefault(str(p["teamId"]), []).append({
                "id": p["personId"],
                "name": f"{p['firstName']} {p['familyName']}".strip(),
                "position": p["position"],
            })
        valid = {k: v for k, v in teams.items()
                 if len(v) == len({p["id"] for p in v}) == 5}
        if len(valid) == 2:
            set_cache(key, valid)
        return valid
    except Exception:
        logger.exception("Could not load starters for %s", game_id)
        return {}


def latest_lineups():
    season = current_season()
    key = f"lineups_{season}"
    with _lock:
        cached = get_cache(key)
        if cached and time() - cached["timestamp"] < (900 if len(cached["teams"]) == 30 else 60):
            return cached["teams"]
        latest = {}
        phases = ["Regular Season"]
        if 4 <= date.today().month <= 9:
            phases.extend(["PlayIn", "Playoffs"])
        for phase in phases:
            try:
                games = rows(LeagueGameLog, season, season_type_all_star=phase)
            except Exception:
                logger.exception("Could not load %s games", phase)
                continue
            for game in games:
                team = str(game["TEAM_ID"])
                if game["WL"] in ("W", "L") and game["GAME_DATE"] > latest.get(team, ("",))[0]:
                    latest[team] = (game["GAME_DATE"], game["GAME_ID"])

        ids = sorted({game_id for _, game_id in latest.values()})
        with ThreadPoolExecutor(max_workers=4) as pool:
            boxes = dict(zip(ids, pool.map(game_starters, ids)))
        result = dict(cached["teams"]) if cached else {}
        for team, (day, game_id) in latest.items():
            starters = boxes[game_id].get(team)
            if starters and day >= result.get(team, {}).get("date", ""):
                result[team] = {"date": day, "starters": starters}
        if result:
            set_cache(key, {"timestamp": time(), "teams": result})
        return result
