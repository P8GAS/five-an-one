from concurrent.futures import ThreadPoolExecutor
import logging
from threading import Lock

from nba_api.stats.endpoints.commonteamroster import CommonTeamRoster
from nba_api.stats.endpoints.teamdetails import TeamDetails
from nba_api.stats.static import teams
from services.cache import get_cache, set_cache
from services.dashboard import current_season

_lock = Lock()
logger = logging.getLogger(__name__)


def head_coach(team):
    team_id = team["id"]
    season = current_season()
    key = f"coach_{season}_{team_id}"
    name = get_cache(key)
    if not name:
        try:
            roster = CommonTeamRoster(team_id=team_id, season=season, timeout=6)
            coaches = roster.get_normalized_dict()["Coaches"]
            name = next((c["COACH_NAME"] for c in coaches
                         if "head coach" in c["COACH_TYPE"].lower()
                         or str(c["IS_ASSISTANT"]) == "0"), None)
        except Exception:
            logger.warning("Could not load coaching staff for %s", team_id)
        if not name:
            try:
                details = TeamDetails(team_id=team_id, timeout=6)
                name = details.get_normalized_dict()["TeamBackground"][0]["HEADCOACH"]
            except Exception:
                logger.warning("Could not load team details for %s", team_id)
                name = (get_cache(f"team_info_{team_id}") or {}).get("HEADCOACH")
        if name:
            set_cache(key, name)
    return team_id, name


def head_coaches():
    with _lock, ThreadPoolExecutor(max_workers=4) as pool:
        return dict(pool.map(head_coach, teams.get_teams()))
