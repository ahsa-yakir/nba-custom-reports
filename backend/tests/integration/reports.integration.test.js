const { createTestServer } = require('./testHelper');

describe('Reports API Integration (/api/reports)', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await createTestServer();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('executes 4-category unified Players report (Traditional + Advanced + Hustle + Scoring)', async () => {
    const res = await ctx.request('POST', '/api/reports/generate', {
      body: {
        measure: 'Players',
        filters: [
          { type: 'PTS', operator: 'greater than', value: '20' },
          { type: 'True Shooting %', operator: 'greater than', value: '58' },
          { type: 'Deflections', operator: 'greater than', value: '1.5' },
          { type: '%UAST FGM', operator: 'greater than', value: '40' }
        ],
        organizer: { type: 'all_games' },
        sortConfig: { column: 'PTS', direction: 'desc' },
        viewType: 'unified'
      }
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.measure).toBe('Players');
    expect(res.body.queryMetadata.isUnified).toBe(true);
    expect(Array.isArray(res.body.results)).toBe(true);
    expect(res.body.results.length).toBeGreaterThan(0);

    // Every returned player must satisfy all 4 category thresholds (percentages returned as 0-100)
    for (const row of res.body.results) {
      expect(Number(row.pts)).toBeGreaterThan(20);
      expect(Number(row.true_shooting_percentage)).toBeGreaterThan(58);
      expect(Number(row.deflections)).toBeGreaterThan(1.5);
      expect(Number(row.pct_uast_fgm)).toBeGreaterThan(40);
    }
  });

  test('executes 4-category unified Teams report (Traditional + Advanced + Scoring + Hustle/Opp)', async () => {
    const res = await ctx.request('POST', '/api/reports/generate', {
      body: {
        measure: 'Teams',
        filters: [
          { type: 'Points', operator: 'greater than', value: '110' },
          { type: 'Net Rating', operator: 'greater than', value: '0' },
          { type: 'Paint PTS', operator: 'greater than', value: '48' },
          { type: 'Opp eFG%', operator: 'less than', value: '53' }
        ],
        organizer: { type: 'all_games' },
        sortConfig: { column: 'Net Rating', direction: 'desc' },
        viewType: 'unified'
      }
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.measure).toBe('Teams');
    expect(res.body.queryMetadata.isUnified).toBe(true);
    expect(Array.isArray(res.body.results)).toBe(true);
    expect(res.body.results.length).toBeGreaterThan(0);

    for (const row of res.body.results) {
      expect(Number(row.pts)).toBeGreaterThan(110);
      expect(Number(row.net_rating)).toBeGreaterThan(0);
      expect(Number(row.points_paint)).toBeGreaterThan(48);
      expect(Number(row.opp_efg_pct)).toBeLessThan(53);
    }
  });

  test('supports last_games, home_away, and last_period organizers', async () => {
    const organizers = [
      { type: 'last_games', value: 10 },
      { type: 'home_away', gameType: 'home' },
      { type: 'last_period', value: 30, period: 'days' }
    ];

    for (const organizer of organizers) {
      const res = await ctx.request('POST', '/api/reports/generate', {
        body: {
          measure: 'Teams',
          filters: [{ type: 'Points', operator: 'greater than', value: '90' }],
          organizer,
          sortConfig: { column: 'Points', direction: 'desc' },
          viewType: 'unified'
        }
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.organizer).toEqual(organizer);
      expect(Array.isArray(res.body.results)).toBe(true);
      expect(res.body.results.length).toBeGreaterThan(0);
    }
  });

  test('returns HTTP 400 on missing measure, empty filters, or invalid filter/organizer', async () => {
    const missingMeasure = await ctx.request('POST', '/api/reports/generate', {
      body: {
        filters: [{ type: 'PTS', operator: 'greater than', value: '20' }]
      }
    });
    expect(missingMeasure.status).toBe(400);

    const emptyFilters = await ctx.request('POST', '/api/reports/generate', {
      body: {
        measure: 'Players',
        filters: []
      }
    });
    expect(emptyFilters.status).toBe(400);

    const invalidFilter = await ctx.request('POST', '/api/reports/generate', {
      body: {
        measure: 'Players',
        filters: [{ type: 'NonExistentStatXYZ', operator: 'greater than', value: '10' }]
      }
    });
    expect(invalidFilter.status).toBe(400);

    const invalidOrganizer = await ctx.request('POST', '/api/reports/generate', {
      body: {
        measure: 'Players',
        filters: [{ type: 'PTS', operator: 'greater than', value: '20' }],
        organizer: { type: 'last_games', value: -5 }
      }
    });
    expect(invalidOrganizer.status).toBe(400);
  });
});
