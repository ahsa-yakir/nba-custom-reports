/**
 * Prompt Executor for the NBA Prompt Engine.
 * Executes parsed Prompt Plans against PostgreSQL for:
 *  - player_comparison (career span OR 2026-27 4-category comparison)
 *  - team_comparison   (4-category side-by-side team comparison)
 *  - player_spotlight  (career progression OR 2026-27 4-category spotlight + game log)
 *  - report_query      (full 4-category unified report builder execution)
 */

const { query } = require('../../config/database');
const {
  buildReportQuery,
  executeQuery,
  validateFilters,
  validateOrganizer,
  analyzeFilterTypes,
  getRecommendedViewType,
  getActiveColumns
} = require('../queryBuilder');
const { getOrganizerDescription } = require('../organizerBuilder');
const { getAvailableFilterTypes } = require('../filterValidation');

const round = (val, decimals = 1) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const f = Math.pow(10, decimals);
  return Math.round(Number(val) * f) / f;
};

/**
 * Deduplicate multi-team seasons: if a player has a 'TOT' row for a season_id,
 * keep only 'TOT'; otherwise keep the single row for that season_id.
 */
const deduplicateSeasons = (rows) => {
  const bySeason = new Map();
  for (const r of rows) {
    const existing = bySeason.get(r.season_id);
    if (!existing) {
      bySeason.set(r.season_id, r);
    } else if (r.team_abbreviation === 'TOT') {
      bySeason.set(r.season_id, r);
    } else if (existing.team_abbreviation !== 'TOT' && (r.games_played || 0) > (existing.games_played || 0)) {
      bySeason.set(r.season_id, r);
    }
  }
  return Array.from(bySeason.values()).sort((a, b) => a.season_id.localeCompare(b.season_id));
};

const formatSeasonRow = (r, yearIndex) => {
  const gp = parseInt(r.games_played, 10) || 0;
  const perGame = (total) => (gp > 0 ? round(Number(total || 0) / gp, 1) : 0);
  const pct = (made, att, fallback) => {
    const a = Number(att || 0);
    if (a > 0) return round((Number(made || 0) / a) * 100, 1);
    return fallback !== null && fallback !== undefined ? round(Number(fallback) * 100, 1) : 0;
  };
  return {
    yearNumber: yearIndex + 1,
    season_id: r.season_id,
    team: r.team_abbreviation || '—',
    age: r.player_age ? Math.round(Number(r.player_age)) : null,
    gp,
    gs: parseInt(r.games_started, 10) || 0,
    mpg: perGame(r.minutes_played),
    ppg: perGame(r.points),
    rpg: perGame(r.total_rebounds),
    apg: perGame(r.assists),
    spg: perGame(r.steals),
    bpg: perGame(r.blocks),
    tov: perGame(r.turnovers),
    fg_pct: pct(r.field_goals_made, r.field_goals_attempted, r.field_goal_percentage),
    tp_pct: pct(r.three_pointers_made, r.three_pointers_attempted, r.three_point_percentage),
    ft_pct: pct(r.free_throws_made, r.free_throws_attempted, r.free_throw_percentage),
    total_points: parseInt(r.points, 10) || 0,
    raw: r
  };
};

const computeSpanSummary = (rawSeasons) => {
  if (!rawSeasons || rawSeasons.length === 0) {
    return {
      seasons_count: 0, gp: 0, mpg: 0, ppg: 0, rpg: 0, apg: 0, spg: 0, bpg: 0, tov: 0,
      fg_pct: 0, tp_pct: 0, ft_pct: 0, total_points: 0
    };
  }
  const sum = (field) => rawSeasons.reduce((acc, r) => acc + Number(r[field] || 0), 0);
  const gp = sum('games_played');
  const fgm = sum('field_goals_made');
  const fga = sum('field_goals_attempted');
  const tpm = sum('three_pointers_made');
  const tpa = sum('three_pointers_attempted');
  const ftm = sum('free_throws_made');
  const fta = sum('free_throws_attempted');
  const pts = sum('points');

  return {
    seasons_count: rawSeasons.length,
    season_range: `${rawSeasons[0].season_id} – ${rawSeasons[rawSeasons.length - 1].season_id}`,
    gp,
    mpg: gp > 0 ? round(sum('minutes_played') / gp, 1) : 0,
    ppg: gp > 0 ? round(pts / gp, 1) : 0,
    rpg: gp > 0 ? round(sum('total_rebounds') / gp, 1) : 0,
    apg: gp > 0 ? round(sum('assists') / gp, 1) : 0,
    spg: gp > 0 ? round(sum('steals') / gp, 1) : 0,
    bpg: gp > 0 ? round(sum('blocks') / gp, 1) : 0,
    tov: gp > 0 ? round(sum('turnovers') / gp, 1) : 0,
    fg_pct: fga > 0 ? round((fgm / fga) * 100, 1) : 0,
    tp_pct: tpa > 0 ? round((tpm / tpa) * 100, 1) : 0,
    ft_pct: fta > 0 ? round((ftm / fta) * 100, 1) : 0,
    total_points: Math.round(pts)
  };
};

const fetchPlayerCurrentSeasonStats = async (playerIds, organizer) => {
  // Fetch full 4-category unified stats for specific player IDs
  const { subquery: orgSub } = require('../organizerBuilder').buildOrganizerSubquery(
    organizer || { type: 'all_games' },
    'Players'
  );
  const res = await query(
    `
    SELECT
      p.id as player_id,
      p.name,
      t.team_code as team,
      p.age,
      p.position,
      COUNT(DISTINCT scoped_games.game_id) as games_played,
      ROUND(AVG(pgs.minutes_played), 1) as mpg,
      ROUND(AVG(pgs.points), 1) as ppg,
      ROUND(AVG(pgs.total_rebounds), 1) as rpg,
      ROUND(AVG(pgs.assists), 1) as apg,
      ROUND(AVG(pgs.steals), 1) as spg,
      ROUND(AVG(pgs.blocks), 1) as bpg,
      ROUND(AVG(pgs.turnovers), 1) as tov,
      COALESCE(ROUND(SUM(pgs.field_goals_made) * 100.0 / NULLIF(SUM(pgs.field_goals_attempted), 0), 1), 0) as fg_pct,
      COALESCE(ROUND(SUM(pgs.three_pointers_made) * 100.0 / NULLIF(SUM(pgs.three_pointers_attempted), 0), 1), 0) as tp_pct,
      COALESCE(ROUND(SUM(pgs.free_throws_made) * 100.0 / NULLIF(SUM(pgs.free_throws_attempted), 0), 1), 0) as ft_pct,
      ROUND(AVG(pas.true_shooting_percentage * 100), 1) as ts_pct,
      ROUND(AVG(pas.usage_percentage * 100), 1) as usg_pct,
      ROUND(AVG(pas.net_rating), 1) as net_rating,
      ROUND(AVG(pas.offensive_rating), 1) as ortg,
      ROUND(AVG(pas.defensive_rating), 1) as drtg,
      ROUND(AVG(phms.points_paint), 1) as paint_pts,
      ROUND(AVG(phms.deflections), 1) as deflections,
      ROUND(AVG(phms.contested_shots), 1) as contested_shots,
      ROUND(AVG(phms.touches), 1) as touches,
      ROUND(AVG(phms.pct_fga_3pt * 100), 1) as pct_fga_3pt,
      ROUND(AVG(phms.pct_uast_fgm * 100), 1) as pct_uast_fgm,
      ROUND(AVG(phms.fta_rate), 3) as fta_rate,
      ROUND(AVG(phms.opp_efg_pct * 100), 1) as opp_efg_pct
    FROM players p
    JOIN teams t ON p.team_id = t.id
    JOIN (${orgSub}) scoped_games ON p.id = scoped_games.entity_id
    JOIN player_game_stats pgs ON p.id = pgs.player_id AND pgs.game_id = scoped_games.game_id
    LEFT JOIN player_advanced_stats pas ON p.id = pas.player_id AND pas.game_id = scoped_games.game_id
    LEFT JOIN player_hustle_misc_stats phms ON p.id = phms.player_id AND phms.game_id = scoped_games.game_id
    WHERE p.id = ANY($1)
    GROUP BY p.id, p.name, t.team_code, p.age, p.position
    `,
    [playerIds]
  );
  return res.rows;
};

const executePlayerComparison = async (plan) => {
  const playerIds = plan.players.map((p) => p.id);
  const scope = plan.scope;

  if (scope.mode === 'current_season') {
    const rows = await fetchPlayerCurrentSeasonStats(playerIds, plan.organizer);
    const byId = new Map(rows.map((r) => [r.player_id, r]));
    const players = plan.players.map((p) => {
      const s = byId.get(p.id) || {};
      return {
        id: p.id,
        name: p.name,
        team: s.team || p.team_code || '—',
        position: s.position || p.position || '—',
        age: s.age || p.age,
        summary: {
          gp: parseInt(s.games_played, 10) || 0,
          mpg: Number(s.mpg) || 0,
          ppg: Number(s.ppg) || 0,
          rpg: Number(s.rpg) || 0,
          apg: Number(s.apg) || 0,
          spg: Number(s.spg) || 0,
          bpg: Number(s.bpg) || 0,
          tov: Number(s.tov) || 0,
          fg_pct: Number(s.fg_pct) || 0,
          tp_pct: Number(s.tp_pct) || 0,
          ft_pct: Number(s.ft_pct) || 0,
          ts_pct: Number(s.ts_pct) || 0,
          usg_pct: Number(s.usg_pct) || 0,
          net_rating: Number(s.net_rating) || 0,
          paint_pts: Number(s.paint_pts) || 0,
          deflections: Number(s.deflections) || 0,
          pct_uast_fgm: Number(s.pct_uast_fgm) || 0,
          fta_rate: Number(s.fta_rate) || 0
        },
        seasons: []
      };
    });

    const comparisonMetrics = [
      { key: 'ppg', label: 'PPG', format: 'dec1' },
      { key: 'rpg', label: 'RPG', format: 'dec1' },
      { key: 'apg', label: 'APG', format: 'dec1' },
      { key: 'spg', label: 'SPG', format: 'dec1' },
      { key: 'bpg', label: 'BPG', format: 'dec1' },
      { key: 'fg_pct', label: 'FG%', format: 'pct' },
      { key: 'tp_pct', label: '3P%', format: 'pct' },
      { key: 'ts_pct', label: 'TS%', format: 'pct' },
      { key: 'usg_pct', label: 'USG%', format: 'pct' },
      { key: 'net_rating', label: 'Net Rating', format: 'dec1' },
      { key: 'paint_pts', label: 'Paint PTS', format: 'dec1' },
      { key: 'deflections', label: 'Deflections', format: 'dec1' },
      { key: 'pct_uast_fgm', label: '%UAST FGM', format: 'pct' },
      { key: 'fta_rate', label: 'FTA Rate', format: 'dec3' }
    ];

    return {
      type: 'player_comparison',
      mode: 'current_season',
      title: plan.title,
      scope,
      organizerDescription: getOrganizerDescription(plan.organizer || { type: 'all_games' }),
      interpretation: plan.interpretation,
      players,
      comparisonMetrics,
      chartData: []
    };
  }

  // Career comparison (regular or playoffs, all seasons / first N / last N)
  const table = scope.seasonType === 'playoffs' ? 'player_season_totals_playoffs' : 'player_season_totals_regular';
  const seasonRes = await query(
    `SELECT * FROM ${table} WHERE player_id = ANY($1) ORDER BY player_id, season_id ASC`,
    [playerIds]
  );

  const grouped = new Map();
  playerIds.forEach((id) => grouped.set(id, []));
  for (const row of seasonRes.rows) {
    if (grouped.has(row.player_id)) {
      grouped.get(row.player_id).push(row);
    }
  }

  let maxYears = 0;
  const players = plan.players.map((p) => {
    let deduped = deduplicateSeasons(grouped.get(p.id) || []);
    if (scope.mode === 'first_n' && scope.count) {
      deduped = deduped.slice(0, scope.count);
    } else if (scope.mode === 'last_n' && scope.count) {
      deduped = deduped.slice(-scope.count);
    }
    if (deduped.length > maxYears) maxYears = deduped.length;

    const formattedSeasons = deduped.map((r, idx) => formatSeasonRow(r, idx));
    const summary = computeSpanSummary(deduped);

    return {
      id: p.id,
      name: p.name,
      team: p.team_code || '—',
      position: p.position || '—',
      age: p.age,
      summary,
      seasons: formattedSeasons
    };
  });

  // Build Year 1..Year N aligned chartData for Recharts
  const chartData = [];
  for (let i = 0; i < maxYears; i++) {
    const point = { year: `Year ${i + 1}`, yearIndex: i + 1 };
    players.forEach((p) => {
      const s = p.seasons[i];
      if (s) {
        point[`${p.id}_ppg`] = s.ppg;
        point[`${p.id}_rpg`] = s.rpg;
        point[`${p.id}_apg`] = s.apg;
        point[`${p.id}_spg`] = s.spg;
        point[`${p.id}_bpg`] = s.bpg;
        point[`${p.id}_mpg`] = s.mpg;
        point[`${p.id}_fg_pct`] = s.fg_pct;
        point[`${p.id}_tp_pct`] = s.tp_pct;
        point[`${p.id}_ft_pct`] = s.ft_pct;
        point[`${p.id}_season`] = s.season_id;
      }
    });
    chartData.push(point);
  }

  const comparisonMetrics = [
    { key: 'gp', label: 'Games Played', format: 'int' },
    { key: 'mpg', label: 'MPG', format: 'dec1' },
    { key: 'ppg', label: 'PPG', format: 'dec1' },
    { key: 'rpg', label: 'RPG', format: 'dec1' },
    { key: 'apg', label: 'APG', format: 'dec1' },
    { key: 'spg', label: 'SPG', format: 'dec1' },
    { key: 'bpg', label: 'BPG', format: 'dec1' },
    { key: 'tov', label: 'TOV', format: 'dec1', lowerBetter: true },
    { key: 'fg_pct', label: 'FG%', format: 'pct' },
    { key: 'tp_pct', label: '3P%', format: 'pct' },
    { key: 'ft_pct', label: 'FT%', format: 'pct' },
    { key: 'total_points', label: 'Total PTS', format: 'int' }
  ];

  return {
    type: 'player_comparison',
    mode: 'career',
    title: plan.title,
    scope,
    interpretation: plan.interpretation,
    players,
    comparisonMetrics,
    chartData
  };
};

const executeTeamComparison = async (plan) => {
  const teamCodes = plan.teams.map((t) => t.team_code);
  const organizer = plan.organizer || { type: 'all_games' };
  const { subquery: orgSub } = require('../organizerBuilder').buildOrganizerSubquery(organizer, 'Teams');

  const res = await query(
    `
    SELECT
      t.team_code as team,
      COUNT(DISTINCT scoped_games.game_id) as games_played,
      SUM(CASE WHEN tgs.win = TRUE THEN 1 ELSE 0 END) as wins,
      SUM(CASE WHEN tgs.win = FALSE THEN 1 ELSE 0 END) as losses,
      ROUND(SUM(CASE WHEN tgs.win = TRUE THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0), 1) as win_pct,
      ROUND(AVG(tgs.points), 1) as pts,
      COALESCE(ROUND(SUM(tgs.field_goals_made) * 100.0 / NULLIF(SUM(tgs.field_goals_attempted), 0), 1), 0) as fg_pct,
      COALESCE(ROUND(SUM(tgs.three_pointers_made) * 100.0 / NULLIF(SUM(tgs.three_pointers_attempted), 0), 1), 0) as tp_pct,
      ROUND(AVG(tgs.total_rebounds), 1) as reb,
      ROUND(AVG(tgs.assists), 1) as ast,
      ROUND(AVG(tgs.steals), 1) as stl,
      ROUND(AVG(tgs.blocks), 1) as blk,
      ROUND(AVG(tas.offensive_rating), 1) as offensive_rating,
      ROUND(AVG(tas.defensive_rating), 1) as defensive_rating,
      ROUND(AVG(tas.net_rating), 1) as net_rating,
      ROUND(AVG(tas.true_shooting_percentage * 100), 1) as true_shooting_percentage,
      ROUND(AVG(tas.effective_field_goal_percentage * 100), 1) as effective_field_goal_percentage,
      ROUND(AVG(tas.pace), 1) as pace,
      ROUND(AVG(thms.points_paint), 1) as points_paint,
      ROUND(AVG(thms.opp_points_paint), 1) as opp_points_paint,
      ROUND(AVG(thms.points_fast_break), 1) as points_fast_break,
      ROUND(AVG(thms.deflections), 1) as deflections,
      ROUND(AVG(thms.pct_fga_3pt * 100), 1) as pct_fga_3pt,
      ROUND(AVG(thms.fta_rate), 3) as fta_rate,
      ROUND(AVG(thms.opp_efg_pct * 100), 1) as opp_efg_pct,
      ROUND(AVG(thms.opp_tov_pct * 100), 1) as opp_tov_pct
    FROM teams t
    JOIN (${orgSub}) scoped_games ON t.id = scoped_games.entity_id
    JOIN team_game_stats tgs ON t.id = tgs.team_id AND tgs.game_id = scoped_games.game_id
    LEFT JOIN team_advanced_stats tas ON t.id = tas.team_id AND tas.game_id = scoped_games.game_id
    LEFT JOIN team_hustle_misc_stats thms ON t.id = thms.team_id AND thms.game_id = scoped_games.game_id
    WHERE t.team_code = ANY($1)
    GROUP BY t.id, t.team_code
    `,
    [teamCodes]
  );

  const byCode = new Map(res.rows.map((r) => [r.team, r]));
  const teams = plan.teams.map((t) => ({
    team_code: t.team_code,
    team_name: t.team_name,
    stats: byCode.get(t.team_code) || {}
  }));

  const categories = [
    {
      name: 'Traditional',
      metrics: [
        { key: 'win_pct', label: 'Win %', format: 'pct' },
        { key: 'pts', label: 'PPG', format: 'dec1' },
        { key: 'fg_pct', label: 'FG%', format: 'pct' },
        { key: 'tp_pct', label: '3P%', format: 'pct' },
        { key: 'reb', label: 'REB', format: 'dec1' },
        { key: 'ast', label: 'AST', format: 'dec1' },
        { key: 'stl', label: 'STL', format: 'dec1' },
        { key: 'blk', label: 'BLK', format: 'dec1' }
      ]
    },
    {
      name: 'Advanced',
      metrics: [
        { key: 'offensive_rating', label: 'ORTG', format: 'dec1' },
        { key: 'defensive_rating', label: 'DRTG', format: 'dec1', lowerBetter: true },
        { key: 'net_rating', label: 'Net Rating', format: 'dec1' },
        { key: 'true_shooting_percentage', label: 'TS%', format: 'pct' },
        { key: 'effective_field_goal_percentage', label: 'eFG%', format: 'pct' },
        { key: 'pace', label: 'Pace', format: 'dec1' }
      ]
    },
    {
      name: 'Hustle, Scoring & Four Factors',
      metrics: [
        { key: 'points_paint', label: 'Paint PTS', format: 'dec1' },
        { key: 'opp_points_paint', label: 'Opp Paint PTS', format: 'dec1', lowerBetter: true },
        { key: 'points_fast_break', label: 'Fast Break PTS', format: 'dec1' },
        { key: 'deflections', label: 'Deflections', format: 'dec1' },
        { key: 'pct_fga_3pt', label: '%FGA 3PT', format: 'pct' },
        { key: 'fta_rate', label: 'FTA Rate', format: 'dec3' },
        { key: 'opp_efg_pct', label: 'Opp eFG%', format: 'pct', lowerBetter: true },
        { key: 'opp_tov_pct', label: 'Opp TOV%', format: 'pct' }
      ]
    }
  ];

  return {
    type: 'team_comparison',
    title: plan.title,
    organizerDescription: getOrganizerDescription(organizer),
    interpretation: plan.interpretation,
    teams,
    categories
  };
};

const executePlayerSpotlight = async (plan) => {
  const player = plan.player;
  const scope = plan.scope;
  const organizer = plan.organizer || { type: 'all_games' };

  const [currentStatsRows, careerRes, recentGamesRes] = await Promise.all([
    fetchPlayerCurrentSeasonStats([player.id], organizer),
    query(
      `SELECT * FROM ${scope.seasonType === 'playoffs' ? 'player_season_totals_playoffs' : 'player_season_totals_regular'}
       WHERE player_id = $1 ORDER BY season_id ASC`,
      [player.id]
    ),
    query(
      `SELECT g.game_date, opp.team_code as opponent,
              pgs.minutes_played as mins, pgs.points as pts, pgs.total_rebounds as reb,
              pgs.assists as ast, pgs.steals as stl, pgs.blocks as blk,
              pgs.field_goals_made as fgm, pgs.field_goals_attempted as fga,
              pgs.three_pointers_made as tpm, pgs.three_pointers_attempted as tpa,
              ROUND(pas.true_shooting_percentage * 100, 1) as ts_pct,
              phms.points_paint as paint_pts, phms.deflections
       FROM player_game_stats pgs
       JOIN games g ON pgs.game_id = g.id
       JOIN teams opp ON opp.id = CASE WHEN g.home_team_id = pgs.team_id THEN g.away_team_id ELSE g.home_team_id END
       LEFT JOIN player_advanced_stats pas ON pas.player_id = pgs.player_id AND pas.game_id = pgs.game_id
       LEFT JOIN player_hustle_misc_stats phms ON phms.player_id = pgs.player_id AND phms.game_id = pgs.game_id
       WHERE pgs.player_id = $1
       ORDER BY g.game_date DESC
       LIMIT $2`,
      [player.id, organizer.type === 'last_games' && organizer.value ? organizer.value : 10]
    )
  ]);

  let deduped = deduplicateSeasons(careerRes.rows);
  if (scope.mode === 'first_n' && scope.count) deduped = deduped.slice(0, scope.count);
  if (scope.mode === 'last_n' && scope.count) deduped = deduped.slice(-scope.count);

  return {
    type: 'player_spotlight',
    title: plan.title,
    scope,
    organizerDescription: getOrganizerDescription(organizer),
    interpretation: plan.interpretation,
    player: {
      id: player.id,
      name: player.name,
      team: currentStatsRows[0]?.team || player.team_code || '—',
      position: currentStatsRows[0]?.position || player.position || '—',
      age: currentStatsRows[0]?.age || player.age
    },
    currentSeason: currentStatsRows[0] || null,
    careerSummary: computeSpanSummary(deduped),
    seasons: deduped.map((r, idx) => formatSeasonRow(r, idx)),
    recentGames: recentGamesRes.rows
  };
};

const executeReportQuery = async (plan) => {
  const { measure, filters, organizer, sortConfig, limit } = plan;
  const normalizedOrganizer = organizer || { type: 'all_games' };

  const filterErrors = validateFilters(filters, measure);
  if (filterErrors.length > 0) {
    throw new Error(`Generated filter validation failed: ${filterErrors.join('; ')}`);
  }
  const orgErrors = validateOrganizer(normalizedOrganizer);
  if (orgErrors.length > 0) {
    throw new Error(`Organizer validation failed: ${orgErrors.join('; ')}`);
  }

  const filterAnalysis = analyzeFilterTypes(filters);
  const recommendedViewType = getRecommendedViewType(filters);
  const activeColumns = getActiveColumns(filters, measure);

  // If sortConfig.column is an advanced/hustle/scoring column, force unified query so buildReportQuery
  // joins advanced/hustle tables instead of falling back to PTS/Wins DESC
  const availableTypes = getAvailableFilterTypes(measure);
  const sortCol = sortConfig?.column;
  const sortIsAdvanced = Boolean(sortCol && availableTypes.advanced.includes(sortCol));
  const sortIsHustle = Boolean(sortCol && availableTypes.hustle.includes(sortCol));
  const effectiveViewType = (sortIsAdvanced || sortIsHustle) && recommendedViewType !== 'unified'
    ? 'unified'
    : recommendedViewType;

  const queryResult = buildReportQuery(
    measure,
    filters,
    normalizedOrganizer,
    sortConfig,
    limit || 25,
    effectiveViewType
  );
  const result = await executeQuery(queryResult.sql, queryResult.params);

  const isUnified = queryResult.isUnified;
  const isAdvanced = queryResult.isAdvanced;
  const hasHustleData = isUnified && result.rows.some((r) => parseInt(r.hustle_games_available, 10) > 0);

  let finalViewType = recommendedViewType;
  if (
    isUnified &&
    (filterAnalysis.isMixed ||
      (sortIsAdvanced && filterAnalysis.hasTraditional) ||
      (sortIsHustle && (filterAnalysis.hasTraditional || filterAnalysis.hasAdvanced)))
  ) {
    finalViewType = 'custom';
  } else if (isUnified && (filterAnalysis.hasHustle || sortIsHustle) && !filterAnalysis.hasAdvanced && !filterAnalysis.hasTraditional) {
    finalViewType = 'hustle';
  } else if ((isAdvanced || sortIsAdvanced) && finalViewType === 'traditional') {
    finalViewType = 'advanced';
  }

  const reportResponse = {
    success: true,
    measure,
    filters,
    organizer: normalizedOrganizer,
    organizerDescription: queryResult.organizerDescription,
    sortConfig: queryResult.normalizedSort,
    viewType: finalViewType,
    queryMetadata: {
      isUnified,
      isAdvanced,
      queryType: isUnified ? 'unified' : (isAdvanced ? 'advanced' : 'traditional'),
      filterAnalysis,
      recommendedViewType,
      activeColumns,
      autoSwitched: true,
      hasAdvancedData: isUnified || isAdvanced,
      hasHustleData,
      hasTraditionalData: true,
      organizerApplied: normalizedOrganizer.type !== 'all_games',
      queryApproach: 'organizer_first',
      aggregationLevel: 'post_organizer'
    },
    count: result.rows.length,
    results: result.rows,
    availableViews: {
      traditional: true,
      advanced: isUnified || isAdvanced,
      hustle: isUnified,
      scoring: isUnified,
      custom: true
    }
  };

  return {
    type: 'report_query',
    title: plan.title,
    interpretation: plan.interpretation,
    reportConfig: {
      name: plan.title,
      measure,
      filters,
      organizer: normalizedOrganizer,
      sortConfig: queryResult.normalizedSort,
      viewType: finalViewType
    },
    reportResponse
  };
};

const executePromptPlan = async (plan) => {
  switch (plan.intent) {
    case 'unrecognized':
      throw new Error(plan.error || 'Unrecognized prompt');
    case 'player_comparison':
      return executePlayerComparison(plan);
    case 'team_comparison':
      return executeTeamComparison(plan);
    case 'player_spotlight':
      return executePlayerSpotlight(plan);
    case 'report_query':
    default:
      return executeReportQuery(plan);
  }
};

module.exports = {
  executePromptPlan,
  deduplicateSeasons,
  computeSpanSummary
};
