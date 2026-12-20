/**
 * Enhanced data formatting with unified data support and smart view detection
 */
import { getColumnKey, isAdvancedColumn } from './columnManager';

export const formatApiResults = (results, apiResponse) => {
  if (!results || results.length === 0) {
    return [];
  }

  return results.map(item => {
    const baseData = {
      // Preserve player_id from API response
      player_id: item.player_id,  // Add this line
      
      // Always available fields
      name: item.name,
      team: item.team || item.team_code,
      age: parseInt(item.age) || 0,
      games_played: parseInt(item.games_played) || 0,

      // Traditional stats (always populated)
      mins: parseFloat(item.mins) || 0,
      wins: parseInt(item.wins) || 0,
      losses: parseInt(item.losses) || 0,
      win_pct: parseFloat(item.win_pct) || 0,
      pts: parseFloat(item.pts) || 0,
      fgm: parseFloat(item.fgm) || 0,
      fga: parseFloat(item.fga) || 0,
      fg_pct: parseFloat(item.fg_pct) || 0,
      tpm: parseFloat(item.tpm) || 0,
      tpa: parseFloat(item.tpa) || 0,
      tp_pct: parseFloat(item.tp_pct) || 0,
      ftm: parseFloat(item.ftm) || 0,
      fta: parseFloat(item.fta) || 0,
      ft_pct: parseFloat(item.ft_pct) || 0,
      oreb: parseFloat(item.oreb) || 0,
      dreb: parseFloat(item.dreb) || 0,
      reb: parseFloat(item.reb) || 0,
      ast: parseFloat(item.ast) || 0,
      tov: parseFloat(item.tov) || 0,
      stl: parseFloat(item.stl) || 0,
      blk: parseFloat(item.blk) || 0,
      pf: parseFloat(item.pf) || 0,
      plus_minus: parseFloat(item.plus_minus) || 0
    };

    // Advanced stats (may be null/undefined for non-unified queries)
    const numOrNull = (val) => {
      if (val === null || val === undefined || val === '') return null;
      const parsed = parseFloat(val);
      return Number.isNaN(parsed) ? null : parsed;
    };
    baseData.offensive_rating = numOrNull(item.offensive_rating);
    baseData.defensive_rating = numOrNull(item.defensive_rating);
    baseData.net_rating = numOrNull(item.net_rating);
    baseData.usage_percentage = numOrNull(item.usage_percentage);
    baseData.true_shooting_percentage = numOrNull(item.true_shooting_percentage);
    baseData.effective_field_goal_percentage = numOrNull(item.effective_field_goal_percentage);
    baseData.assist_percentage = numOrNull(item.assist_percentage);
    baseData.assist_turnover_ratio = numOrNull(item.assist_turnover_ratio);
    baseData.assist_ratio = numOrNull(item.assist_ratio);
    baseData.offensive_rebound_percentage = numOrNull(item.offensive_rebound_percentage);
    baseData.defensive_rebound_percentage = numOrNull(item.defensive_rebound_percentage);
    baseData.rebound_percentage = numOrNull(item.rebound_percentage);
    baseData.turnover_percentage = numOrNull(item.turnover_percentage);
    baseData.pie = numOrNull(item.pie);
    baseData.pace = numOrNull(item.pace);

    // Hustle, Misc & Tracking stats
    baseData.points_paint = numOrNull(item.points_paint);
    baseData.points_fast_break = numOrNull(item.points_fast_break);
    baseData.points_second_chance = numOrNull(item.points_second_chance);
    baseData.points_off_turnovers = numOrNull(item.points_off_turnovers);
    baseData.opp_points_paint = numOrNull(item.opp_points_paint);
    baseData.opp_points_fast_break = numOrNull(item.opp_points_fast_break);
    baseData.fouls_drawn = numOrNull(item.fouls_drawn);
    baseData.contested_shots = numOrNull(item.contested_shots);
    baseData.deflections = numOrNull(item.deflections);
    baseData.charges_drawn = numOrNull(item.charges_drawn);
    baseData.screen_assists = numOrNull(item.screen_assists);
    baseData.loose_balls_recovered = numOrNull(item.loose_balls_recovered);
    baseData.box_outs = numOrNull(item.box_outs);
    baseData.touches = numOrNull(item.touches);
    baseData.passes = numOrNull(item.passes);
    baseData.distance = numOrNull(item.distance);
    baseData.speed = numOrNull(item.speed);
    baseData.secondary_assists = numOrNull(item.secondary_assists);
    baseData.contested_fg_pct = numOrNull(item.contested_fg_pct);
    baseData.defended_at_rim_fg_pct = numOrNull(item.defended_at_rim_fg_pct);

    // Scoring Breakdown & Four Factors
    baseData.pct_fga_3pt = numOrNull(item.pct_fga_3pt);
    baseData.pct_pts_midrange = numOrNull(item.pct_pts_midrange);
    baseData.pct_pts_3pt = numOrNull(item.pct_pts_3pt);
    baseData.pct_pts_paint = numOrNull(item.pct_pts_paint);
    baseData.pct_pts_fast_break = numOrNull(item.pct_pts_fast_break);
    baseData.pct_pts_ft = numOrNull(item.pct_pts_ft);
    baseData.pct_pts_off_tov = numOrNull(item.pct_pts_off_tov);
    baseData.pct_ast_fgm = numOrNull(item.pct_ast_fgm);
    baseData.pct_uast_fgm = numOrNull(item.pct_uast_fgm);
    baseData.pct_ast_3pm = numOrNull(item.pct_ast_3pm);
    baseData.pct_uast_2pm = numOrNull(item.pct_uast_2pm);
    baseData.fta_rate = numOrNull(item.fta_rate);
    baseData.opp_efg_pct = numOrNull(item.opp_efg_pct);
    baseData.opp_fta_rate = numOrNull(item.opp_fta_rate);
    baseData.opp_tov_pct = numOrNull(item.opp_tov_pct);
    baseData.opp_oreb_pct = numOrNull(item.opp_oreb_pct);

    // Metadata for unified queries
    baseData._advanced_games_available = parseInt(item.advanced_games_available) || 0;
    baseData._hustle_games_available = parseInt(item.hustle_games_available) || 0;
    baseData._has_advanced_data = baseData._advanced_games_available > 0;
    baseData._has_hustle_data = baseData._hustle_games_available > 0;

    return baseData;
  });
};

export const formatUnifiedResults = (results, viewType, apiResponse) => {
  // Enhanced formatting for unified data that can switch between views
  const formattedData = formatApiResults(results, apiResponse);
  
  // Add view-specific formatting
  return formattedData.map(item => ({
    ...item,
    _viewType: viewType,
    _canShowAdvanced: item._has_advanced_data,
    _dataSource: apiResponse?.queryMetadata?.isUnified ? 'unified' : 'legacy'
  }));
};

export const getTableColumns = (viewType, measure, apiResponse, filters) => {
  // Import the column manager here to avoid circular dependency
  const { getColumnsForView } = require('./columnManager');
  return getColumnsForView(viewType, measure, apiResponse, filters);
};

const INTEGER_COLUMNS = ['AGE', 'Games Played', 'Wins', 'Losses'];
const THREE_DECIMAL_COLUMNS = ['PIE', 'FTA Rate', 'Opp FTA Rate'];

export const formatTableValue = (value, column, format = 'auto') => {
  if (value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value))) {
    return '-';
  }

  // Handle different formatting based on column type
  if (format === 'auto') {
    if (['Name', 'Team', 'TEAM'].includes(column)) {
      format = 'text';
    } else if (INTEGER_COLUMNS.includes(column)) {
      format = 'integer';
    } else if (THREE_DECIMAL_COLUMNS.includes(column)) {
      format = 'decimal3';
    } else if (column && column.includes('%')) {
      format = 'percentage';
    } else if (column && (column.includes('Rating') || column === 'Pace')) {
      format = 'decimal';
    } else {
      format = 'number';
    }
  }

  switch (format) {
    case 'text':
      return value.toString();
    case 'integer':
      return typeof value === 'number' ? Math.round(value).toString() : value;
    case 'decimal3':
      return typeof value === 'number' ? value.toFixed(3) : value;
    case 'decimal':
      return typeof value === 'number' ? value.toFixed(1) : value;
    case 'percentage':
      return typeof value === 'number' ? `${value.toFixed(1)}%` : value;
    case 'number':
    default:
      return typeof value === 'number' ? value.toFixed(1) : value;
  }
};

export const getValueForColumn = (item, column) => {
  const columnKey = getColumnKey(column);
  return item[columnKey];
};

export const sortData = (data, sortConfig) => {
  if (!sortConfig.column || !data.length) {
    return data;
  }

  return [...data].sort((a, b) => {
    const aValue = getValueForColumn(a, sortConfig.column);
    const bValue = getValueForColumn(b, sortConfig.column);

    // Handle null/undefined values (advanced stats might be null)
    if (aValue === null || aValue === undefined) return 1;
    if (bValue === null || bValue === undefined) return -1;

    let comparison = 0;
    if (typeof aValue === 'string' && typeof bValue === 'string') {
      comparison = aValue.localeCompare(bValue);
    } else {
      comparison = (parseFloat(aValue) || 0) - (parseFloat(bValue) || 0);
    }

    return sortConfig.direction === 'asc' ? comparison : -comparison;
  });
};

export const filterDataByView = (data, viewType, measure) => {
  // Filter out rows that don't have required data for the view
  if (viewType === 'advanced') {
    return data.filter(item => item._has_advanced_data);
  }
  
  // For traditional and custom views, all data is valid
  return data;
};

export const detectViewType = (filters, apiResponse) => {
  // Determine the best view type based on filters and API response
  if (apiResponse?.queryMetadata?.recommendedViewType) {
    return apiResponse.queryMetadata.recommendedViewType;
  }

  if (!filters || filters.length === 0) {
    return 'traditional';
  }

  const advancedFilterTypes = [
    'Offensive Rating', 'Defensive Rating', 'Net Rating', 'Usage %',
    'True Shooting %', 'Effective FG%', 'Assist %', 'Assist Turnover Ratio',
    'Assist Ratio', 'Offensive Rebound %', 'Defensive Rebound %', 'Rebound %',
    'Turnover %', 'PIE', 'Pace'
  ];

  const traditionalFilterTypes = [
    'Team', 'Age', 'Games Played', 'MINS', 'PTS', 'FGM', 'FGA', 'FG%',
    '3PM', '3PA', '3P%', 'FTM', 'FTA', 'FT%', 'OREB', 'DREB', 'REB',
    'AST', 'TOV', 'STL', 'BLK', 'PF', '+/-', 'Wins', 'Losses', 'Win %', 'Points'
  ];

  const hasAdvanced = filters.some(f => advancedFilterTypes.includes(f.type));
  const hasTraditional = filters.some(f => traditionalFilterTypes.includes(f.type));

  if (hasAdvanced && hasTraditional) {
    return 'custom';
  } else if (hasAdvanced) {
    return 'advanced';
  } else {
    return 'traditional';
  }
};

export const getDataSummary = (data, viewType, measure) => {
  if (!data || data.length === 0) {
    return null;
  }

  const summary = {
    totalRows: data.length,
    viewType,
    measure,
    hasAdvancedData: data.some(item => item._has_advanced_data),
    advancedDataCoverage: 0
  };

  // Calculate advanced data coverage
  if (summary.hasAdvancedData) {
    const itemsWithAdvancedData = data.filter(item => item._has_advanced_data).length;
    summary.advancedDataCoverage = Math.round((itemsWithAdvancedData / data.length) * 100);
  }

  return summary;
};

export const validateDataForView = (data, viewType) => {
  const issues = [];

  if (!data || data.length === 0) {
    issues.push('No data available');
    return issues;
  }

  if (viewType === 'advanced') {
    const advancedDataCount = data.filter(item => item._has_advanced_data).length;
    if (advancedDataCount === 0) {
      issues.push('No advanced statistics available for this data');
    } else if (advancedDataCount < data.length) {
      issues.push(`Advanced statistics only available for ${advancedDataCount} of ${data.length} entries`);
    }
  }

  return issues;
};