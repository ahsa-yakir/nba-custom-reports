#!/usr/bin/env python3
"""
NBA API utilities - shared functions for API interactions.
Uses nba_api v3 boxscore endpoints (BoxScoreTraditionalV3 / BoxScoreAdvancedV3)
normalized to the resultSets dict format expected by dataParsers.py.
"""

import logging
import time
from typing import Dict, List
from datetime import date

# NBA API imports
try:
    from nba_api.stats.endpoints import (
        scoreboardv2,
        boxscoretraditionalv3,
        boxscoreadvancedv3,
    )
    NBA_API_AVAILABLE = True
except ImportError:
    NBA_API_AVAILABLE = False

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
RETRY_BACKOFF_SECONDS = 2.0


def check_nba_api_availability():
    """Check if NBA API is available and raise error if not"""
    if not NBA_API_AVAILABLE:
        raise ImportError("nba_api package is required. Install with: pip install nba_api>=1.12.0")


def _retry_call(fn, description: str):
    """Execute an NBA API call with simple exponential backoff on transient failures."""
    last_err = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            return fn()
        except Exception as e:
            last_err = e
            if attempt < MAX_RETRIES:
                delay = RETRY_BACKOFF_SECONDS * attempt
                logger.warning(f"{description} failed (attempt {attempt}/{MAX_RETRIES}): {e}. Retrying in {delay:.1f}s...")
                time.sleep(delay)
    raise last_err


def fetch_games_for_date(game_date: date) -> List[Dict]:
    """Fetch games from NBA API for a specific date"""
    date_str = game_date.strftime('%m/%d/%Y')

    logger.info(f"Fetching games for {date_str}")

    try:
        time.sleep(0.5)

        def _call():
            scoreboard = scoreboardv2.ScoreboardV2(game_date=date_str, timeout=30)
            return scoreboard.get_dict()

        scoreboard_dict = _retry_call(_call, f"ScoreboardV2({date_str})")

        games_data = []
        seen_game_ids = set()
        for result_set in scoreboard_dict.get('resultSets', []):
            if result_set['name'] == 'GameHeader':
                headers = result_set['headers']
                for row in result_set['rowSet']:
                    game_dict = dict(zip(headers, row))
                    gid = game_dict.get('GAME_ID')
                    if gid and gid not in seen_game_ids:
                        seen_game_ids.add(gid)
                        games_data.append(game_dict)

        logger.info(f"Found {len(games_data)} unique games for {date_str}")
        return games_data

    except Exception as e:
        logger.error(f"Error fetching games for {date_str}: {e}")
        if "no games" in str(e).lower() or len(str(e)) == 0:
            logger.info("No games found for this date")
            return []
        raise


def _v3_traditional_to_result_sets(player_df, team_df) -> Dict:
    """Convert BoxScoreTraditionalV3 DataFrames into V2-compatible resultSets dict."""
    player_headers = [
        'GAME_ID', 'TEAM_ID', 'TEAM_ABBREVIATION', 'PLAYER_ID', 'PLAYER_NAME',
        'START_POSITION', 'MIN', 'FGM', 'FGA', 'FG_PCT', 'FG3M', 'FG3A',
        'FG3_PCT', 'FTM', 'FTA', 'FT_PCT', 'OREB', 'DREB', 'REB', 'AST',
        'STL', 'BLK', 'TO', 'PF', 'PTS', 'PLUS_MINUS',
    ]
    player_rows = []
    for rec in player_df.to_dict('records'):
        full_name = f"{rec.get('firstName', '')} {rec.get('familyName', '')}".strip()
        player_rows.append([
            rec.get('gameId'),
            rec.get('teamId'),
            rec.get('teamTricode'),
            rec.get('personId'),
            full_name or rec.get('nameI', ''),
            rec.get('position', ''),
            rec.get('minutes', '') or '',
            rec.get('fieldGoalsMade', 0) or 0,
            rec.get('fieldGoalsAttempted', 0) or 0,
            rec.get('fieldGoalsPercentage', 0.0) or 0.0,
            rec.get('threePointersMade', 0) or 0,
            rec.get('threePointersAttempted', 0) or 0,
            rec.get('threePointersPercentage', 0.0) or 0.0,
            rec.get('freeThrowsMade', 0) or 0,
            rec.get('freeThrowsAttempted', 0) or 0,
            rec.get('freeThrowsPercentage', 0.0) or 0.0,
            rec.get('reboundsOffensive', 0) or 0,
            rec.get('reboundsDefensive', 0) or 0,
            rec.get('reboundsTotal', 0) or 0,
            rec.get('assists', 0) or 0,
            rec.get('steals', 0) or 0,
            rec.get('blocks', 0) or 0,
            rec.get('turnovers', 0) or 0,
            rec.get('foulsPersonal', 0) or 0,
            rec.get('points', 0) or 0,
            rec.get('plusMinusPoints', 0.0) or 0.0,
        ])

    team_headers = [
        'GAME_ID', 'TEAM_ID', 'TEAM_ABBREVIATION', 'MIN', 'FGM', 'FGA',
        'FG_PCT', 'FG3M', 'FG3A', 'FG3_PCT', 'FTM', 'FTA', 'FT_PCT',
        'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', 'PTS',
        'PLUS_MINUS',
    ]
    team_rows = []
    for rec in team_df.to_dict('records'):
        team_rows.append([
            rec.get('gameId'),
            rec.get('teamId'),
            rec.get('teamTricode'),
            rec.get('minutes', '') or '',
            rec.get('fieldGoalsMade', 0) or 0,
            rec.get('fieldGoalsAttempted', 0) or 0,
            rec.get('fieldGoalsPercentage', 0.0) or 0.0,
            rec.get('threePointersMade', 0) or 0,
            rec.get('threePointersAttempted', 0) or 0,
            rec.get('threePointersPercentage', 0.0) or 0.0,
            rec.get('freeThrowsMade', 0) or 0,
            rec.get('freeThrowsAttempted', 0) or 0,
            rec.get('freeThrowsPercentage', 0.0) or 0.0,
            rec.get('reboundsOffensive', 0) or 0,
            rec.get('reboundsDefensive', 0) or 0,
            rec.get('reboundsTotal', 0) or 0,
            rec.get('assists', 0) or 0,
            rec.get('steals', 0) or 0,
            rec.get('blocks', 0) or 0,
            rec.get('turnovers', 0) or 0,
            rec.get('foulsPersonal', 0) or 0,
            rec.get('points', 0) or 0,
            rec.get('plusMinusPoints', 0.0) or 0.0,
        ])

    return {
        'resultSets': [
            {'name': 'PlayerStats', 'headers': player_headers, 'rowSet': player_rows},
            {'name': 'TeamStats', 'headers': team_headers, 'rowSet': team_rows},
        ]
    }


def _v3_advanced_to_result_sets(player_df, team_df) -> Dict:
    """Convert BoxScoreAdvancedV3 DataFrames into V2-compatible resultSets dict."""
    player_headers = [
        'GAME_ID', 'TEAM_ID', 'TEAM_ABBREVIATION', 'PLAYER_ID', 'PLAYER_NAME',
        'MIN', 'OFF_RATING', 'DEF_RATING', 'NET_RATING', 'AST_PCT', 'AST_TO',
        'AST_RATIO', 'OREB_PCT', 'DREB_PCT', 'REB_PCT', 'TOV_PCT', 'EFG_PCT',
        'TS_PCT', 'USG_PCT', 'PACE', 'PIE',
    ]
    player_rows = []
    for rec in player_df.to_dict('records'):
        full_name = f"{rec.get('firstName', '')} {rec.get('familyName', '')}".strip()
        player_rows.append([
            rec.get('gameId'),
            rec.get('teamId'),
            rec.get('teamTricode'),
            rec.get('personId'),
            full_name or rec.get('nameI', ''),
            rec.get('minutes', '') or '',
            rec.get('offensiveRating', 0.0) or 0.0,
            rec.get('defensiveRating', 0.0) or 0.0,
            rec.get('netRating', 0.0) or 0.0,
            rec.get('assistPercentage', 0.0) or 0.0,
            rec.get('assistToTurnover', 0.0) or 0.0,
            rec.get('assistRatio', 0.0) or 0.0,
            rec.get('offensiveReboundPercentage', 0.0) or 0.0,
            rec.get('defensiveReboundPercentage', 0.0) or 0.0,
            rec.get('reboundPercentage', 0.0) or 0.0,
            round((rec.get('turnoverRatio', 0.0) or 0.0) / 100.0, 4),
            rec.get('effectiveFieldGoalPercentage', 0.0) or 0.0,
            rec.get('trueShootingPercentage', 0.0) or 0.0,
            rec.get('usagePercentage', 0.0) or 0.0,
            rec.get('pace', 0.0) or 0.0,
            rec.get('PIE', 0.0) or 0.0,
        ])

    team_headers = [
        'GAME_ID', 'TEAM_ID', 'TEAM_ABBREVIATION', 'OFF_RATING', 'DEF_RATING',
        'NET_RATING', 'AST_PCT', 'AST_TO', 'OREB_PCT', 'DREB_PCT', 'REB_PCT',
        'TM_TOV_PCT', 'EFG_PCT', 'TS_PCT', 'PACE', 'PIE',
    ]
    team_rows = []
    for rec in team_df.to_dict('records'):
        team_rows.append([
            rec.get('gameId'),
            rec.get('teamId'),
            rec.get('teamTricode'),
            rec.get('offensiveRating', 0.0) or 0.0,
            rec.get('defensiveRating', 0.0) or 0.0,
            rec.get('netRating', 0.0) or 0.0,
            rec.get('assistPercentage', 0.0) or 0.0,
            rec.get('assistToTurnover', 0.0) or 0.0,
            rec.get('offensiveReboundPercentage', 0.0) or 0.0,
            rec.get('defensiveReboundPercentage', 0.0) or 0.0,
            rec.get('reboundPercentage', 0.0) or 0.0,
            round((rec.get('turnoverRatio', 0.0) or 0.0) / 100.0, 4),
            rec.get('effectiveFieldGoalPercentage', 0.0) or 0.0,
            rec.get('trueShootingPercentage', 0.0) or 0.0,
            rec.get('pace', 0.0) or 0.0,
            rec.get('PIE', 0.0) or 0.0,
        ])

    return {
        'resultSets': [
            {'name': 'PlayerStats', 'headers': player_headers, 'rowSet': player_rows},
            {'name': 'TeamStats', 'headers': team_headers, 'rowSet': team_rows},
        ]
    }


def fetch_traditional_boxscore(game_id: str) -> Dict:
    """Fetch traditional boxscore data for a game using BoxScoreTraditionalV3"""
    logger.info(f"Fetching traditional boxscore (V3) for game {game_id}")

    try:
        time.sleep(0.6)

        def _call():
            boxscore = boxscoretraditionalv3.BoxScoreTraditionalV3(game_id=game_id, timeout=30)
            dfs = boxscore.get_data_frames()
            # BoxScoreTraditionalV3 returns [PlayerStats, TeamStarterBenchStats, TeamStats]
            return _v3_traditional_to_result_sets(dfs[0], dfs[2])

        return _retry_call(_call, f"BoxScoreTraditionalV3({game_id})")

    except Exception as e:
        logger.error(f"Error fetching traditional boxscore for game {game_id}: {e}")
        raise


def fetch_advanced_boxscore(game_id: str) -> Dict:
    """Fetch advanced boxscore data for a game using BoxScoreAdvancedV3"""
    logger.info(f"Fetching advanced boxscore (V3) for game {game_id}")

    try:
        time.sleep(0.6)

        def _call():
            boxscore = boxscoreadvancedv3.BoxScoreAdvancedV3(game_id=game_id, timeout=30)
            dfs = boxscore.get_data_frames()
            # BoxScoreAdvancedV3 returns [PlayerStats, TeamStats]
            return _v3_advanced_to_result_sets(dfs[0], dfs[1])

        return _retry_call(_call, f"BoxScoreAdvancedV3({game_id})")

    except Exception as e:
        logger.error(f"Error fetching advanced boxscore for game {game_id}: {e}")
        raise


def parse_minutes_to_decimal(min_str: str) -> float:
    """Convert minutes from 'MM:SS' format to decimal"""
    if not isinstance(min_str, str):
        return 0.0
    if ':' in min_str:
        try:
            minutes, seconds = min_str.split(':')
            return int(minutes) + int(seconds) / 60.0
        except (ValueError, IndexError):
            return 0.0
    return 0.0
