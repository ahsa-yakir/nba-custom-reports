const { resolveEntitiesFromList } = require('../../src/utils/promptEngine/entityResolver');
const {
  parsePrompt,
  extractCareerScope,
  extractOrganizer,
  extractNumericFilters
} = require('../../src/utils/promptEngine/promptParser');
const { validateFilters } = require('../../src/utils/filterValidation');
const { validateOrganizer } = require('../../src/utils/organizerBuilder');
const { buildReportQuery } = require('../../src/utils/queryBuilder');

const MOCK_PLAYERS = [
  { id: '1628969', name: 'Mikal Bridges', team_code: 'NYK', position: 'G-F', age: 30, normalizedName: 'mikal bridges', firstName: 'mikal', lastName: 'bridges', noHyphenName: 'mikal bridges', isUniqueLastName: false },
  { id: '1628970', name: 'Miles Bridges', team_code: 'CHA', position: 'F', age: 28, normalizedName: 'miles bridges', firstName: 'miles', lastName: 'bridges', noHyphenName: 'miles bridges', isUniqueLastName: false },
  { id: '1641705', name: 'Victor Wembanyama', team_code: 'SAS', position: 'C', age: 22, normalizedName: 'victor wembanyama', firstName: 'victor', lastName: 'wembanyama', noHyphenName: 'victor wembanyama', isUniqueLastName: true },
  { id: '1629029', name: 'Luka Dončić', team_code: 'LAL', position: 'G', age: 27, normalizedName: 'luka doncic', firstName: 'luka', lastName: 'doncic', noHyphenName: 'luka doncic', isUniqueLastName: true },
  { id: '1642843', name: 'Cooper Flagg', team_code: 'DAL', position: 'F', age: 19, normalizedName: 'cooper flagg', firstName: 'cooper', lastName: 'flagg', noHyphenName: 'cooper flagg', isUniqueLastName: true },
  { id: '1642999', name: 'Carson Cooper', team_code: 'DET', position: 'C', age: 22, normalizedName: 'carson cooper', firstName: 'carson', lastName: 'cooper', noHyphenName: 'carson cooper', isUniqueLastName: true },
  { id: '1629023', name: 'P.J. Washington', team_code: 'DAL', position: 'F', age: 27, normalizedName: 'p j washington', firstName: 'p', lastName: 'washington', noHyphenName: 'p j washington', isUniqueLastName: true },
  { id: '1628991', name: 'Jaren Jackson Jr.', team_code: 'MEM', position: 'F-C', age: 26, normalizedName: 'jaren jackson jr', firstName: 'jaren', lastName: 'jackson', noHyphenName: 'jaren jackson jr', isUniqueLastName: true }
];

const MOCK_TEAMS = [
  { id: '1610612759', team_code: 'SAS', team_name: 'San Antonio Spurs', city: 'San Antonio', normalizedCode: 'sas', normalizedName: 'san antonio spurs', normalizedCity: 'san antonio' },
  { id: '1610612760', team_code: 'OKC', team_name: 'Oklahoma City Thunder', city: 'Oklahoma City', normalizedCode: 'okc', normalizedName: 'oklahoma city thunder', normalizedCity: 'oklahoma city' },
  { id: '1610612738', team_code: 'BOS', team_name: 'Boston Celtics', city: 'Boston', normalizedCode: 'bos', normalizedName: 'boston celtics', normalizedCity: 'boston' },
  { id: '1610612752', team_code: 'NYK', team_name: 'New York Knicks', city: 'New York', normalizedCode: 'nyk', normalizedName: 'new york knicks', normalizedCity: 'new york' },
  { id: '1610612764', team_code: 'WAS', team_name: 'Washington Wizards', city: 'Washington', normalizedCode: 'was', normalizedName: 'washington wizards', normalizedCity: 'washington' },
  { id: '1610612750', team_code: 'MIN', team_name: 'Minnesota Timberwolves', city: 'Minnesota', normalizedCode: 'min', normalizedName: 'minnesota timberwolves', normalizedCity: 'minnesota' }
];

describe('NBA Prompt Engine - Entity Resolver & Parser', () => {
  test('resolves Mikal Bridges and Miles Bridges with possessive apostrophe & first five seasons', () => {
    const prompt = "Compare Mikal Bridges and Miles Bridges' first five seasons";
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);

    expect(resolved.players.map((p) => p.name)).toEqual(['Mikal Bridges', 'Miles Bridges']);

    const plan = parsePrompt(prompt, resolved);
    expect(plan.intent).toBe('player_comparison');
    expect(plan.scope.mode).toBe('first_n');
    expect(plan.scope.count).toBe(5);
    expect(plan.scope.seasonType).toBe('regular');
  });

  test('resolves nicknames and accented names', () => {
    const prompt = 'Compare Wemby vs Luka this season';
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    expect(resolved.players.map((p) => p.name)).toEqual(['Victor Wembanyama', 'Luka Dončić']);

    const plan = parsePrompt(prompt, resolved);
    expect(plan.intent).toBe('player_comparison');
    expect(plan.scope.mode).toBe('current_season');
  });

  test('parses team comparison with last 10 games organizer', () => {
    const prompt = 'Compare SAS and OKC over their last 10 games';
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    expect(resolved.teams.map((t) => t.team_code)).toEqual(['SAS', 'OKC']);

    const plan = parsePrompt(prompt, resolved);
    expect(plan.intent).toBe('team_comparison');
    expect(plan.organizer).toEqual({ type: 'last_games', value: 10 });
  });

  test('parses single-player spotlight', () => {
    const prompt = "Show Victor Wembanyama's last 10 games";
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    const plan = parsePrompt(prompt, resolved);

    expect(plan.intent).toBe('player_spotlight');
    expect(plan.player.name).toBe('Victor Wembanyama');
    expect(plan.organizer).toEqual({ type: 'last_games', value: 10 });
  });

  test('parses 4-category combined Player report query', () => {
    const prompt = 'Top 15 scorers averaging over 20 PPG with > 58% TS, > 1.5 deflections, and > 40% unassisted FGM';
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    const plan = parsePrompt(prompt, resolved);

    expect(plan.intent).toBe('report_query');
    expect(plan.measure).toBe('Players');
    expect(plan.limit).toBe(15);
    expect(plan.filters).toEqual(
      expect.arrayContaining([
        { type: 'PTS', operator: 'greater than', value: '20' },
        { type: 'True Shooting %', operator: 'greater than', value: '58' },
        { type: 'Deflections', operator: 'greater than', value: '1.5' },
        { type: '%UAST FGM', operator: 'greater than', value: '40' }
      ])
    );
  });

  test('parses Team defense query with Opp eFG% and Paint PTS', () => {
    const prompt = 'Best defensive teams holding opponents under 53% Opp eFG% with over 48 Paint PTS';
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    const plan = parsePrompt(prompt, resolved);

    expect(plan.intent).toBe('report_query');
    expect(plan.measure).toBe('Teams');
    expect(plan.filters).toEqual(
      expect.arrayContaining([
        { type: 'Opp eFG%', operator: 'less than', value: '53' },
        { type: 'Paint PTS', operator: 'greater than', value: '48' }
      ])
    );
  });

  test('extracts team filter for player queries', () => {
    const prompt = 'Best 3-point shooters on the Celtics or Knicks';
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    const plan = parsePrompt(prompt, resolved);

    expect(plan.intent).toBe('report_query');
    expect(plan.measure).toBe('Players');
    expect(plan.filters).toEqual(
      expect.arrayContaining([
        { type: 'Team', operator: 'in', values: ['BOS', 'NYK'] },
        { type: '3PA', operator: 'greater than', value: '3' }
      ])
    );
    expect(plan.sortConfig).toEqual({ column: '3P%', direction: 'desc' });
  });

  test('extracts organizers accurately including home_away variants', () => {
    expect(extractOrganizer('last five games')).toEqual({ type: 'last_games', value: 5 });
    expect(extractOrganizer('at home')).toEqual({ type: 'home_away', gameType: 'home' });
    expect(extractOrganizer('best home teams')).toEqual({ type: 'home_away', gameType: 'home' });
    expect(extractOrganizer('home games')).toEqual({ type: 'home_away', gameType: 'home' });
    expect(extractOrganizer('on the road')).toEqual({ type: 'home_away', gameType: 'away' });
    expect(extractOrganizer('best away teams')).toEqual({ type: 'home_away', gameType: 'away' });
    expect(extractOrganizer('road games')).toEqual({ type: 'home_away', gameType: 'away' });
    expect(extractOrganizer('last 2 weeks')).toEqual({ type: 'last_period', value: 2, period: 'weeks' });

    expect(validateOrganizer(extractOrganizer('at home'))).toEqual([]);
    expect(validateOrganizer(extractOrganizer('on the road'))).toEqual([]);
  });

  test('validates Win % and Losses as valid Team filters', () => {
    const errors = validateFilters(
      [
        { type: 'Win %', operator: 'greater than', value: '60' },
        { type: 'Losses', operator: 'less than', value: '20' }
      ],
      'Teams'
    );
    expect(errors).toEqual([]);
  });

  test('does not double-match shorter suffix stats via consumed spans', () => {
    const oppEfg = extractNumericFilters('teams with Opp eFG% < 53 and Opp Paint PTS < 45', 'Teams');
    expect(oppEfg).toEqual([
      { type: 'Opp eFG%', operator: 'less than', value: '53' },
      { type: 'Opp Paint PTS', operator: 'less than', value: '45' }
    ]);

    const hustle = extractNumericFilters(
      'players with > 15 PTS Off TOV, > 3 Screen Assists, > 1 Secondary AST, > 45% Contested FG%, and > 10% Offensive Rebound %',
      'Players'
    );
    expect(hustle.map((f) => f.type)).toEqual([
      'PTS Off TOV',
      'Contested FG%',
      'Screen Assists',
      'Secondary AST',
      'Offensive Rebound %'
    ]);
  });

  test('parses extended filter syntax: or more, or fewer, X+, between (with negatives), plus/minus, from 3 attempts, negated operators', () => {
    expect(extractNumericFilters('players with 25 or more points and 7+ assists and 3 or fewer turnovers', 'Players')).toEqual(
      expect.arrayContaining([
        { type: 'PTS', operator: 'greater than', value: '25' },
        { type: 'AST', operator: 'greater than', value: '7' },
        { type: 'TOV', operator: 'less than', value: '3' }
      ])
    );

    expect(extractNumericFilters('points 25+ and turnovers 2 or fewer', 'Players')).toEqual(
      expect.arrayContaining([
        { type: 'PTS', operator: 'greater than', value: '25' },
        { type: 'TOV', operator: 'less than', value: '2' }
      ])
    );

    expect(extractNumericFilters('between 20 and 30 points and net rating between -5 and 5', 'Players')).toEqual(
      expect.arrayContaining([
        { type: 'PTS', operator: 'between', value: '20', value2: '30' },
        { type: 'Net Rating', operator: 'between', value: '-5', value2: '5' }
      ])
    );

    expect(extractNumericFilters('players with negative plus minus', 'Players')).toEqual([
      { type: '+/-', operator: 'less than', value: '0' }
    ]);
    expect(extractNumericFilters('players with positive plus minus', 'Players')).toEqual([
      { type: '+/-', operator: 'greater than', value: '0' }
    ]);

    expect(extractNumericFilters('players shooting over 40% from 3 on at least 6 attempts', 'Players')).toEqual(
      expect.arrayContaining([
        { type: '3P%', operator: 'greater than', value: '40' },
        { type: '3PA', operator: 'greater than', value: '6' }
      ])
    );

    expect(extractNumericFilters('players with no more than 2 turnovers and no less than 20 points', 'Players')).toEqual(
      expect.arrayContaining([
        { type: 'TOV', operator: 'less than', value: '2' },
        { type: 'PTS', operator: 'greater than', value: '20' }
      ])
    );
  });

  test('handles Age shorthand accurately without falsely matching stat thresholds', () => {
    const youngScorers = extractNumericFilters('players under 23 averaging over 18 PPG', 'Players');
    expect(youngScorers).toEqual(
      expect.arrayContaining([
        { type: 'Age', operator: 'less than', value: '23' },
        { type: 'PTS', operator: 'greater than', value: '18' }
      ])
    );

    const underPpg = extractNumericFilters('players averaging under 25 PPG', 'Players');
    expect(underPpg).toEqual([{ type: 'PTS', operator: 'less than', value: '25' }]);

    expect(extractNumericFilters('players 25 and younger', 'Players')).toEqual([
      { type: 'Age', operator: 'less than', value: '25' }
    ]);
    expect(extractNumericFilters('players over 32', 'Players')).toEqual([
      { type: 'Age', operator: 'greater than', value: '32' }
    ]);
    expect(extractNumericFilters('players 32 and older', 'Players')).toEqual([
      { type: 'Age', operator: 'greater than', value: '32' }
    ]);
  });

  test('handles superlatives, sort directions, Teams Points sort key, and unified sort query', () => {
    const worstDef = parsePrompt('worst defensive teams', { players: [], teams: [] });
    expect(worstDef.measure).toBe('Teams');
    expect(worstDef.sortConfig).toEqual({ column: 'Defensive Rating', direction: 'desc' });

    const bestDef = parsePrompt('best defensive teams', { players: [], teams: [] });
    expect(bestDef.sortConfig).toEqual({ column: 'Defensive Rating', direction: 'asc' });

    const lowestTov = parsePrompt('lowest turnover teams', { players: [], teams: [] });
    expect(lowestTov.measure).toBe('Teams');
    expect(lowestTov.filters).toEqual([{ type: 'TOV', operator: 'greater than', value: '0' }]);
    expect(lowestTov.sortConfig).toEqual({ column: 'TOV', direction: 'asc' });

    const bottomNet = parsePrompt('bottom 5 teams in net rating', { players: [], teams: [] });
    expect(bottomNet.measure).toBe('Teams');
    expect(bottomNet.limit).toBe(5);
    expect(bottomNet.filters).toEqual([{ type: 'Net Rating', operator: 'greater than', value: '-999' }]);
    expect(bottomNet.sortConfig).toEqual({ column: 'Net Rating', direction: 'asc' });

    const topTs = parsePrompt('top 10 players in true shooting percentage with at least 15 ppg', { players: [], teams: [] });
    expect(topTs.measure).toBe('Players');
    expect(topTs.limit).toBe(10);
    expect(topTs.filters).toEqual([{ type: 'PTS', operator: 'greater than', value: '15' }]);
    expect(topTs.sortConfig).toEqual({ column: 'True Shooting %', direction: 'desc' });
    // Verify unified query preserves True Shooting % sort instead of falling back to PTS DESC
    const q = buildReportQuery(topTs.measure, topTs.filters, topTs.organizer, topTs.sortConfig, topTs.limit, 'unified');
    expect(q.normalizedSort).toEqual({ column: 'True Shooting %', direction: 'desc' });
    expect(q.sql).toContain('ORDER BY true_shooting_percentage DESC');

    const topTeamPts = parsePrompt('top 5 scoring teams', { players: [], teams: [] });
    expect(topTeamPts.measure).toBe('Teams');
    expect(topTeamPts.sortConfig).toEqual({ column: 'Points', direction: 'desc' });

    const midrange = parsePrompt('best midrange scorers', { players: [], teams: [] });
    expect(midrange.measure).toBe('Players');
    expect(midrange.filters).toEqual([{ type: '%PTS Midrange', operator: 'greater than', value: '0' }]);
    expect(midrange.sortConfig).toEqual({ column: '%PTS Midrange', direction: 'desc' });
  });

  test('entity resolver prevents consumed-span collisions, supports case-insensitive team codes, and strips suffixes', () => {
    // Cooper Flagg must NOT also match Carson Cooper via last name "cooper"
    const flaggRes = resolveEntitiesFromList('Show Cooper Flagg stats', MOCK_PLAYERS, MOCK_TEAMS);
    expect(flaggRes.players.map((p) => p.name)).toEqual(['Cooper Flagg']);

    // P.J. Washington must NOT also match team WAS
    const pjRes = resolveEntitiesFromList('Show P.J. Washington stats', MOCK_PLAYERS, MOCK_TEAMS);
    expect(pjRes.players.map((p) => p.name)).toEqual(['P.J. Washington']);
    expect(pjRes.teams).toEqual([]);

    // Suffix-less full name match
    const jjjRes = resolveEntitiesFromList('Show Jaren Jackson last 5 games', MOCK_PLAYERS, MOCK_TEAMS);
    expect(jjjRes.players.map((p) => p.name)).toEqual(['Jaren Jackson Jr.']);

    // Case-insensitive non-ambiguous team codes
    const okcSas = resolveEntitiesFromList('okc vs sas', MOCK_PLAYERS, MOCK_TEAMS);
    expect(okcSas.teams.map((t) => t.team_code)).toEqual(['OKC', 'SAS']);

    const bosNyk = resolveEntitiesFromList('best shooters on bos and nyk', MOCK_PLAYERS, MOCK_TEAMS);
    expect(bosNyk.teams.map((t) => t.team_code)).toEqual(['BOS', 'NYK']);

    // Ambiguous lowercase codes should NOT match without compare cue
    const minPrompt = resolveEntitiesFromList('players averaging 30 min', MOCK_PLAYERS, MOCK_TEAMS);
    expect(minPrompt.teams).toEqual([]);

    const wasPrompt = resolveEntitiesFromList('who was the best scorer', MOCK_PLAYERS, MOCK_TEAMS);
    expect(wasPrompt.teams).toEqual([]);

    // Ambiguous lowercase codes SHOULD match when paired with compare/vs
    const minVsWas = resolveEntitiesFromList('compare min vs was', MOCK_PLAYERS, MOCK_TEAMS);
    expect(minVsWas.teams.map((t) => t.team_code)).toEqual(['MIN', 'WAS']);
  });

  test('rejects gibberish and nonexistent player comparisons cleanly', () => {
    const fakeCompare = parsePrompt('Compare FakePlayerA and FakePlayerB', { players: [], teams: [] });
    expect(fakeCompare.intent).toBe('unrecognized');
    expect(fakeCompare.error).toBeTruthy();

    const gibberish = parsePrompt('gibberish xyz123', { players: [], teams: [] });
    expect(gibberish.intent).toBe('unrecognized');
    expect(gibberish.error).toBeTruthy();
  });

  test('parses top 5 teams in 3 point percentage over the last 7 game span without false-matching AST in last', () => {
    const prompt = 'top 5 teams in 3 point percentage over the last 7 game span';
    const resolved = resolveEntitiesFromList(prompt, MOCK_PLAYERS, MOCK_TEAMS);
    const plan = parsePrompt(prompt, resolved);

    expect(plan.intent).toBe('report_query');
    expect(plan.measure).toBe('Teams');
    expect(plan.limit).toBe(5);
    expect(plan.organizer).toEqual({ type: 'last_games', value: 7 });
    expect(plan.filters).toEqual([{ type: '3P%', operator: 'greater than', value: '0' }]);
    expect(plan.sortConfig).toEqual({ column: '3P%', direction: 'desc' });
  });

  test('extracts career scopes accurately', () => {
    expect(extractCareerScope('first five seasons').count).toBe(5);
    expect(extractCareerScope('last 3 playoff seasons')).toMatchObject({ mode: 'last_n', count: 3, seasonType: 'playoffs' });
    expect(extractCareerScope('rookie season')).toMatchObject({ mode: 'first_n', count: 1 });
  });
});
