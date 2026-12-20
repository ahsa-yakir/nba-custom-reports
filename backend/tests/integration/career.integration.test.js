const { createTestServer } = require('./testHelper');

describe('Career API Integration (/api/career)', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await createTestServer();
  });

  afterAll(async () => {
    if (ctx) await ctx.close();
  });

  test('GET /api/career/search?name=Bridges returns matching players and validates short queries', async () => {
    const res = await ctx.request('GET', '/api/career/search?name=Bridges');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.players)).toBe(true);
    const names = res.body.players.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Mikal Bridges', 'Miles Bridges']));

    const badRes = await ctx.request('GET', '/api/career/search?name=a');
    expect(badRes.status).toBe(400);
  });

  test('GET /api/career/player/1628969 returns Mikal Bridges career overview, seasons, and rankings', async () => {
    const res = await ctx.request('GET', '/api/career/player/1628969');
    expect(res.status).toBe(200);
    expect(res.body.player.id).toBe('1628969');
    expect(res.body.player.name).toBe('Mikal Bridges');
    expect(res.body.career_stats.regular_season.games_played).toBeGreaterThan(0);
    expect(res.body.season_stats.regular_season.length).toBeGreaterThan(0);
    expect(res.body.rankings).toBeDefined();
  });

  test('GET /api/career/player/1628969/gamelog returns 2026-27 game log with rolling averages', async () => {
    const res = await ctx.request('GET', '/api/career/player/1628969/gamelog');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.games)).toBe(true);
    expect(res.body.count).toBe(res.body.games.length);
    expect(res.body.games.length).toBeGreaterThan(0);

    const sample = res.body.games[0];
    expect(sample).toHaveProperty('game_date');
    expect(sample).toHaveProperty('pts');
    expect(sample).toHaveProperty('rolling_pts');
  });

  test('GET /api/career/player/1628969/splits returns situational, monthly, form, and opponent splits', async () => {
    const res = await ctx.request('GET', '/api/career/player/1628969/splits');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.total_games).toBeGreaterThan(0);
    expect(Array.isArray(res.body.situational.location)).toBe(true);
    expect(Array.isArray(res.body.situational.outcome)).toBe(true);
    expect(Array.isArray(res.body.monthly)).toBe(true);
    expect(Array.isArray(res.body.form)).toBe(true);
    expect(Array.isArray(res.body.opponents)).toBe(true);
  });
});
