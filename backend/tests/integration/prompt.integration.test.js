const { createTestServer } = require('./testHelper');

describe('Prompt Engine Integration (/api/prompt/execute)', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await createTestServer();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('mode 1: player_comparison — Compare Mikal Bridges and Miles Bridges first five seasons', async () => {
    const res = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: "Compare Mikal Bridges and Miles Bridges' first five seasons" }
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.type).toBe('player_comparison');
    expect(Array.isArray(res.body.players)).toBe(true);
    expect(res.body.players.map((p) => p.name)).toEqual(['Mikal Bridges', 'Miles Bridges']);
    for (const p of res.body.players) {
      expect(p.seasons.length).toBeGreaterThan(0);
      expect(p.seasons.length).toBeLessThanOrEqual(5);
    }
  });

  test('mode 2: team_comparison — Compare SAS and OKC over their last 10 games', async () => {
    const res = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'Compare SAS and OKC over their last 10 games' }
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.type).toBe('team_comparison');
    expect(res.body.organizerDescription).toMatch(/10/);
    expect(Array.isArray(res.body.teams)).toBe(true);
    expect(res.body.teams.map((t) => t.team_code).sort()).toEqual(['OKC', 'SAS']);
  });

  test('mode 3: player_spotlight — Show Victor Wembanyama last 10 games', async () => {
    const res = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: "Show Victor Wembanyama's last 10 games" }
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.type).toBe('player_spotlight');
    expect(res.body.player.name).toBe('Victor Wembanyama');
    expect(res.body.organizerDescription).toMatch(/10/);
    expect(Array.isArray(res.body.recentGames)).toBe(true);
    expect(res.body.recentGames.length).toBeGreaterThan(0);
    expect(res.body.recentGames.length).toBeLessThanOrEqual(10);
  });

  test('mode 4: report_query — top 5 teams in 3 point percentage over the last 7 game span', async () => {
    const res = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'top 5 teams in 3 point percentage over the last 7 game span' }
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.type).toBe('report_query');
    expect(res.body.reportResponse.measure).toBe('Teams');
    expect(res.body.reportResponse.organizer).toEqual({ type: 'last_games', value: 7 });
    expect(res.body.reportResponse.results.length).toBe(5);
  });

  test('hardened edge cases: worst 5 defensive teams, Knicks vs Cavs at home, Net Rating + Opp eFG%', async () => {
    const worstDef = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'worst 5 defensive teams this season' }
    });
    expect(worstDef.status).toBe(200);
    expect(worstDef.body.type).toBe('report_query');
    expect(worstDef.body.reportResponse.measure).toBe('Teams');
    expect(worstDef.body.reportResponse.sortConfig).toEqual({ column: 'Defensive Rating', direction: 'desc' });
    expect(worstDef.body.reportResponse.results.length).toBe(5);

    const knicksCavs = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'Compare Knicks and Cavs at home' }
    });
    expect(knicksCavs.status).toBe(200);
    expect(knicksCavs.body.type).toBe('team_comparison');
    expect(knicksCavs.body.organizerDescription).toMatch(/home/i);
    expect(knicksCavs.body.teams.map((t) => t.team_code).sort()).toEqual(['CLE', 'NYK']);

    const netAndOppEfg = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'teams with net rating above 5 and opp efg below 53%' }
    });
    expect(netAndOppEfg.status).toBe(200);
    expect(netAndOppEfg.body.type).toBe('report_query');
    expect(netAndOppEfg.body.reportResponse.measure).toBe('Teams');
    expect(Array.isArray(netAndOppEfg.body.reportResponse.results)).toBe(true);
    expect(netAndOppEfg.body.reportResponse.results.length).toBeGreaterThan(0);
    for (const row of netAndOppEfg.body.reportResponse.results) {
      expect(Number(row.net_rating)).toBeGreaterThan(5);
      expect(Number(row.opp_efg_pct)).toBeLessThan(53);
    }
  });

  test('returns HTTP 400 on gibberish and nonexistent player comparison', async () => {
    const gibberish = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'gibberish xyz123' }
    });
    expect(gibberish.status).toBe(400);
    expect(gibberish.body.success).toBe(false);

    const fakeCompare = await ctx.request('POST', '/api/prompt/execute', {
      body: { prompt: 'Compare FakePlayerA and FakePlayerB' }
    });
    expect(fakeCompare.status).toBe(400);
    expect(fakeCompare.body.success).toBe(false);
  });
});
