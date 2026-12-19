/**
 * Player career data controller
 * Powers Career Overview, Head-to-Head Comparison, Dominance & Ranks,
 * 2026-27 Game Log, and Contextual Splits & Form.
 */

let query;
try {
  const db = require('../config/database');
  query = db.query;
} catch (error) {
  console.error('Database connection failed:', error.message);
  query = async () => {
    throw new Error('Database not connected');
  };
}

const safeNum = (val, fallback = 0) => {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
};

const safeInt = (val, fallback = 0) => {
  const n = parseInt(val, 10);
  return Number.isFinite(n) ? n : fallback;
};

const computeTsPct = (pts, fga, fta) => {
  const denom = 2 * (fga + 0.44 * fta);
  if (denom <= 0) return 0;
  return (pts / denom) * 100;
};

const computePeakBadges = (regRankings = []) => {
  if (!regRankings.length) return [];

  const categories = [
    { key: 'points_rank', label: 'PPG', title: 'Scorer' },
    { key: 'total_rebounds_rank', label: 'RPG', title: 'Rebounder' },
    { key: 'assists_rank', label: 'APG', title: 'Playmaker' },
    { key: 'steals_rank', label: 'SPG', title: 'Steals' },
    { key: 'blocks_rank', label: 'BPG', title: 'Blocks' },
    { key: 'three_pointers_made_rank', label: '3PM', title: '3PT Maker' }
  ];

  const badges = [];

  for (const cat of categories) {
    let bestRank = Infinity;
    let bestSeason = null;
    let top10Count = 0;

    for (const row of regRankings) {
      const rank = safeInt(row[cat.key], 0);
      if (rank > 0) {
        if (rank < bestRank) {
          bestRank = rank;
          bestSeason = row.season_id;
        }
        if (rank <= 10) {
          top10Count += 1;
        }
      }
    }

    if (bestRank <= 25) {
      badges.push({
        stat: cat.label,
        peak_rank: bestRank,
        peak_season: bestSeason,
        top10_seasons: top10Count,
        label: bestRank === 1
          ? `#1 League Leader ${cat.label} (${bestSeason})`
          : `Peak #${bestRank} ${cat.label} (${bestSeason})`,
        tier: bestRank === 1 ? 'gold' : bestRank <= 5 ? 'emerald' : bestRank <= 10 ? 'blue' : 'slate'
      });
    }
  }

  return badges.sort((a, b) => a.peak_rank - b.peak_rank).slice(0, 6);
};

const getPlayerCareerData = async (req, res) => {
  try {
    const { playerId } = req.params;

    if (!playerId) {
      return res.status(400).json({ error: 'Player ID is required' });
    }

    const playerInfoQuery = `
      SELECT 
        p.id, p.name, p.age, p.position, p.years_experience,
        t.team_code, t.team_name, t.city
      FROM players p
      LEFT JOIN teams t ON p.team_id = t.id
      WHERE p.id = $1
    `;

    const careerTotalsQuery = `
      SELECT 
        games_played, points, total_rebounds, assists, steals, blocks,
        minutes_played, field_goals_made, field_goals_attempted,
        three_pointers_made, three_pointers_attempted,
        free_throws_made, free_throws_attempted, turnovers,
        field_goal_percentage, free_throw_percentage, three_point_percentage
      FROM player_career_totals_regular
      WHERE player_id = $1
    `;

    const careerTotalsPlayoffsQuery = `
      SELECT 
        games_played, points, total_rebounds, assists, steals, blocks,
        minutes_played, field_goals_made, field_goals_attempted,
        three_pointers_made, three_pointers_attempted,
        free_throws_made, free_throws_attempted, turnovers,
        field_goal_percentage, free_throw_percentage, three_point_percentage
      FROM player_career_totals_playoffs
      WHERE player_id = $1
    `;

    const seasonStatsQuery = `
      SELECT 
        season_id, team_abbreviation, player_age, games_played, games_started,
        minutes_played, points, total_rebounds, offensive_rebounds, defensive_rebounds,
        assists, steals, blocks, turnovers,
        field_goals_made, field_goals_attempted, field_goal_percentage,
        three_pointers_made, three_pointers_attempted, three_point_percentage,
        free_throws_made, free_throws_attempted, free_throw_percentage
      FROM player_season_totals_regular
      WHERE player_id = $1
      ORDER BY season_id, id
    `;

    const seasonStatsPlayoffsQuery = `
      SELECT 
        season_id, team_abbreviation, player_age, games_played, games_started,
        minutes_played, points, total_rebounds, offensive_rebounds, defensive_rebounds,
        assists, steals, blocks, turnovers,
        field_goals_made, field_goals_attempted, field_goal_percentage,
        three_pointers_made, three_pointers_attempted, three_point_percentage,
        free_throws_made, free_throws_attempted, free_throw_percentage
      FROM player_season_totals_playoffs
      WHERE player_id = $1
      ORDER BY season_id, id
    `;

    // Compute true league rankings per season across all players via window functions
    // (PlayerCareerStats SeasonRankingsRegularSeason returns NULLs for Totals mode)
    const buildRankingsQuery = (tableName) => `
      WITH season_agg AS (
        SELECT
          player_id,
          season_id,
          MAX(team_abbreviation) AS team_abbreviation,
          MAX(player_age) AS player_age,
          SUM(games_played) AS gp,
          CASE WHEN SUM(games_played) > 0 THEN SUM(points)::numeric / SUM(games_played) ELSE 0 END AS ppg,
          CASE WHEN SUM(games_played) > 0 THEN SUM(total_rebounds)::numeric / SUM(games_played) ELSE 0 END AS rpg,
          CASE WHEN SUM(games_played) > 0 THEN SUM(assists)::numeric / SUM(games_played) ELSE 0 END AS apg,
          CASE WHEN SUM(games_played) > 0 THEN SUM(steals)::numeric / SUM(games_played) ELSE 0 END AS spg,
          CASE WHEN SUM(games_played) > 0 THEN SUM(blocks)::numeric / SUM(games_played) ELSE 0 END AS bpg,
          CASE WHEN SUM(games_played) > 0 THEN SUM(three_pointers_made)::numeric / SUM(games_played) ELSE 0 END AS tpm,
          CASE WHEN SUM(field_goals_attempted) > 0 THEN SUM(field_goals_made)::numeric / SUM(field_goals_attempted) ELSE 0 END AS fg_pct,
          CASE WHEN SUM(free_throws_attempted) > 0 THEN SUM(free_throws_made)::numeric / SUM(free_throws_attempted) ELSE 0 END AS ft_pct,
          CASE WHEN SUM(games_played) > 0 THEN SUM(minutes_played)::numeric / SUM(games_played) ELSE 0 END AS mpg
        FROM ${tableName}
        GROUP BY player_id, season_id
        HAVING SUM(games_played) >= 1
      ),
      ranked AS (
        SELECT
          player_id,
          season_id,
          team_abbreviation,
          player_age,
          RANK() OVER (PARTITION BY season_id ORDER BY ppg DESC) AS points_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY rpg DESC) AS total_rebounds_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY apg DESC) AS assists_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY spg DESC) AS steals_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY bpg DESC) AS blocks_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY tpm DESC) AS three_pointers_made_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY fg_pct DESC) AS field_goal_percentage_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY ft_pct DESC) AS free_throw_percentage_rank,
          RANK() OVER (PARTITION BY season_id ORDER BY mpg DESC) AS minutes_played_rank
        FROM season_agg
      )
      SELECT * FROM ranked
      WHERE player_id = $1
      ORDER BY season_id
    `;

    const rankingsRegularQuery = buildRankingsQuery('player_season_totals_regular');
    const rankingsPlayoffsQuery = buildRankingsQuery('player_season_totals_playoffs');

    const currentSeasonAdvancedQuery = `
      SELECT
        COUNT(DISTINCT pgs.game_id) AS games,
        MAX(pgs.points) AS season_high_pts,
        MAX(pgs.total_rebounds) AS season_high_reb,
        MAX(pgs.assists) AS season_high_ast,
        COUNT(*) FILTER (WHERE pgs.points >= 30) AS thirty_plus_games,
        COUNT(*) FILTER (WHERE pgs.points >= 20) AS twenty_plus_games,
        ROUND(AVG(pgs.plus_minus), 1) AS avg_plus_minus,
        ROUND(AVG(pas.offensive_rating), 1) AS offensive_rating,
        ROUND(AVG(pas.defensive_rating), 1) AS defensive_rating,
        ROUND(AVG(pas.net_rating), 1) AS net_rating,
        ROUND(AVG(pas.usage_percentage * 100), 1) AS usage_percentage,
        ROUND(AVG(pas.true_shooting_percentage * 100), 1) AS true_shooting_percentage,
        ROUND(AVG(pas.effective_field_goal_percentage * 100), 1) AS effective_field_goal_percentage,
        ROUND(AVG(pas.assist_percentage * 100), 1) AS assist_percentage,
        ROUND(AVG(pas.turnover_percentage * 100), 1) AS turnover_percentage,
        ROUND(AVG(pas.pie), 3) AS pie,
        ROUND(AVG(pas.pace), 1) AS pace
      FROM player_game_stats pgs
      JOIN games g ON pgs.game_id = g.id
      LEFT JOIN player_advanced_stats pas ON pas.player_id = pgs.player_id AND pas.game_id = pgs.game_id
      WHERE pgs.player_id = $1 AND g.game_type = 'regular'
    `;

    const [
      playerInfo,
      careerTotals,
      careerTotalsPlayoffs,
      seasonStats,
      seasonStatsPlayoffs,
      rankingsRegular,
      rankingsPlayoffs,
      currentSeasonAdv
    ] = await Promise.all([
      query(playerInfoQuery, [playerId]),
      query(careerTotalsQuery, [playerId]),
      query(careerTotalsPlayoffsQuery, [playerId]),
      query(seasonStatsQuery, [playerId]),
      query(seasonStatsPlayoffsQuery, [playerId]),
      query(rankingsRegularQuery, [playerId]),
      query(rankingsPlayoffsQuery, [playerId]),
      query(currentSeasonAdvancedQuery, [playerId])
    ]);

    if (playerInfo.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found', playerId });
    }

    const player = playerInfo.rows[0];

    const processCareerTotals = (totals) => {
      if (totals.length === 0) return null;
      const stats = totals[0];
      const gp = safeInt(stats.games_played);
      const pts = safeInt(stats.points);
      const fga = safeInt(stats.field_goals_attempted);
      const fta = safeInt(stats.free_throws_attempted);
      const ast = safeInt(stats.assists);
      const tov = safeInt(stats.turnovers);
      return {
        games_played: gp,
        total_points: pts,
        total_rebounds: safeInt(stats.total_rebounds),
        total_assists: ast,
        total_steals: safeInt(stats.steals),
        total_blocks: safeInt(stats.blocks),
        total_minutes: safeNum(stats.minutes_played),
        total_turnovers: tov,
        career_fg_pct: safeNum(stats.field_goal_percentage),
        career_ft_pct: safeNum(stats.free_throw_percentage),
        career_3p_pct: safeNum(stats.three_point_percentage),
        ts_pct: computeTsPct(pts, fga, fta).toFixed(1),
        ast_to: tov > 0 ? (ast / tov).toFixed(2) : '0.00',
        ppg: gp > 0 ? (pts / gp).toFixed(1) : '0.0',
        rpg: gp > 0 ? (safeInt(stats.total_rebounds) / gp).toFixed(1) : '0.0',
        apg: gp > 0 ? (ast / gp).toFixed(1) : '0.0',
        spg: gp > 0 ? (safeInt(stats.steals) / gp).toFixed(1) : '0.0',
        bpg: gp > 0 ? (safeInt(stats.blocks) / gp).toFixed(1) : '0.0',
        mpg: gp > 0 ? (safeNum(stats.minutes_played) / gp).toFixed(1) : '0.0'
      };
    };

    const processSeasonStats = (seasons) => {
      return seasons.map(season => {
        const gp = safeInt(season.games_played);
        const pts = safeInt(season.points);
        const fga = safeInt(season.field_goals_attempted);
        const fta = safeInt(season.free_throws_attempted);
        const ast = safeInt(season.assists);
        const tov = safeInt(season.turnovers);
        return {
          season: season.season_id,
          team: season.team_abbreviation,
          age: safeInt(season.player_age),
          gp,
          gs: safeInt(season.games_started),
          mpg: gp > 0 ? (safeNum(season.minutes_played) / gp).toFixed(1) : '0.0',
          ppg: gp > 0 ? (pts / gp).toFixed(1) : '0.0',
          rpg: gp > 0 ? (safeInt(season.total_rebounds) / gp).toFixed(1) : '0.0',
          apg: gp > 0 ? (ast / gp).toFixed(1) : '0.0',
          spg: gp > 0 ? (safeInt(season.steals) / gp).toFixed(1) : '0.0',
          bpg: gp > 0 ? (safeInt(season.blocks) / gp).toFixed(1) : '0.0',
          tov: gp > 0 ? (tov / gp).toFixed(1) : '0.0',
          fg_pct: (safeNum(season.field_goal_percentage) * 100).toFixed(1),
          three_p_pct: (safeNum(season.three_point_percentage) * 100).toFixed(1),
          ft_pct: (safeNum(season.free_throw_percentage) * 100).toFixed(1),
          ts_pct: computeTsPct(pts, fga, fta).toFixed(1),
          ast_to: tov > 0 ? (ast / tov).toFixed(2) : '0.00',
          // Raw totals for accurate multi-team season rollups in comparison charts
          _totals: {
            pts,
            reb: safeInt(season.total_rebounds),
            ast,
            stl: safeInt(season.steals),
            blk: safeInt(season.blocks),
            tov,
            min: safeNum(season.minutes_played),
            fgm: safeInt(season.field_goals_made),
            fga,
            fg3m: safeInt(season.three_pointers_made),
            fg3a: safeInt(season.three_pointers_attempted),
            ftm: safeInt(season.free_throws_made),
            fta
          }
        };
      });
    };

    const processRankings = (rows) => rows.map(r => ({
      season: r.season_id,
      team: r.team_abbreviation,
      age: safeInt(r.player_age),
      points_rank: r.points_rank ? safeInt(r.points_rank) : null,
      total_rebounds_rank: r.total_rebounds_rank ? safeInt(r.total_rebounds_rank) : null,
      assists_rank: r.assists_rank ? safeInt(r.assists_rank) : null,
      steals_rank: r.steals_rank ? safeInt(r.steals_rank) : null,
      blocks_rank: r.blocks_rank ? safeInt(r.blocks_rank) : null,
      three_pointers_made_rank: r.three_pointers_made_rank ? safeInt(r.three_pointers_made_rank) : null,
      fg_pct_rank: r.field_goal_percentage_rank ? safeInt(r.field_goal_percentage_rank) : null,
      ft_pct_rank: r.free_throw_percentage_rank ? safeInt(r.free_throw_percentage_rank) : null,
      minutes_rank: r.minutes_played_rank ? safeInt(r.minutes_played_rank) : null
    }));

    const advRow = currentSeasonAdv.rows[0];
    const currentSeasonAdvanced = advRow && safeInt(advRow.games) > 0
      ? {
          games: safeInt(advRow.games),
          season_high_pts: safeInt(advRow.season_high_pts),
          season_high_reb: safeInt(advRow.season_high_reb),
          season_high_ast: safeInt(advRow.season_high_ast),
          thirty_plus_games: safeInt(advRow.thirty_plus_games),
          twenty_plus_games: safeInt(advRow.twenty_plus_games),
          avg_plus_minus: safeNum(advRow.avg_plus_minus),
          offensive_rating: advRow.offensive_rating !== null ? safeNum(advRow.offensive_rating) : null,
          defensive_rating: advRow.defensive_rating !== null ? safeNum(advRow.defensive_rating) : null,
          net_rating: advRow.net_rating !== null ? safeNum(advRow.net_rating) : null,
          usage_percentage: advRow.usage_percentage !== null ? safeNum(advRow.usage_percentage) : null,
          true_shooting_percentage: advRow.true_shooting_percentage !== null ? safeNum(advRow.true_shooting_percentage) : null,
          effective_field_goal_percentage: advRow.effective_field_goal_percentage !== null ? safeNum(advRow.effective_field_goal_percentage) : null,
          assist_percentage: advRow.assist_percentage !== null ? safeNum(advRow.assist_percentage) : null,
          turnover_percentage: advRow.turnover_percentage !== null ? safeNum(advRow.turnover_percentage) : null,
          pie: advRow.pie !== null ? safeNum(advRow.pie) : null,
          pace: advRow.pace !== null ? safeNum(advRow.pace) : null
        }
      : null;

    const careerData = {
      success: true,
      player: {
        id: player.id,
        name: player.name,
        age: safeInt(player.age),
        position: player.position || 'N/A',
        experience: safeInt(player.years_experience),
        current_team: {
          code: player.team_code || 'FA',
          name: player.team_name || 'Free Agent',
          city: player.city || ''
        }
      },
      career_stats: {
        regular_season: processCareerTotals(careerTotals.rows),
        playoffs: processCareerTotals(careerTotalsPlayoffs.rows)
      },
      season_stats: {
        regular_season: processSeasonStats(seasonStats.rows),
        playoffs: processSeasonStats(seasonStatsPlayoffs.rows)
      },
      rankings: {
        regular_season: processRankings(rankingsRegular.rows),
        playoffs: processRankings(rankingsPlayoffs.rows),
        peak_badges: computePeakBadges(rankingsRegular.rows)
      },
      current_season_advanced: currentSeasonAdvanced,
      metadata: {
        has_playoff_career_data: careerTotalsPlayoffs.rows.length > 0,
        has_playoff_seasons: seasonStatsPlayoffs.rows.length > 0,
        has_rankings: rankingsRegular.rows.length > 0,
        has_current_season_games: !!currentSeasonAdvanced,
        total_seasons: seasonStats.rows.length,
        total_playoff_seasons: seasonStatsPlayoffs.rows.length
      }
    };

    res.json(careerData);
  } catch (error) {
    console.error('Career data fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch career data',
      message: error.message
    });
  }
};

// Shared helper to fetch a player's 2026-27 regular-season game rows
const fetchPlayerSeasonGames = async (playerId) => {
  const sql = `
    SELECT
      g.id AS game_id,
      TO_CHAR(g.game_date, 'YYYY-MM-DD') AS game_date,
      g.season,
      g.home_team_id,
      g.away_team_id,
      g.home_score,
      g.away_score,
      pgs.team_id,
      pgs.game_type,
      pgs.started,
      pgs.minutes_played,
      pgs.points,
      pgs.field_goals_made,
      pgs.field_goals_attempted,
      pgs.field_goal_percentage,
      pgs.three_pointers_made,
      pgs.three_pointers_attempted,
      pgs.three_point_percentage,
      pgs.free_throws_made,
      pgs.free_throws_attempted,
      pgs.free_throw_percentage,
      pgs.offensive_rebounds,
      pgs.defensive_rebounds,
      pgs.total_rebounds,
      pgs.assists,
      pgs.steals,
      pgs.blocks,
      pgs.turnovers,
      pgs.personal_fouls,
      pgs.plus_minus,
      tgs.win,
      opp.team_code AS opponent_code,
      opp.team_name AS opponent_name,
      opp.conference AS opponent_conference,
      pas.offensive_rating,
      pas.defensive_rating,
      pas.net_rating,
      pas.usage_percentage,
      pas.true_shooting_percentage,
      pas.effective_field_goal_percentage,
      pas.assist_percentage,
      pas.turnover_percentage,
      pas.pie,
      pas.pace
    FROM player_game_stats pgs
    JOIN games g ON pgs.game_id = g.id
    LEFT JOIN team_game_stats tgs ON tgs.game_id = g.id AND tgs.team_id = pgs.team_id
    LEFT JOIN teams opp ON opp.id = CASE
      WHEN pgs.team_id = g.home_team_id THEN g.away_team_id
      ELSE g.home_team_id
    END
    LEFT JOIN player_advanced_stats pas ON pas.player_id = pgs.player_id AND pas.game_id = g.id
    WHERE pgs.player_id = $1 AND g.game_type = 'regular'
    ORDER BY g.game_date ASC, g.id ASC
  `;
  const result = await query(sql, [playerId]);
  return result.rows;
};

const getPlayerGameLog = async (req, res) => {
  try {
    const { playerId } = req.params;
    if (!playerId) {
      return res.status(400).json({ error: 'Player ID is required' });
    }

    const rows = await fetchPlayerSeasonGames(playerId);

    const games = rows.map((row, idx) => {
      const isHome = row.team_id === row.home_team_id || row.game_type === 'Home';
      const teamScore = isHome ? safeInt(row.home_score) : safeInt(row.away_score);
      const oppScore = isHome ? safeInt(row.away_score) : safeInt(row.home_score);
      const pts = safeInt(row.points);
      const reb = safeInt(row.total_rebounds);
      const ast = safeInt(row.assists);
      const stl = safeInt(row.steals);
      const blk = safeInt(row.blocks);
      const doubleCats = [pts, reb, ast, stl, blk].filter(v => v >= 10).length;

      // Days rest since previous game
      let daysRest = null;
      if (idx > 0) {
        const prevDate = new Date(rows[idx - 1].game_date + 'T00:00:00Z');
        const currDate = new Date(row.game_date + 'T00:00:00Z');
        daysRest = Math.max(0, Math.round((currDate - prevDate) / (1000 * 60 * 60 * 24)) - 1);
      }

      return {
        game_id: row.game_id,
        game_number: idx + 1,
        game_date: row.game_date,
        month: row.game_date.slice(0, 7),
        is_home: isHome,
        matchup: `${isHome ? 'vs' : '@'} ${row.opponent_code || 'OPP'}`,
        opponent: row.opponent_code || 'OPP',
        opponent_name: row.opponent_name || '',
        opponent_conference: row.opponent_conference || '',
        win: row.win === true,
        result: `${row.win ? 'W' : 'L'} ${teamScore}-${oppScore}`,
        started: row.started === true,
        days_rest: daysRest,
        is_b2b: daysRest === 0,
        min: Number(safeNum(row.minutes_played).toFixed(1)),
        pts,
        reb,
        ast,
        stl,
        blk,
        tov: safeInt(row.turnovers),
        pf: safeInt(row.personal_fouls),
        plus_minus: Number(safeNum(row.plus_minus).toFixed(1)),
        fgm: safeInt(row.field_goals_made),
        fga: safeInt(row.field_goals_attempted),
        fg_pct: Number((safeNum(row.field_goal_percentage) * 100).toFixed(1)),
        fg3m: safeInt(row.three_pointers_made),
        fg3a: safeInt(row.three_pointers_attempted),
        three_p_pct: Number((safeNum(row.three_point_percentage) * 100).toFixed(1)),
        ftm: safeInt(row.free_throws_made),
        fta: safeInt(row.free_throws_attempted),
        ft_pct: Number((safeNum(row.free_throw_percentage) * 100).toFixed(1)),
        ortg: row.offensive_rating !== null ? Number(safeNum(row.offensive_rating).toFixed(1)) : null,
        drtg: row.defensive_rating !== null ? Number(safeNum(row.defensive_rating).toFixed(1)) : null,
        net_rtg: row.net_rating !== null ? Number(safeNum(row.net_rating).toFixed(1)) : null,
        usg_pct: row.usage_percentage !== null ? Number((safeNum(row.usage_percentage) * 100).toFixed(1)) : null,
        ts_pct: row.true_shooting_percentage !== null ? Number((safeNum(row.true_shooting_percentage) * 100).toFixed(1)) : null,
        efg_pct: row.effective_field_goal_percentage !== null ? Number((safeNum(row.effective_field_goal_percentage) * 100).toFixed(1)) : null,
        ast_pct: row.assist_percentage !== null ? Number((safeNum(row.assist_percentage) * 100).toFixed(1)) : null,
        tov_pct: row.turnover_percentage !== null ? Number((safeNum(row.turnover_percentage) * 100).toFixed(1)) : null,
        pie: row.pie !== null ? Number(safeNum(row.pie).toFixed(3)) : null,
        pace: row.pace !== null ? Number(safeNum(row.pace).toFixed(1)) : null,
        double_double: doubleCats >= 2,
        triple_double: doubleCats >= 3
      };
    });

    // Compute 5-game rolling averages chronologically
    const withRolling = games.map((g, idx) => {
      const slice = games.slice(Math.max(0, idx - 4), idx + 1);
      const avg = (key) => {
        const vals = slice.map(x => x[key]).filter(v => v !== null && v !== undefined);
        if (!vals.length) return null;
        return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
      };
      return {
        ...g,
        rolling_pts: avg('pts'),
        rolling_plus_minus: avg('plus_minus'),
        rolling_ts_pct: avg('ts_pct'),
        rolling_usg_pct: avg('usg_pct'),
        rolling_net_rtg: avg('net_rtg')
      };
    });

    res.json({
      success: true,
      count: withRolling.length,
      games: withRolling
    });
  } catch (error) {
    console.error('Player game log error:', error);
    res.status(500).json({ error: 'Failed to fetch game log', message: error.message });
  }
};

const aggregateSplitBucket = (label, key, filterMeta, rows) => {
  const gp = rows.length;
  if (gp === 0) return null;

  const sum = (fn) => rows.reduce((acc, r) => acc + fn(r), 0);
  const avgNullable = (fn, mult = 1, digits = 1) => {
    const vals = rows.map(fn).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v)));
    if (!vals.length) return null;
    return Number(((vals.reduce((a, b) => a + Number(b), 0) / vals.length) * mult).toFixed(digits));
  };

  const pts = sum(r => safeInt(r.points));
  const reb = sum(r => safeInt(r.total_rebounds));
  const ast = sum(r => safeInt(r.assists));
  const stl = sum(r => safeInt(r.steals));
  const blk = sum(r => safeInt(r.blocks));
  const fgm = sum(r => safeInt(r.field_goals_made));
  const fga = sum(r => safeInt(r.field_goals_attempted));
  const fg3m = sum(r => safeInt(r.three_pointers_made));
  const fg3a = sum(r => safeInt(r.three_pointers_attempted));
  const ftm = sum(r => safeInt(r.free_throws_made));
  const fta = sum(r => safeInt(r.free_throws_attempted));
  const wins = rows.filter(r => r.win === true).length;

  return {
    key,
    label,
    filter: filterMeta,
    gp,
    wins,
    losses: gp - wins,
    mpg: Number((sum(r => safeNum(r.minutes_played)) / gp).toFixed(1)),
    ppg: Number((pts / gp).toFixed(1)),
    rpg: Number((reb / gp).toFixed(1)),
    apg: Number((ast / gp).toFixed(1)),
    spg: Number((stl / gp).toFixed(1)),
    bpg: Number((blk / gp).toFixed(1)),
    fg_pct: fga > 0 ? Number(((fgm / fga) * 100).toFixed(1)) : 0,
    three_p_pct: fg3a > 0 ? Number(((fg3m / fg3a) * 100).toFixed(1)) : 0,
    ft_pct: fta > 0 ? Number(((ftm / fta) * 100).toFixed(1)) : 0,
    ts_pct: Number(computeTsPct(pts, fga, fta).toFixed(1)),
    usg_pct: avgNullable(r => r.usage_percentage, 100, 1),
    ortg: avgNullable(r => r.offensive_rating, 1, 1),
    drtg: avgNullable(r => r.defensive_rating, 1, 1),
    net_rtg: avgNullable(r => r.net_rating, 1, 1),
    plus_minus: Number((sum(r => safeNum(r.plus_minus)) / gp).toFixed(1))
  };
};

const getPlayerSplits = async (req, res) => {
  try {
    const { playerId } = req.params;
    if (!playerId) {
      return res.status(400).json({ error: 'Player ID is required' });
    }

    const rows = await fetchPlayerSeasonGames(playerId);

    // Enrich with days_rest
    const enriched = rows.map((row, idx) => {
      let daysRest = null;
      if (idx > 0) {
        const prevDate = new Date(rows[idx - 1].game_date + 'T00:00:00Z');
        const currDate = new Date(row.game_date + 'T00:00:00Z');
        daysRest = Math.max(0, Math.round((currDate - prevDate) / (1000 * 60 * 60 * 24)) - 1);
      }
      const isHome = row.team_id === row.home_team_id || row.game_type === 'Home';
      return { ...row, _isHome: isHome, _daysRest: daysRest };
    });

    const situational = {
      location: [
        aggregateSplitBucket('Home', 'home', { type: 'home' }, enriched.filter(r => r._isHome)),
        aggregateSplitBucket('Away', 'away', { type: 'away' }, enriched.filter(r => !r._isHome))
      ].filter(Boolean),
      outcome: [
        aggregateSplitBucket('Wins', 'wins', { type: 'wins' }, enriched.filter(r => r.win === true)),
        aggregateSplitBucket('Losses', 'losses', { type: 'losses' }, enriched.filter(r => r.win === false))
      ].filter(Boolean),
      role: [
        aggregateSplitBucket('Starter', 'starter', { type: 'all' }, enriched.filter(r => r.started === true)),
        aggregateSplitBucket('Bench', 'bench', { type: 'all' }, enriched.filter(r => r.started !== true))
      ].filter(Boolean),
      rest: [
        aggregateSplitBucket('Back-to-Back (0d)', 'b2b', { type: 'b2b' }, enriched.filter(r => r._daysRest === 0)),
        aggregateSplitBucket('Rested (1+ days)', 'rested', { type: 'all' }, enriched.filter(r => r._daysRest === null || r._daysRest >= 1))
      ].filter(Boolean),
      conference: [
        aggregateSplitBucket('vs. East', 'east', { type: 'all' }, enriched.filter(r => (r.opponent_conference || '').toLowerCase().startsWith('east'))),
        aggregateSplitBucket('vs. West', 'west', { type: 'all' }, enriched.filter(r => (r.opponent_conference || '').toLowerCase().startsWith('west')))
      ].filter(Boolean)
    };

    // Monthly splits
    const byMonth = new Map();
    enriched.forEach(r => {
      const m = r.game_date.slice(0, 7);
      if (!byMonth.has(m)) byMonth.set(m, []);
      byMonth.get(m).push(r);
    });
    const monthNames = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '10': 'Oct', '11': 'Nov', '12': 'Dec' };
    const monthly = Array.from(byMonth.entries()).map(([ym, list]) => {
      const [y, m] = ym.split('-');
      return aggregateSplitBucket(`${monthNames[m] || m} ${y}`, ym, { type: 'all' }, list);
    }).filter(Boolean);

    // Recent form windows
    const form = [
      enriched.length >= 1 ? aggregateSplitBucket('Last 5 Games', 'l5', { type: 'all' }, enriched.slice(-5)) : null,
      enriched.length >= 6 ? aggregateSplitBucket('Last 10 Games', 'l10', { type: 'all' }, enriched.slice(-10)) : null,
      enriched.length >= 11 ? aggregateSplitBucket('Last 15 Games', 'l15', { type: 'all' }, enriched.slice(-15)) : null,
      aggregateSplitBucket('2026-27 Season', 'season', { type: 'all' }, enriched)
    ].filter(Boolean);

    // Opponent splits
    const byOpp = new Map();
    enriched.forEach(r => {
      const code = r.opponent_code || 'OPP';
      if (!byOpp.has(code)) byOpp.set(code, { name: r.opponent_name || code, conference: r.opponent_conference || '', rows: [] });
      byOpp.get(code).rows.push(r);
    });
    const opponents = Array.from(byOpp.entries())
      .map(([code, info]) => ({
        ...aggregateSplitBucket(code, code, { type: 'opponent', opponent: code }, info.rows),
        opponent_name: info.name,
        conference: info.conference
      }))
      .sort((a, b) => b.ppg - a.ppg);

    res.json({
      success: true,
      total_games: enriched.length,
      situational,
      monthly,
      form,
      opponents
    });
  } catch (error) {
    console.error('Player splits error:', error);
    res.status(500).json({ error: 'Failed to fetch player splits', message: error.message });
  }
};

const getPlayersByName = async (req, res) => {
  try {
    const { name } = req.query;

    if (!name || name.length < 2) {
      return res.status(400).json({
        error: 'Name parameter is required (minimum 2 characters)'
      });
    }

    const searchQuery = `
      SELECT 
        p.id, p.name, t.team_code, t.team_name
      FROM players p
      LEFT JOIN teams t ON p.team_id = t.id
      WHERE LOWER(p.name) LIKE LOWER($1)
      ORDER BY p.name
      LIMIT 10
    `;

    const result = await query(searchQuery, [`%${name}%`]);

    res.json({
      success: true,
      players: result.rows.map(player => ({
        id: player.id,
        name: player.name,
        team_code: player.team_code || 'FA',
        team_name: player.team_name || 'Free Agent'
      }))
    });
  } catch (error) {
    console.error('Player search error:', error);
    res.status(500).json({
      error: 'Failed to search players',
      message: error.message
    });
  }
};

module.exports = {
  getPlayerCareerData,
  getPlayerGameLog,
  getPlayerSplits,
  getPlayersByName
};
