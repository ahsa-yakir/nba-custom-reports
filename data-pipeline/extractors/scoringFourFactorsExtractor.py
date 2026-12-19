#!/usr/bin/env python3
"""
NBA Scoring Breakdown & Four Factors Extractor.
Combines BoxScoreScoringV3 and BoxScoreFourFactorsV3 per game and upserts
the 16 columns into player_hustle_misc_stats and team_hustle_misc_stats
(preserving existing hustle/misc/tracking columns on conflict).
"""

import logging
import time
from datetime import date
from typing import Dict, List, Optional
import psycopg2
from psycopg2.extras import execute_values

from nba_api.stats.endpoints import (
    boxscorescoringv3,
    boxscorefourfactorsv3,
)

from utils.databaseUtils import DatabaseManager
from utils.nbaApiUtils import _retry_call

logger = logging.getLogger(__name__)


def _dec(val, max_val: float = 1.0) -> Optional[float]:
    """Parse decimal stat (0..1 scale for percentages, up to max_val for rates like FTA Rate)."""
    if val is None or val == '' or val != val:
        return None
    try:
        f = float(val)
        if max_val <= 1.0 and f > 1.0:
            f = f / 100.0
        return round(max(0.0, min(max_val, f)), 4)
    except (ValueError, TypeError):
        return None


SCORING_COLUMNS = [
    'pct_fga_3pt', 'pct_pts_midrange', 'pct_pts_3pt', 'pct_pts_paint',
    'pct_pts_fast_break', 'pct_pts_ft', 'pct_pts_off_tov',
    'pct_ast_fgm', 'pct_uast_fgm', 'pct_ast_3pm', 'pct_uast_2pm',
    'fta_rate', 'opp_efg_pct', 'opp_fta_rate', 'opp_tov_pct', 'opp_oreb_pct',
]


class ScoringFourFactorsExtractor:
    """Extracts BoxScoreScoringV3 + BoxScoreFourFactorsV3 into PostgreSQL."""

    def __init__(self, db_config: Dict[str, str]):
        self.db_config = db_config
        self.db_manager = DatabaseManager(db_config)

    def _fetch_endpoint_dfs(self, endpoint_cls, game_id: str, label: str):
        time.sleep(0.30)
        try:
            return _retry_call(
                lambda: endpoint_cls(game_id=game_id, timeout=30).get_data_frames(),
                f"{label}({game_id})",
            )
        except Exception as e:
            logger.warning(f"Skipping {label} for game {game_id}: {e}")
            return None

    def _merge_game_stats(self, game_id: str, valid_players: set, valid_teams: set):
        scoring_dfs = self._fetch_endpoint_dfs(boxscorescoringv3.BoxScoreScoringV3, game_id, "BoxScoreScoringV3")
        ff_dfs = self._fetch_endpoint_dfs(boxscorefourfactorsv3.BoxScoreFourFactorsV3, game_id, "BoxScoreFourFactorsV3")

        players_map: Dict[str, Dict] = {}
        teams_map: Dict[str, Dict] = {}

        def ensure_player(pid: str, tid: str) -> Optional[Dict]:
            if pid not in valid_players or tid not in valid_teams:
                return None
            if pid not in players_map:
                row = {'player_id': pid, 'game_id': game_id, 'team_id': tid}
                for c in SCORING_COLUMNS:
                    row[c] = None
                players_map[pid] = row
            return players_map[pid]

        def ensure_team(tid: str) -> Optional[Dict]:
            if tid not in valid_teams:
                return None
            if tid not in teams_map:
                row = {'team_id': tid, 'game_id': game_id}
                for c in SCORING_COLUMNS:
                    row[c] = None
                teams_map[tid] = row
            return teams_map[tid]

        def apply_scoring(target: Dict, row):
            target['pct_fga_3pt'] = _dec(row.get('percentageFieldGoalsAttempted3pt'))
            target['pct_pts_midrange'] = _dec(row.get('percentagePointsMidrange2pt'))
            target['pct_pts_3pt'] = _dec(row.get('percentagePoints3pt'))
            target['pct_pts_paint'] = _dec(row.get('percentagePointsPaint'))
            target['pct_pts_fast_break'] = _dec(row.get('percentagePointsFastBreak'))
            target['pct_pts_ft'] = _dec(row.get('percentagePointsFreeThrow'))
            target['pct_pts_off_tov'] = _dec(row.get('percentagePointsOffTurnovers'))
            target['pct_ast_fgm'] = _dec(row.get('percentageAssistedFGM'))
            target['pct_uast_fgm'] = _dec(row.get('percentageUnassistedFGM'))
            target['pct_ast_3pm'] = _dec(row.get('percentageAssisted3pt'))
            target['pct_uast_2pm'] = _dec(row.get('percentageUnassisted2pt'))

        def apply_ff(target: Dict, row):
            target['fta_rate'] = _dec(row.get('freeThrowAttemptRate'), max_val=9.9999)
            target['opp_efg_pct'] = _dec(row.get('oppEffectiveFieldGoalPercentage'))
            target['opp_fta_rate'] = _dec(row.get('oppFreeThrowAttemptRate'), max_val=9.9999)
            target['opp_tov_pct'] = _dec(row.get('oppTeamTurnoverPercentage'))
            target['opp_oreb_pct'] = _dec(row.get('oppOffensiveReboundPercentage'))

        # 1. BoxScoreScoringV3
        if scoring_dfs and len(scoring_dfs) >= 2:
            for _, row in scoring_dfs[0].iterrows():
                pid = str(row.get('personId', '')).strip()
                tid = str(row.get('teamId', '')).strip()
                if not row.get('minutes'):
                    continue
                p = ensure_player(pid, tid)
                if p:
                    apply_scoring(p, row)
            for _, row in scoring_dfs[1].iterrows():
                tid = str(row.get('teamId', '')).strip()
                t = ensure_team(tid)
                if t:
                    apply_scoring(t, row)

        # 2. BoxScoreFourFactorsV3
        if ff_dfs and len(ff_dfs) >= 2:
            for _, row in ff_dfs[0].iterrows():
                pid = str(row.get('personId', '')).strip()
                tid = str(row.get('teamId', '')).strip()
                if not row.get('minutes'):
                    continue
                p = ensure_player(pid, tid)
                if p:
                    apply_ff(p, row)
            for _, row in ff_dfs[1].iterrows():
                tid = str(row.get('teamId', '')).strip()
                t = ensure_team(tid)
                if t:
                    apply_ff(t, row)

        return list(players_map.values()), list(teams_map.values())

    def _upsert_rows(self, conn, player_rows: List[Dict], team_rows: List[Dict]):
        with conn.cursor() as cur:
            if player_rows:
                cols = ['player_id', 'game_id', 'team_id'] + SCORING_COLUMNS
                update_set = ', '.join(f"{c} = COALESCE(EXCLUDED.{c}, player_hustle_misc_stats.{c})" for c in SCORING_COLUMNS)
                values = [tuple(r[c] for c in cols) for r in player_rows]
                execute_values(
                    cur,
                    f"""
                    INSERT INTO player_hustle_misc_stats ({', '.join(cols)})
                    VALUES %s
                    ON CONFLICT (player_id, game_id) DO UPDATE SET {update_set}
                    """,
                    values,
                )

            if team_rows:
                cols = ['team_id', 'game_id'] + SCORING_COLUMNS
                update_set = ', '.join(f"{c} = COALESCE(EXCLUDED.{c}, team_hustle_misc_stats.{c})" for c in SCORING_COLUMNS)
                values = [tuple(r[c] for c in cols) for r in team_rows]
                execute_values(
                    cur,
                    f"""
                    INSERT INTO team_hustle_misc_stats ({', '.join(cols)})
                    VALUES %s
                    ON CONFLICT (team_id, game_id) DO UPDATE SET {update_set}
                    """,
                    values,
                )
        conn.commit()

    def extract_for_date_range(self, start_date: date, end_date: date):
        conn = psycopg2.connect(**self.db_config)
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, game_date
                    FROM games
                    WHERE status = 'completed'
                      AND game_date >= %s AND game_date <= %s
                    ORDER BY game_date ASC, id ASC
                    """,
                    (start_date, end_date),
                )
                games = cur.fetchall()

                cur.execute("SELECT id FROM players")
                valid_players = {r[0] for r in cur.fetchall()}

                cur.execute("SELECT id FROM teams")
                valid_teams = {r[0] for r in cur.fetchall()}

            total_games = len(games)
            logger.info(f"Extracting Scoring & Four Factors for {total_games} completed games ({start_date} to {end_date})")

            total_player_rows = 0
            total_team_rows = 0

            for idx, (game_id, game_date) in enumerate(games, 1):
                p_rows, t_rows = self._merge_game_stats(game_id, valid_players, valid_teams)
                if p_rows or t_rows:
                    self._upsert_rows(conn, p_rows, t_rows)
                    total_player_rows += len(p_rows)
                    total_team_rows += len(t_rows)
                if idx % 20 == 0 or idx == total_games:
                    logger.info(
                        f"  Progress {idx}/{total_games} ({game_date}): "
                        f"{total_player_rows} player rows, {total_team_rows} team rows"
                    )

            logger.info(
                f"✅ Scoring & Four Factors extraction done: {total_games} games, "
                f"{total_player_rows} player rows, {total_team_rows} team rows"
            )
        finally:
            conn.close()
