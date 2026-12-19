/**
 * Default starter reports shipped with every newly registered user's dashboard.
 * Ordered from simple single-filter reports to multi-filter advanced & organizer queries.
 */
const { query } = require('../config/database');

const DEFAULT_STARTER_REPORTS = [
  {
    name: 'Scoring Leaders (25+ PPG)',
    description: 'Top volume scorers averaging over 25 points per game this season',
    measure: 'Players',
    filters: [
      { id: 101, type: 'PTS', operator: 'greater than', value: '25' }
    ],
    organizer: { type: 'all_games' },
    sortConfig: { column: 'PTS', direction: 'desc' },
    viewType: 'traditional'
  },
  {
    name: 'Elite 3-Point Snipers',
    description: 'High-volume shooters taking 5+ threes per game at over 38% accuracy',
    measure: 'Players',
    filters: [
      { id: 201, type: '3P%', operator: 'greater than', value: '38' },
      { id: 202, type: '3PA', operator: 'greater than', value: '5' }
    ],
    organizer: { type: 'all_games' },
    sortConfig: { column: '3P%', direction: 'desc' },
    viewType: 'traditional'
  },
  {
    name: 'High-Usage Playmakers',
    description: 'Primary offensive engines with 28%+ Usage and 25%+ Assist Rate',
    measure: 'Players',
    filters: [
      { id: 301, type: 'Usage %', operator: 'greater than', value: '28' },
      { id: 302, type: 'Assist %', operator: 'greater than', value: '25' }
    ],
    organizer: { type: 'all_games' },
    sortConfig: { column: 'Usage %', direction: 'desc' },
    viewType: 'advanced'
  },
  {
    name: 'Efficient 20+ PPG Scorers',
    description: 'Starters (25+ MPG) combining 20+ PPG with elite 60%+ True Shooting',
    measure: 'Players',
    filters: [
      { id: 401, type: 'PTS', operator: 'greater than', value: '20' },
      { id: 402, type: 'True Shooting %', operator: 'greater than', value: '60' },
      { id: 403, type: 'MINS', operator: 'greater than', value: '25' }
    ],
    organizer: { type: 'all_games' },
    sortConfig: { column: 'True Shooting %', direction: 'desc' },
    viewType: 'custom'
  },
  {
    name: 'Two-Way Impact Stars',
    description: 'High-usage starters (25+ MPG) driving +6 Net Rating with sub-112 Defensive Rating',
    measure: 'Players',
    filters: [
      { id: 501, type: 'Net Rating', operator: 'greater than', value: '6' },
      { id: 502, type: 'Usage %', operator: 'greater than', value: '22' },
      { id: 503, type: 'Defensive Rating', operator: 'less than', value: '112' },
      { id: 504, type: 'MINS', operator: 'greater than', value: '25' }
    ],
    organizer: { type: 'all_games' },
    sortConfig: { column: 'Net Rating', direction: 'desc' },
    viewType: 'advanced'
  },
  {
    name: 'Hot Hand — Last 5 Games',
    description: 'Players surging over their last 5 games with 22+ PPG on 58%+ True Shooting',
    measure: 'Players',
    filters: [
      { id: 601, type: 'PTS', operator: 'greater than', value: '22' },
      { id: 602, type: 'True Shooting %', operator: 'greater than', value: '58' }
    ],
    organizer: { type: 'last_games', value: 5 },
    sortConfig: { column: 'PTS', direction: 'desc' },
    viewType: 'custom'
  },
  {
    name: 'Road Warriors (Away Games)',
    description: 'Players thriving on the road with 20+ PPG and 115+ Offensive Rating away from home',
    measure: 'Players',
    filters: [
      { id: 701, type: 'PTS', operator: 'greater than', value: '20' },
      { id: 702, type: 'Offensive Rating', operator: 'greater than', value: '115' }
    ],
    organizer: { type: 'home_away', gameType: 'away' },
    sortConfig: { column: 'PTS', direction: 'desc' },
    viewType: 'custom'
  },
  {
    name: 'Title Contender Teams',
    description: 'Elite two-way teams posting 115+ Offensive Rating and +4 Net Rating',
    measure: 'Teams',
    filters: [
      { id: 801, type: 'Offensive Rating', operator: 'greater than', value: '115' },
      { id: 802, type: 'Net Rating', operator: 'greater than', value: '4' }
    ],
    organizer: { type: 'all_games' },
    sortConfig: { column: 'Net Rating', direction: 'desc' },
    viewType: 'advanced'
  }
];

/**
 * Seed the default starter reports into a user's default dashboard.
 * Non-fatal: logs and returns count of successfully inserted reports.
 */
const seedDefaultReportsForUser = async (userId, dashboardId, dbQuery = query) => {
  let inserted = 0;

  for (const report of DEFAULT_STARTER_REPORTS) {
    try {
      await dbQuery(
        `INSERT INTO saved_reports (
          dashboard_id, user_id, name, description, measure,
          filters, organizer, sort_config, view_type
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (dashboard_id, name) DO NOTHING`,
        [
          dashboardId,
          userId,
          report.name,
          report.description,
          report.measure,
          JSON.stringify(report.filters),
          JSON.stringify(report.organizer),
          JSON.stringify(report.sortConfig),
          report.viewType
        ]
      );
      inserted += 1;
    } catch (err) {
      console.error(`Failed to seed default report "${report.name}" for user ${userId}:`, err.message);
    }
  }

  return inserted;
};

module.exports = {
  DEFAULT_STARTER_REPORTS,
  seedDefaultReportsForUser
};
