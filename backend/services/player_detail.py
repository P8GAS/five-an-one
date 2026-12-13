from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
import logging
from threading import Lock
from time import time

from nba_api.stats.endpoints.boxscoretraditionalv3 import BoxScoreTraditionalV3
from nba_api.stats.endpoints.commonplayerinfo import CommonPlayerInfo
from nba_api.stats.endpoints.playercareerstats import PlayerCareerStats
from nba_api.stats.endpoints.playerdashboardbygeneralsplits import PlayerDashboardByGeneralSplits
from nba_api.stats.endpoints.playergamelog import PlayerGameLog
from nba_api.stats.endpoints.scheduleleaguev2 import ScheduleLeagueV2
from nba_api.stats.endpoints.shotchartdetail import ShotChartDetail

from services.cache import get_cache, set_cache
from services.dashboard import current_season, rows

_pool = ThreadPoolExecutor(max_workers=6)
_locks = [Lock() for _ in range(64)]
logger = logging.getLogger(__name__)


def cached(key, load, ttl=900):
    with _locks[hash(key) % len(_locks)]:
        entry = get_cache(key)
        if entry and time() - entry["time"] < ttl:
            return entry["data"]
        data = load()
        set_cache(key, {"time": time(), "data": data})
        return data


def schedule(season):
    games = {}
    for g in rows(ScheduleLeagueV2, season):
        if g["gameId"][:3] not in ("002", "004", "005", "006") or g["postponedStatus"] == "Y":
            continue
        games[g["gameId"]] = {
            "time": g["gameDateTimeUTC"], "status": g["gameStatus"],
            "date": g["gameDateEst"][:10],
            "teams": {g[side + "Team_teamTricode"]: g[side + "Team_score"]
                      for side in ("home", "away")},
        }
    return games


def matchup(game, team):
    opponent = next(t for t in game["teams"] if t != team)
    return {"time": game["time"], "opponent": opponent, "points": game["teams"][team],
            "against": game["teams"][opponent]}


def cup_player(game_id, player_id):
    def load():
        return BoxScoreTraditionalV3(game_id=game_id, timeout=8).get_normalized_dict()["PlayerStats"]
    for p in cached(f"cup_box_{game_id}", load, 86400):
        if p["personId"] != player_id or not p["minutes"]:
            continue
        fields = {"PTS": "points", "REB": "reboundsTotal", "AST": "assists",
                  "STL": "steals", "BLK": "blocks", "FGM": "fieldGoalsMade",
                  "FGA": "fieldGoalsAttempted", "FG3M": "threePointersMade",
                  "FG3A": "threePointersAttempted", "FTM": "freeThrowsMade",
                  "FTA": "freeThrowsAttempted", "TOV": "turnovers", "PF": "foulsPersonal",
                  "OREB": "reboundsOffensive", "DREB": "reboundsDefensive",
                  "PLUS_MINUS": "plusMinusPoints"}
        return {"Game_ID": game_id, "MATCHUP": p["teamTricode"],
                "MIN": p["minutes"].split(":")[0], **{k: p[v] for k, v in fields.items()}}


def game_log(player_id, season):
    phases = ["Regular Season"]
    if 4 <= date.today().month <= 9:
        phases += ["PlayIn", "Playoffs"]
    games = []
    for phase in phases:
        try:
            games.extend(rows(PlayerGameLog, season, player_id=player_id, season_type_all_star=phase))
        except Exception:
            if phase == "Regular Season":
                raise
            logger.warning("Missing %s log for player %s", phase, player_id)
    return games


def career(player_id):
    data = PlayerCareerStats(player_id=player_id, per_mode36="PerGame", timeout=8)
    seasons = {}
    for line in data.get_normalized_dict()["SeasonTotalsRegularSeason"]:
        year = line["SEASON_ID"]
        if year not in seasons or line["TEAM_ABBREVIATION"] == "TOT":
            seasons[year] = line
    return [seasons[y] for y in sorted(seasons, reverse=True)]


def shots(player_id, season):
    zones = {}
    chart = ShotChartDetail(season_nullable=season, team_id=0, player_id=player_id,
                            context_measure_simple="FGA", timeout=8)
    for shot in chart.get_normalized_dict()["Shot_Chart_Detail"]:
        zone = zones.setdefault(shot["SHOT_ZONE_BASIC"], [0, 0])
        zone[0] += shot["SHOT_MADE_FLAG"]
        zone[1] += 1
    return zones


def player_detail(player_id, team):
    season = current_season()
    tasks = {
        "profile": lambda: CommonPlayerInfo(player_id=player_id, timeout=8)
            .get_normalized_dict()["CommonPlayerInfo"][0],
        "career": lambda: career(player_id),
        "games": lambda: game_log(player_id, season),
        "zones": lambda: shots(player_id, season),
        "advanced": lambda: next(iter(rows(PlayerDashboardByGeneralSplits, season,
            player_id=player_id, measure_type_detailed="Advanced")), None),
    }
    jobs = {k: _pool.submit(cached, f"detail_{season}_{player_id}_{k}", fn)
            for k, fn in tasks.items()}
    jobs["schedule"] = _pool.submit(cached, f"schedule_{season}", lambda: schedule(season))
    detail = {"season": season, "missing": []}
    for key, job in jobs.items():
        try:
            detail[key] = job.result()
        except Exception:
            logger.exception("Missing %s for %s", key, player_id)
            detail["missing"].append(key)
    calendar = detail.pop("schedule", {})
    now = datetime.now(timezone.utc)
    games = {g["Game_ID"]: g for g in detail.get("games", [])}
    for game_id, g in sorted(calendar.items(), key=lambda item: item[1]["time"]):
        if g["status"] == 3 and game_id.startswith("006") and game_id not in games:
            try:
                line = cup_player(game_id, player_id)
                if line:
                    games[game_id] = line
            except Exception:
                detail["missing"].append("cup")
        if team not in g["teams"]:
            continue
        if g["status"] == 3:
            detail["last"] = matchup(g, team)
        elif g["status"] == 1 and datetime.fromisoformat(g["time"].replace("Z", "+00:00")) > now:
            detail["next"] = matchup(g, team)
            break
    for game_id, line in games.items():
        g = calendar.get(game_id)
        code = line["MATCHUP"].split()[0]
        if g and code in g["teams"]:
            line.update(matchup(g, code), date=g["date"])
        else:
            line["date"] = datetime.strptime(line["GAME_DATE"], "%b %d, %Y").date().isoformat()
            line["opponent"] = line["MATCHUP"].split()[-1]
    detail["games"] = sorted(games.values(), key=lambda g: g["date"], reverse=True)[:10]
    return detail
