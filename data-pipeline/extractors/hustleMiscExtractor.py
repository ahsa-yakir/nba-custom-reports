#!/usr/bin/env python3
"""
NBA Hustle, Misc, and Player Tracking Stats Extractor.
Combines BoxScoreMiscV3, BoxScoreHustleV2, and BoxScorePlayerTrackV3 per game
into single-row-per-entity inserts for player_hustle_misc_stats and team_hustle_misc_stats.
"""

import logging
import time
from datetime import date, timedelta
from typing import Dict, List, Optional
import psycopg2
from psycopg2.extras import execute_values

from nba_api.stats.endpoints import (
    boxscoremiscv3,
    boxscorehustlev2,
    boxscoreplayertrackv3,
)

from utils.databaseUtils import DatabaseManager
from utils.nbaApiUtils import _retry_call

logger = logging.getLogger(__name__)


def _num(val, default=0):
    if val is None or val == '' or val != val:  # NaN check
        return default
    try:
        return int(round(float(val))) if isinstance(default, int) else float(val)
    except (ValueError, TypeError):
        return default


def _pct(val) -> float:
    """Ensure percentage is stored in 0.000 - 1.000 scale."""
    f = _num(val, 0.0)
    if f > 1.0:
        f = f / 100.0
    return round(max(0.0, min(1.0, f)), 3)


class HustleMiscExtractor:
    """Extracts and merges MiscV3 + HustleV2 + PlayerTrackV3 stats into PostgreSQL."""

    def __init__(self, db_config: Dict[str, str]):
        self.db_config = db_config
        self.db_manager = DatabaseManager(db_config)

    def _fetch_endpoint_dfs(self, endpoint_cls, game_id: str, label: str):
        time.sleep(0.35)
        try:
            return _retry_call(
                lambda: endpoint_cls(game_id=game_id, timeout=30).get_data_frames(),
                f"{label}({game_id})",
            )
        except Exception as e:
            logger.warning(f"Skipping {label} for game {game_id}: {e}")
            return None

    def _merge_game_stats(self, game_id: str, valid_players: set, valid_teams: set):
        misc_dfs = self._fetch_endpoint_dfs(boxscoremiscv3.BoxScoreMiscV3, game_id, "BoxScoreMiscV3")
        hustle_dfs = self._fetch_endpoint_dfs(boxscorehustlev2.BoxScoreHustleV2, game_id, "BoxScoreHustleV2")
        track_dfs = self._fetch_endpoint_dfs(boxscoreplayertrackv3.BoxScorePlayerTrackV3, game_id, "BoxScorePlayerTrackV3")

        players_map: Dict[str, Dict] = {}
        teams_map: Dict[str, Dict] = {}

        def ensure_player(pid: str, tid: str) -> Optional[Dict]:
            if pid not in valid_players or tid not in valid_teams:
                return None
            if pid not in players_map:
                players_map[pid] = {
                    'player_id': pid,
                    'game_id': game_id,
                    'team_id': tid,
                    'points_paint': 0, 'points_fast_break': 0, 'points_second_chance': 0,
                    'points_off_turnovers': 0, 'fouls_drawn': 0,
                    'contested_shots': 0, 'contested_shots_2pt': 0, 'contested_shots_3pt': 0,
                    'deflections': 0, 'charges_drawn': 0, 'screen_assists': 0,
                    'screen_assist_points': 0, 'loose_balls_recovered': 0, 'box_outs': 0,
                    'touches': 0, 'passes': 0, 'distance': 0.0, 'speed': 0.0,
                    'secondary_assists': 0, 'contested_fg_pct': 0.0,
                    'uncontested_fg_pct': 0.0, 'defended_at_rim_fg_pct': 0.0,
                }
            return players_map[pid]

        def ensure_team(tid: str) -> Optional[Dict]:
            if tid not in valid_teams:
                return None
            if tid not in teams_map:
                teams_map[tid] = {
                    'team_id': tid,
                    'game_id': game_id,
                    'points_paint': 0, 'points_fast_break': 0, 'points_second_chance': 0,
                    'points_off_turnovers': 0, 'opp_points_paint': 0, 'opp_points_fast_break': 0,
                    'opp_points_second_chance': 0, 'opp_points_off_turnovers': 0, 'fouls_drawn': 0,
                    'contested_shots': 0, 'deflections': 0, 'charges_drawn': 0,
                    'screen_assists': 0, 'screen_assist_points': 0,
                    'loose_balls_recovered': 0, 'box_outs': 0,
                    'touches': 0, 'passes': 0, 'distance': 0.0, 'secondary_assists': 0,
                    'contested_fg_pct': 0.0, 'uncontested_fg_pct': 0.0,
                }
            return teams_map[tid]

        # 1. MiscV3
        if misc_dfs and len(misc_dfs) >= 2:
            for rec in misc_dfs[0].to_dict('records'):
                if not rec.get('minutes') or rec.get('minutes') in ('0:00', '00:00'):
                    continue
                p = ensure_player(str(rec.get('personId')), str(rec.get('teamId')))
                if p:
                    p['points_paint'] = _num(rec.get('pointsPaint'), 0)
                    p['points_fast_break'] = _num(rec.get('pointsFastBreak'), 0)
                    p['points_second_chance'] = _num(rec.get('pointsSecondChance'), 0)
                    p['points_off_turnovers'] = _num(rec.get('pointsOffTurnovers'), 0)
                    p['fouls_drawn'] = _num(rec.get('foulsDrawn'), 0)

            for rec in misc_dfs[-1].to_dict('records'):
                t = ensure_team(str(rec.get('teamId')))
                if t:
                    t['points_paint'] = _num(rec.get('pointsPaint'), 0)
                    t['points_fast_break'] = _num(rec.get('pointsFastBreak'), 0)
                    t['points_second_chance'] = _num(rec.get('pointsSecondChance'), 0)
                    t['points_off_turnovers'] = _num(rec.get('pointsOffTurnovers'), 0)
                    t['opp_points_paint'] = _num(rec.get('oppPointsPaint'), 0)
                    t['opp_points_fast_break'] = _num(rec.get('oppPointsFastBreak'), 0)
                    t['opp_points_second_chance'] = _num(rec.get('oppPointsSecondChance'), 0)
                    t['opp_points_off_turnovers'] = _num(rec.get('oppPointsOffTurnovers'), 0)
                    t['fouls_drawn'] = _num(rec.get('foulsDrawn'), 0)

        # 2. HustleV2
        if hustle_dfs and len(hustle_dfs) >= 2:
            for rec in hustle_dfs[0].to_dict('records'):
                if not rec.get('minutes') or rec.get('minutes') in ('0:00', '00:00'):
                    continue
                p = ensure_player(str(rec.get('personId')), str(rec.get('teamId')))
                if p:
                    p['contested_shots'] = _num(rec.get('contestedShots'), 0)
                    p['contested_shots_2pt'] = _num(rec.get('contestedShots2pt'), 0)
                    p['contested_shots_3pt'] = _num(rec.get('contestedShots3pt'), 0)
                    p['deflections'] = _num(rec.get('deflections'), 0)
                    p['charges_drawn'] = _num(rec.get('chargesDrawn'), 0)
                    p['screen_assists'] = _num(rec.get('screenAssists'), 0)
                    p['screen_assist_points'] = _num(rec.get('screenAssistPoints'), 0)
                    p['loose_balls_recovered'] = _num(rec.get('looseBallsRecoveredTotal'), 0)
                    p['box_outs'] = _num(rec.get('boxOuts'), 0)

            for rec in hustle_dfs[-1].to_dict('records'):
                t = ensure_team(str(rec.get('teamId')))
                if t:
                    t['contested_shots'] = _num(rec.get('contestedShots'), 0)
                    t['deflections'] = _num(rec.get('deflections'), 0)
                    t['charges_drawn'] = _num(rec.get('chargesDrawn'), 0)
                    t['screen_assists'] = _num(rec.get('screenAssists'), 0)
                    t['screen_assist_points'] = _num(rec.get('screenAssistPoints'), 0)
                    t['loose_balls_recovered'] = _num(rec.get('looseBallsRecoveredTotal'), 0)
                    t['box_outs'] = _num(rec.get('boxOuts'), 0)

        # 3. PlayerTrackV3
        if track_dfs and len(track_dfs) >= 2:
            for rec in track_dfs[0].to_dict('records'):
                if not rec.get('minutes') or rec.get('minutes') in ('0:00', '00:00'):
                    continue
                p = ensure_player(str(rec.get('personId')), str(rec.get('teamId')))
                if p:
                    p['touches'] = _num(rec.get('touches'), 0)
                    p['passes'] = _num(rec.get('passes'), 0)
                    p['distance'] = round(_num(rec.get('distance'), 0.0), 2)
                    p['speed'] = round(_num(rec.get('speed'), 0.0), 2)
                    p['secondary_assists'] = _num(rec.get('secondaryAssists'), 0)
                    p['contested_fg_pct'] = _pct(rec.get('contestedFieldGoalPercentage'))
                    p['uncontested_fg_pct'] = _pct(rec.get('uncontestedFieldGoalPercentage'))
                    p['defended_at_rim_fg_pct'] = _pct(rec.get('defendedAtRimFieldGoalPercentage'))

            for rec in track_dfs[-1].to_dict('records'):
                t = ensure_team(str(rec.get('teamId')))
                if t:
                    t['touches'] = _num(rec.get('touches'), 0)
                    t['passes'] = _num(rec.get('passes'), 0)
                    t['distance'] = round(_num(rec.get('distance'), 0.0), 2)
                    t['secondary_assists'] = _num(rec.get('secondaryAssists'), 0)
                    t['contested_fg_pct'] = _pct(rec.get('contestedFieldGoalPercentage'))
                    t['uncontested_fg_pct'] = _pct(rec.get('uncontestedFieldGoalPercentage'))

        return list(players_map.values()), list(teams_map.values())

    def _upsert_game_stats(self, player_rows: List[Dict], team_rows: List[Dict]):
        with psycopg2.connect(**self.db_config) as conn:
            cursor = conn.cursor()

            if player_rows:
                p_vals = [
                    (
                        r['player_id'], r['game_id'], r['team_id'],
                        r['points_paint'], r['points_fast_break'], r['points_second_chance'],
                        r['points_off_turnovers'], r['fouls_drawn'],
                        r['contested_shots'], r['contested_shots_2pt'], r['contested_shots_3pt'],
                        r['deflections'], r['charges_drawn'], r['screen_assists'],
                        r['screen_assist_points'], r['loose_balls_recovered'], r['box_outs'],
                        r['touches'], r['passes'], r['distance'], r['speed'],
                        r['secondary_assists'], r['contested_fg_pct'],
                        r['uncontested_fg_pct'], r['defended_at_rim_fg_pct'],
                    )
                    for r in player_rows
                ]
                execute_values(
                    cursor,
                    """INSERT INTO player_hustle_misc_stats (
                        player_id, game_id, team_id,
                        points_paint, points_fast_break, points_second_chance,
                        points_off_turnovers, fouls_drawn,
                        contested_shots, contested_shots_2pt, contested_shots_3pt,
                        deflections, charges_drawn, screen_assists,
                        screen_assist_points, loose_balls_recovered, box_outs,
                        touches, passes, distance, speed,
                        secondary_assists, contested_fg_pct,
                        uncontested_fg_pct, defended_at_rim_fg_pct
                    ) VALUES %s
                    ON CONFLICT (player_id, game_id) DO UPDATE SET
                        points_paint = EXCLUDED.points_paint,
                        points_fast_break = EXCLUDED.points_fast_break,
                        points_second_chance = EXCLUDED.points_second_chance,
                        points_off_turnovers = EXCLUDED.points_off_turnovers,
                        fouls_drawn = EXCLUDED.fouls_drawn,
                        contested_shots = EXCLUDED.contested_shots,
                        contested_shots_2pt = EXCLUDED.contested_shots_2pt,
                        contested_shots_3pt = EXCLUDED.contested_shots_3pt,
                        deflections = EXCLUDED.deflections,
                        charges_drawn = EXCLUDED.charges_drawn,
                        screen_assists = EXCLUDED.screen_assists,
                        screen_assist_points = EXCLUDED.screen_assist_points,
                        loose_balls_recovered = EXCLUDED.loose_balls_recovered,
                        box_outs = EXCLUDED.box_outs,
                        touches = EXCLUDED.touches,
                        passes = EXCLUDED.passes,
                        distance = EXCLUDED.distance,
                        speed = EXCLUDED.speed,
                        secondary_assists = EXCLUDED.secondary_assists,
                        contested_fg_pct = EXCLUDED.contested_fg_pct,
                        uncontested_fg_pct = EXCLUDED.uncontested_fg_pct,
                        defended_at_rim_fg_pct = EXCLUDED.defended_at_rim_fg_pct,
                        updated_at = CURRENT_TIMESTAMP""",
                    p_vals,
                )

            if team_rows:
                t_vals = [
                    (
                        r['team_id'], r['game_id'],
                        r['points_paint'], r['points_fast_break'], r['points_second_chance'],
                        r['points_off_turnovers'], r['opp_points_paint'], r['opp_points_fast_break'],
                        r['opp_points_second_chance'], r['opp_points_off_turnovers'], r['fouls_drawn'],
                        r['contested_shots'], r['deflections'], r['charges_drawn'],
                        r['screen_assists'], r['screen_assist_points'],
                        r['loose_balls_recovered'], r['box_outs'],
                        r['touches'], r['passes'], r['distance'], r['secondary_assists'],
                        r['contested_fg_pct'], r['uncontested_fg_pct'],
                    )
                    for r in team_rows
                ]
                execute_values(
                    cursor,
                    """INSERT INTO team_hustle_misc_stats (
                        team_id, game_id,
                        points_paint, points_fast_break, points_second_chance,
                        points_off_turnovers, opp_points_paint, opp_points_fast_break,
                        opp_points_second_chance, opp_points_off_turnovers, fouls_drawn,
                        contested_shots, deflections, charges_drawn,
                        screen_assists, screen_assist_points,
                        loose_balls_recovered, box_outs,
                        touches, passes, distance, secondary_assists,
                        contested_fg_pct, uncontested_fg_pct
                    ) VALUES %s
                    ON CONFLICT (team_id, game_id) DO UPDATE SET
                        points_paint = EXCLUDED.points_paint,
                        points_fast_break = EXCLUDED.points_fast_break,
                        points_second_chance = EXCLUDED.points_second_chance,
                        points_off_turnovers = EXCLUDED.points_off_turnovers,
                        opp_points_paint = EXCLUDED.opp_points_paint,
                        opp_points_fast_break = EXCLUDED.opp_points_fast_break,
                        opp_points_second_chance = EXCLUDED.opp_points_second_chance,
                        opp_points_off_turnovers = EXCLUDED.opp_points_off_turnovers,
                        fouls_drawn = EXCLUDED.fouls_drawn,
                        contested_shots = EXCLUDED.contested_shots,
                        deflections = EXCLUDED.deflections,
                        charges_drawn = EXCLUDED.charges_drawn,
                        screen_assists = EXCLUDED.screen_assists,
                        screen_assist_points = EXCLUDED.screen_assist_points,
                        loose_balls_recovered = EXCLUDED.loose_balls_recovered,
                        box_outs = EXCLUDED.box_outs,
                        touches = EXCLUDED.touches,
                        passes = EXCLUDED.passes,
                        distance = EXCLUDED.distance,
                        secondary_assists = EXCLUDED.secondary_assists,
                        contested_fg_pct = EXCLUDED.contested_fg_pct,
                        uncontested_fg_pct = EXCLUDED.uncontested_fg_pct,
                        updated_at = CURRENT_TIMESTAMP""",
                    t_vals,
                )

            conn.commit()
            cursor.close()

    def _get_valid_ids(self):
        with psycopg2.connect(**self.db_config) as conn:
            cur = conn.cursor()
            cur.execute("SELECT id FROM players")
            players = {str(r[0]) for r in cur.fetchall()}
            cur.execute("SELECT id FROM teams")
            teams = {str(r[0]) for r in cur.fetchall()}
            cur.close()
        return players, teams

    def extract_for_date_range(self, start_date: date, end_date: date):
        valid_players, valid_teams = self._get_valid_ids()
        with psycopg2.connect(**self.db_config) as conn:
            cur = conn.cursor()
            cur.execute(
                """SELECT id, game_date FROM games
                   WHERE status = 'completed' AND game_date BETWEEN %s AND %s
                   ORDER BY game_date ASC, id ASC""",
                (start_date, end_date),
            )
            games = cur.fetchall()
            cur.close()

        logger.info(f"Extracting Hustle/Misc/Tracking stats for {len(games)} completed games ({start_date} to {end_date})")
        total_p, total_t = 0, 0
        for idx, (game_id, gdate) in enumerate(games, 1):
            p_rows, t_rows = self._merge_game_stats(game_id, valid_players, valid_teams)
            self._upsert_game_stats(p_rows, t_rows)
            total_p += len(p_rows)
            total_t += len(t_rows)
            if idx % 20 == 0 or idx == len(games):
                logger.info(f"  Progress {idx}/{len(games)} ({gdate}): {total_p} player rows, {total_t} team rows")

        logger.info(f"✅ Hustle/Misc/Tracking extraction done: {len(games)} games, {total_p} player rows, {total_t} team rows")
