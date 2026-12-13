from concurrent.futures import ThreadPoolExecutor
from datetime import date
from itertools import takewhile
from collections import defaultdict
from nba_api.stats.static import teams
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
    key = f"lineups_v3_{season}"
    with _lock:
        cached = get_cache(key)
        if cached and time() - cached["timestamp"] < (900 if len(cached["teams"]) == 30 else 60):
            return cached["teams"]
        history = defaultdict(list)
        scores = defaultdict(dict)
        # NBA Cup games overlap the regular season, except for the final.
        phases = ["Regular Season", "IST"]
        complete = True
        if 4 <= date.today().month <= 9:
            phases.extend(["PlayIn", "Playoffs"])
        for phase in phases:
            try:
                games = rows(LeagueGameLog, season, season_type_all_star=phase)
            except Exception:
                complete = False
                logger.exception("Could not load %s games", phase)
                continue
            for game in games:
                team = str(game["TEAM_ID"])
                if team in scores[game["GAME_ID"]]:
                    continue
                if game["WL"] in ("W", "L") and game["PTS"] is not None:
                    history[team].append(game)
                    scores[game["GAME_ID"]][team] = game["PTS"]

        if not complete and cached:
            return cached["teams"]
        for games in history.values():
            games.sort(key=lambda g: g["GAME_DATE"], reverse=True)
        ids = sorted({games[0]["GAME_ID"] for games in history.values()})
        with ThreadPoolExecutor(max_workers=4) as pool:
            boxes = dict(zip(ids, pool.map(game_starters, ids)))
        result = dict(cached["teams"]) if cached else {}
        names = {str(t["id"]): t["nickname"] for t in teams.get_teams()}
        for team, games in history.items():
            last = games[0]
            game_id = last["GAME_ID"]
            day = last["GAME_DATE"]
            previous = result.get(team, {})
            if day < previous.get("date", ""):
                continue
            streak = sum(1 for _ in takewhile(lambda g: g["WL"] == last["WL"], games))
            starters = boxes[game_id].get(team)
            if not starters and day == previous.get("date"):
                starters = previous.get("starters")
            result[team] = {
                "date": day, "starters": starters or [],
                "outcome": last["WL"], "streak": streak,
            }
            for opponent, points in scores[game_id].items():
                if opponent != team:
                    result[team]["result"] = {
                        "points": last["PTS"], "against": points,
                        "opponent": names.get(opponent, last["MATCHUP"].split()[-1]),
                    }
        if result and complete:
            set_cache(key, {"timestamp": time(), "teams": result})
        return result
