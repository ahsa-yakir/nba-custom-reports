const { createTestServer } = require('./testHelper');

describe('Auth, Dashboards & Saved Reports Integration', () => {
  let ctx;
  let testUserId = null;
  let accessToken = null;
  let defaultDashboardId = null;
  const savedIds = {};

  beforeAll(async () => {
    ctx = await createTestServer();
  });

  afterAll(async () => {
    try {
      if (ctx && testUserId) {
        // Cascading delete removes dashboards, saved_reports, and user_sessions
        await ctx.db.query('DELETE FROM users WHERE id = $1', [testUserId]);
      }
    } finally {
      if (ctx) await ctx.close();
    }
  });

  test('rejects unauthenticated GET /api/dashboards with HTTP 401', async () => {
    const res = await ctx.request('GET', '/api/dashboards');
    expect(res.status).toBe(401);
  });

  test('registers an ephemeral user and auto-seeds 8 default starter reports on default dashboard', async () => {
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const regRes = await ctx.request('POST', '/api/auth/register', {
      body: {
        username: `inttest_${suffix}`,
        email: `inttest_${suffix}@example.com`,
        password: 'TestPassword123!',
        firstName: 'Integration',
        lastName: 'Tester'
      }
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.tokens.accessToken).toBeTruthy();

    testUserId = regRes.body.user.id;
    accessToken = regRes.body.tokens.accessToken;

    const dashRes = await ctx.request('GET', '/api/dashboards', { token: accessToken });
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.dashboards.length).toBe(1);

    const defaultDash = dashRes.body.dashboards[0];
    expect(defaultDash.isDefault).toBe(true);
    expect(defaultDash.stats.reportCount).toBe(8);
    defaultDashboardId = defaultDash.id;

    const reportsRes = await ctx.request('GET', `/api/dashboards/${defaultDashboardId}/reports`, {
      token: accessToken
    });
    expect(reportsRes.status).toBe(200);
    expect(reportsRes.body.reports.length).toBe(8);
  });

  test('saves all 4 report types (report_query, player_comparison, team_comparison, player_spotlight)', async () => {
    const payloads = [
      {
        key: 'report_query',
        body: {
          name: 'Integration Test Report Query',
          description: 'High-efficiency scorers',
          reportType: 'report_query',
          measure: 'Players',
          filters: [{ type: 'PTS', operator: 'greater than', value: '22' }],
          organizer: { type: 'all_games' },
          sortConfig: { column: 'PTS', direction: 'desc' },
          viewType: 'unified',
          cacheResults: true
        }
      },
      {
        key: 'player_comparison',
        body: {
          name: 'Integration Test Player Comparison',
          description: 'Bridges career comparison',
          reportType: 'player_comparison',
          promptText: "Compare Mikal Bridges and Miles Bridges' first five seasons",
          cacheResults: true
        }
      },
      {
        key: 'team_comparison',
        body: {
          name: 'Integration Test Team Comparison',
          description: 'SAS vs OKC last 10',
          reportType: 'team_comparison',
          promptText: 'Compare SAS and OKC over their last 10 games',
          cacheResults: true
        }
      },
      {
        key: 'player_spotlight',
        body: {
          name: 'Integration Test Player Spotlight',
          description: 'Wembanyama last 10',
          reportType: 'player_spotlight',
          promptText: "Show Victor Wembanyama's last 10 games",
          cacheResults: true
        }
      }
    ];

    for (const item of payloads) {
      const saveRes = await ctx.request('POST', `/api/dashboards/${defaultDashboardId}/reports`, {
        token: accessToken,
        body: item.body
      });

      expect(saveRes.status).toBe(201);
      expect(saveRes.body.success).toBe(true);
      expect(saveRes.body.report.reportType).toBe(item.key);
      expect(saveRes.body.report.hasCachedData).toBe(true);
      savedIds[item.key] = saveRes.body.report.id;
    }

    const listRes = await ctx.request('GET', `/api/dashboards/${defaultDashboardId}/reports`, {
      token: accessToken
    });
    expect(listRes.status).toBe(200);
    // 8 starter reports + 4 newly saved reports
    expect(listRes.body.reports.length).toBe(12);
  });

  test('reads cached saved report, regenerates live (?regenerate=true), updates (PUT), and deletes (DELETE)', async () => {
    const reportId = savedIds.player_comparison;
    expect(reportId).toBeTruthy();

    // 1. Read cached
    const cachedRes = await ctx.request('GET', `/api/saved-reports/${reportId}`, {
      token: accessToken
    });
    expect(cachedRes.status).toBe(200);
    expect(cachedRes.body.success).toBe(true);
    expect(cachedRes.body.metadata.cached).toBe(true);
    expect(cachedRes.body.data.type).toBe('player_comparison');

    // 2. Regenerate live
    const regenRes = await ctx.request('GET', `/api/saved-reports/${reportId}?regenerate=true`, {
      token: accessToken
    });
    expect(regenRes.status).toBe(200);
    expect(regenRes.body.success).toBe(true);
    expect(regenRes.body.metadata.cached).toBe(false);
    expect(regenRes.body.data.type).toBe('player_comparison');

    // 3. Update (PUT)
    const updateRes = await ctx.request('PUT', `/api/saved-reports/${reportId}`, {
      token: accessToken,
      body: {
        name: 'Integration Test Player Comparison (Updated)',
        description: 'Updated description'
      }
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.report.name).toBe('Integration Test Player Comparison (Updated)');

    // 4. Delete (DELETE)
    const deleteRes = await ctx.request('DELETE', `/api/saved-reports/${reportId}`, {
      token: accessToken
    });
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);

    // 5. Verify deleted report returns 404
    const afterDeleteRes = await ctx.request('GET', `/api/saved-reports/${reportId}`, {
      token: accessToken
    });
    expect(afterDeleteRes.status).toBe(404);
  });
});
