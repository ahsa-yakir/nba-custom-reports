/**
 * Entity Resolver for the NBA Prompt Engine.
 * Resolves player names (full names, nicknames, unambiguous last names, accent-folded)
 * and team names (codes, nicknames, cities) against PostgreSQL with a lightweight TTL cache.
 */

const { query } = require('../../config/database');

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let entityCache = {
  loadedAt: 0,
  players: [],
  teams: []
};

// Strip diacritics (Jokić -> jokic, Dončić -> doncic) and normalize punctuation
const normalizeText = (str = '') =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Common NBA player nicknames / shorthand -> normalized full name fragment
const PLAYER_NICKNAMES = {
  'wemby': 'victor wembanyama',
  'sga': 'shai gilgeous-alexander',
  'steph': 'stephen curry',
  'steph curry': 'stephen curry',
  'lebron': 'lebron james',
  'bron': 'lebron james',
  'kd': 'kevin durant',
  'ant': 'anthony edwards',
  'ant man': 'anthony edwards',
  'giannis': 'giannis antetokounmpo',
  'luka': 'luka doncic',
  'jokic': 'nikola jokic',
  'joker': 'nikola jokic',
  'kat': 'karl-anthony towns',
  'hali': 'tyrese haliburton',
  'dame': 'damian lillard',
  'spida': 'donovan mitchell',
  'book': 'devin booker',
  'embiid': 'joel embiid',
  'tatum': 'jayson tatum',
  'brunson': 'jalen brunson',
  'flagg': 'cooper flagg',
  'sengun': 'alperen sengun',
  'ja': 'ja morant',
  'zion': 'zion williamson',
  'banchero': 'paolo banchero',
  'paolo': 'paolo banchero',
  'cade': 'cade cunningham',
  'chet': 'chet holmgren',
  'mobley': 'evan mobley',
  'maxey': 'tyrese maxey',
  'lamelo': 'lamelo ball',
  'trae': 'trae young',
  'kawhi': 'kawhi leonard',
  'kyrie': 'kyrie irving',
  'harden': 'james harden',
  'butler': 'jimmy butler',
  'bam': 'bam adebayo',
  'fox': 'deaaron fox',
  'sabonis': 'domantas sabonis',
  'siakam': 'pascal siakam',
  'franz': 'franz wagner',
  'amen': 'amen thompson',
  'ausar': 'ausar thompson',
  'reaves': 'austin reaves'
};

// Team nickname / city aliases -> 3-letter team_code
const TEAM_ALIASES = {
  'hawks': 'ATL', 'atlanta': 'ATL',
  'celtics': 'BOS', 'boston': 'BOS',
  'nets': 'BKN', 'brooklyn': 'BKN',
  'hornets': 'CHA', 'charlotte': 'CHA',
  'bulls': 'CHI', 'chicago': 'CHI',
  'cavaliers': 'CLE', 'cavs': 'CLE', 'cleveland': 'CLE',
  'mavericks': 'DAL', 'mavs': 'DAL', 'dallas': 'DAL',
  'nuggets': 'DEN', 'denver': 'DEN',
  'pistons': 'DET', 'detroit': 'DET',
  'warriors': 'GSW', 'dubs': 'GSW', 'golden state': 'GSW',
  'rockets': 'HOU', 'houston': 'HOU',
  'pacers': 'IND', 'indiana': 'IND',
  'clippers': 'LAC', 'clips': 'LAC',
  'lakers': 'LAL',
  'grizzlies': 'MEM', 'grizz': 'MEM', 'memphis': 'MEM',
  'heat': 'MIA', 'miami': 'MIA',
  'bucks': 'MIL', 'milwaukee': 'MIL',
  'timberwolves': 'MIN', 'wolves': 'MIN', 'minnesota': 'MIN',
  'pelicans': 'NOP', 'pels': 'NOP', 'new orleans': 'NOP',
  'knicks': 'NYK', 'new york': 'NYK',
  'thunder': 'OKC', 'oklahoma city': 'OKC',
  'magic': 'ORL', 'orlando': 'ORL',
  '76ers': 'PHI', 'sixers': 'PHI', 'philadelphia': 'PHI', 'philly': 'PHI',
  'suns': 'PHX', 'phoenix': 'PHX',
  'trail blazers': 'POR', 'blazers': 'POR', 'portland': 'POR',
  'kings': 'SAC', 'sacramento': 'SAC',
  'spurs': 'SAS', 'san antonio': 'SAS',
  'raptors': 'TOR', 'toronto': 'TOR',
  'jazz': 'UTA', 'utah': 'UTA',
  'wizards': 'WAS', 'washington': 'WAS'
};

// Common English / basketball words that should never match a single-token last name
const AMBIGUOUS_SINGLE_WORDS = new Set([
  'ball', 'best', 'black', 'brooks', 'brown', 'butler', 'carter', 'clark', 'cole',
  'collins', 'cook', 'curry', 'davis', 'day', 'fast', 'field', 'five', 'four',
  'free', 'game', 'games', 'george', 'good', 'grant', 'green', 'guard', 'hall',
  'hard', 'hart', 'high', 'hill', 'holiday', 'home', 'hood', 'house', 'hunter',
  'james', 'johnson', 'jones', 'king', 'knight', 'last', 'lead', 'lee', 'line',
  'little', 'long', 'love', 'low', 'mann', 'martin', 'max', 'miles', 'miller',
  'moore', 'more', 'murray', 'net', 'new', 'next', 'one', 'over', 'pace', 'paint',
  'parker', 'paul', 'payne', 'play', 'point', 'points', 'porter', 'post', 'power',
  'price', 'quick', 'reed', 'rich', 'rim', 'rivers', 'road', 'robinson', 'rose',
  'ross', 'scott', 'season', 'seasons', 'sharp', 'shot', 'shots', 'smart', 'smith',
  'speed', 'star', 'stats', 'steal', 'stone', 'strong', 'team', 'teams', 'ten',
  'thomas', 'thompson', 'three', 'top', 'touch', 'turn', 'two', 'under', 'walker',
  'wall', 'ward', 'washington', 'watson', 'west', 'white', 'williams', 'wilson',
  'win', 'wing', 'wins', 'wood', 'young', 'bridges', 'morris', 'wagner', 'allen',
  'porter', 'gary', 'trent', 'jr', 'sr', 'ii', 'iii', 'iv'
]);

// Name suffixes stripped when computing last names and suffix-less full name variants
const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

const stripNameSuffix = (parts) => {
  const copy = [...parts];
  while (copy.length > 1 && NAME_SUFFIXES.has(copy[copy.length - 1])) {
    copy.pop();
  }
  return copy;
};

// Lowercase 3-letter team codes that collide with common English or stat words
// Only matched when UPPERCASE in the raw prompt OR when paired with vs/versus/compare
const AMBIGUOUS_TEAM_CODES = new Set([
  'min', 'was', 'chi', 'ind', 'mem', 'nop', 'uta', 'orl', 'cha', 'sac',
  'mia', 'det', 'phi', 'tor', 'cle', 'atl', 'dal', 'den', 'hou', 'por'
]);

const loadEntities = async (forceRefresh = false) => {
  const now = Date.now();
  if (!forceRefresh && entityCache.loadedAt > 0 && now - entityCache.loadedAt < CACHE_TTL_MS) {
    return entityCache;
  }

  const [playersRes, teamsRes] = await Promise.all([
    query(`
      SELECT p.id, p.name, p.position, p.age, p.years_experience, t.team_code, t.team_name
      FROM players p
      LEFT JOIN teams t ON p.team_id = t.id
      ORDER BY p.name ASC
    `),
    query(`
      SELECT id, team_code, team_name, city, conference, division
      FROM teams
      ORDER BY team_code ASC
    `)
  ]);

  const players = playersRes.rows.map((p) => {
    const norm = normalizeText(p.name);
    const parts = norm.split(' ').filter(Boolean);
    const baseParts = stripNameSuffix(parts);
    const baseName = baseParts.join(' ');
    return {
      ...p,
      normalizedName: norm,
      baseName,
      firstName: baseParts[0] || '',
      lastName: baseParts[baseParts.length - 1] || '',
      noHyphenName: norm.replace(/-/g, ' '),
      noHyphenBaseName: baseName.replace(/-/g, ' ')
    };
  });

  // Count last-name frequencies so we only auto-match unique last names
  const lastNameCounts = {};
  players.forEach((p) => {
    if (p.lastName) {
      lastNameCounts[p.lastName] = (lastNameCounts[p.lastName] || 0) + 1;
    }
  });
  players.forEach((p) => {
    p.isUniqueLastName = lastNameCounts[p.lastName] === 1;
  });

  const teams = teamsRes.rows.map((t) => ({
    ...t,
    normalizedCode: (t.team_code || '').toLowerCase(),
    normalizedName: normalizeText(t.team_name),
    normalizedCity: normalizeText(t.city)
  }));

  entityCache = { loadedAt: now, players, teams };
  return entityCache;
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasWholePhrase = (haystack, phrase) => {
  if (!phrase) return false;
  const re = new RegExp(`(?:^|\\s)${escapeRegex(phrase)}(?:$|\\s)`, 'i');
  return re.test(haystack);
};

/**
 * Resolve players and teams mentioned in a natural-language prompt.
 * Can also accept injected { players, teams } for deterministic unit testing.
 */
const resolveEntitiesFromList = (promptText, players = [], teams = []) => {
  const normPrompt = normalizeText(promptText);
  const matchedPlayers = [];
  const matchedPlayerIds = new Set();
  const consumedSpans = [];

  const isSpanConsumed = (start, end) =>
    consumedSpans.some(([s, e]) => start < e && end > s);

  const markSpanConsumed = (start, end) => {
    consumedSpans.push([start, end]);
  };

  const findUnconsumedPhrase = (haystack, phrase) => {
    if (!phrase) return null;
    const re = new RegExp(`(?<![a-z0-9-])${escapeRegex(phrase)}(?![a-z0-9-])`, 'gi');
    let m;
    while ((m = re.exec(haystack)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!isSpanConsumed(start, end)) {
        return { start, end };
      }
    }
    return null;
  };

  const addPlayer = (player, matchText, position) => {
    if (!player || matchedPlayerIds.has(player.id)) return;
    matchedPlayerIds.add(player.id);
    matchedPlayers.push({
      id: player.id,
      name: player.name,
      team_code: player.team_code,
      position: player.position,
      age: player.age,
      years_experience: player.years_experience,
      matchedBy: matchText,
      position
    });
  };

  // Enrich players with derived suffix-stripped / collapsed-initial fields if not already present (e.g. unit test mocks)
  const enrichedPlayers = players.map((p) => {
    const norm = p.normalizedName || normalizeText(p.name || '');
    const parts = norm.split(' ').filter(Boolean);
    const baseParts = stripNameSuffix(parts);
    const baseName = p.baseName || baseParts.join(' ');
    const lastName = p.lastName && !NAME_SUFFIXES.has(p.lastName)
      ? p.lastName
      : (baseParts[baseParts.length - 1] || '');
    const collapsedInitials = norm.replace(/\b([a-z])\s+([a-z])\b/g, '$1$2');
    const collapsedBase = baseName.replace(/\b([a-z])\s+([a-z])\b/g, '$1$2');
    return {
      ...p,
      normalizedName: norm,
      baseName,
      lastName,
      noHyphenName: p.noHyphenName || norm.replace(/-/g, ' '),
      noHyphenBaseName: p.noHyphenBaseName || baseName.replace(/-/g, ' '),
      collapsedInitials,
      collapsedBase
    };
  });

  // 1. Exact full-name matches (longest first so "Mikal Bridges" and "Miles Bridges" both match cleanly)
  const sortedPlayers = [...enrichedPlayers].sort((a, b) => b.normalizedName.length - a.normalizedName.length);
  for (const p of sortedPlayers) {
    const candidateSet = new Set([
      p.normalizedName,
      p.noHyphenName,
      p.collapsedInitials,
      p.baseName,
      p.noHyphenBaseName,
      p.collapsedBase
    ].filter((c) => c && c.length >= 4 && c.includes(' ')));

    const candidates = Array.from(candidateSet).sort((a, b) => b.length - a.length);
    for (const cand of candidates) {
      const span = findUnconsumedPhrase(normPrompt, cand);
      if (span) {
        addPlayer(p, cand, span.start);
        markSpanConsumed(span.start, span.end);
        break;
      }
    }
  }

  // 2. Nicknames / shorthand
  const sortedNicknames = Object.keys(PLAYER_NICKNAMES).sort((a, b) => b.length - a.length);
  for (const nick of sortedNicknames) {
    const span = findUnconsumedPhrase(normPrompt, nick);
    if (span) {
      const targetName = PLAYER_NICKNAMES[nick];
      const player = enrichedPlayers.find(
        (p) => p.normalizedName === targetName || p.noHyphenName === targetName || p.baseName === targetName
      );
      if (player) {
        addPlayer(player, nick, span.start);
        markSpanConsumed(span.start, span.end);
      }
    }
  }

  // 3. Unique last-name matches (e.g., "Wembanyama", "Antetokounmpo", "Haliburton")
  for (const p of sortedPlayers) {
    if (matchedPlayerIds.has(p.id)) continue;
    if (!p.isUniqueLastName) continue;
    if (!p.lastName || p.lastName.length < 5) continue;
    if (AMBIGUOUS_SINGLE_WORDS.has(p.lastName)) continue;
    const span = findUnconsumedPhrase(normPrompt, p.lastName);
    if (span) {
      addPlayer(p, p.lastName, span.start);
      markSpanConsumed(span.start, span.end);
    }
  }

  // Sort matched players by their order of appearance in the prompt
  matchedPlayers.sort((a, b) => a.position - b.position);

  // 4. Resolve teams (3-letter codes + aliases + full team names)
  const matchedTeams = [];
  const matchedTeamCodes = new Set();
  const teamByCode = {};
  teams.forEach((t) => {
    teamByCode[t.team_code] = t;
  });

  const addTeam = (code, matchText, position) => {
    const team = teamByCode[code];
    if (!team || matchedTeamCodes.has(code)) return;
    matchedTeamCodes.add(code);
    matchedTeams.push({
      id: team.id,
      team_code: team.team_code,
      team_name: team.team_name,
      city: team.city,
      matchedBy: matchText,
      position
    });
  };

  // Match uppercase 3-letter team codes directly from original prompt (checking unconsumed spans)
  const rawUpperCodes = promptText.match(/\b[A-Z]{3}\b/g) || [];
  rawUpperCodes.forEach((code) => {
    if (teamByCode[code]) {
      const span = findUnconsumedPhrase(normPrompt, code.toLowerCase());
      if (span) {
        addTeam(code, code, span.start);
        markSpanConsumed(span.start, span.end);
      }
    }
  });

  // Match case-insensitive 3-letter team codes (excluding ambiguous English/stat words unless paired with vs/versus/compare)
  const hasCompareCue = /\b(vs\.?|versus|compare|comparison)\b/i.test(promptText);
  for (const t of teams) {
    if (matchedTeamCodes.has(t.team_code)) continue;
    const codeLower = (t.normalizedCode || t.team_code || '').toLowerCase();
    if (!codeLower || codeLower.length !== 3) continue;
    if (AMBIGUOUS_TEAM_CODES.has(codeLower) && !hasCompareCue) continue;
    const span = findUnconsumedPhrase(normPrompt, codeLower);
    if (span) {
      addTeam(t.team_code, codeLower, span.start);
      markSpanConsumed(span.start, span.end);
    }
  }

  // Match team aliases (nicknames & cities), skipping spans already consumed by player names (e.g. "P.J. Washington")
  const sortedAliases = Object.keys(TEAM_ALIASES).sort((a, b) => b.length - a.length);
  for (const alias of sortedAliases) {
    const span = findUnconsumedPhrase(normPrompt, alias);
    if (span) {
      const code = TEAM_ALIASES[alias];
      addTeam(code, alias, span.start);
      markSpanConsumed(span.start, span.end);
    }
  }

  // Match full team names from DB
  for (const t of teams) {
    if (t.normalizedName) {
      const span = findUnconsumedPhrase(normPrompt, t.normalizedName);
      if (span) {
        addTeam(t.team_code, t.normalizedName, span.start);
        markSpanConsumed(span.start, span.end);
      }
    }
  }

  matchedTeams.sort((a, b) => a.position - b.position);

  return {
    players: matchedPlayers,
    teams: matchedTeams,
    normalizedPrompt: normPrompt
  };
};

const resolveEntities = async (promptText) => {
  const { players, teams } = await loadEntities();
  return resolveEntitiesFromList(promptText, players, teams);
};

module.exports = {
  normalizeText,
  loadEntities,
  resolveEntities,
  resolveEntitiesFromList,
  PLAYER_NICKNAMES,
  TEAM_ALIASES
};
