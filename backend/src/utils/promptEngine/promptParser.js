/**
 * Deterministic Natural-Language Prompt Parser for NBA Custom Reports.
 * Parses free-form basketball queries into structured executable plans:
 *  - player_comparison  (e.g., "Compare Mikal Bridges and Miles Bridges' first five seasons")
 *  - team_comparison    (e.g., "Compare SAS and OKC over their last 10 games")
 *  - player_spotlight   (e.g., "Show Victor Wembanyama's last 10 games")
 *  - report_query       (e.g., "Top scorers > 25 PPG with > 60% TS and > 1.5 deflections")
 */

const WORD_NUMBERS = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  twentyfive: 25, thirty: 30
};

const normalizeWordNumbers = (text) => {
  return text.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty)\b/gi,
    (m) => String(WORD_NUMBERS[m.toLowerCase()] ?? m)
  );
};

// Comprehensive stat synonym catalog covering all 4 categories
// Ordered longest/most-specific phrases first to prevent partial collisions
const STAT_DEFINITIONS = [
  // Scoring Breakdown & Four Factors (16)
  { key: '%FGA 3PT', measure: 'both', aliases: ['%fga 3pt', '3pt attempt rate', '3p attempt rate', '3par', 'three point attempt rate', '3pt rate', 'three point rate'] },
  { key: '%PTS Midrange', measure: 'both', aliases: ['%pts midrange', 'midrange share', 'midrange %', 'midrange points %', 'mid-range %', 'midrange', 'mid-range'] },
  { key: '%PTS 3PT', measure: 'both', aliases: ['%pts 3pt', '3pt points %', 'three point scoring %', '3pt share'] },
  { key: '%PTS Paint', measure: 'both', aliases: ['%pts paint', 'paint points %', 'paint scoring %', 'paint share'] },
  { key: '%PTS Fast Break', measure: 'both', aliases: ['%pts fast break', 'fast break %', 'fast break share'] },
  { key: '%PTS FT', measure: 'both', aliases: ['%pts ft', 'free throw scoring %', 'ft points %'] },
  { key: '%PTS Off TOV', measure: 'both', aliases: ['%pts off tov', 'pts off tov %'] },
  { key: '%AST FGM', measure: 'both', aliases: ['%ast fgm', 'assisted fgm', 'assisted fg%', 'assisted %', 'catch and shoot %'] },
  { key: '%UAST FGM', measure: 'both', aliases: ['%uast fgm', 'unassisted fgm', 'unassisted fg%', 'unassisted %', 'unassisted', 'self-created', 'self creation', 'self-creators'] },
  { key: '%AST 3PM', measure: 'both', aliases: ['%ast 3pm', 'assisted 3pm', 'assisted threes', 'assisted 3pt'] },
  { key: '%UAST 2PM', measure: 'both', aliases: ['%uast 2pm', 'unassisted 2pm', 'unassisted twos', 'unassisted 2pt'] },
  { key: 'Opp FTA Rate', measure: 'both', aliases: ['opp fta rate', 'opponent fta rate', 'opponent free throw rate'] },
  { key: 'FTA Rate', measure: 'both', aliases: ['fta rate', 'free throw attempt rate', 'free throw rate', 'ftr'] },
  { key: 'Opp eFG%', measure: 'both', aliases: ['opp efg%', 'opp efg', 'opponent efg%', 'opponent efg', 'opponent effective fg%'] },
  { key: 'Opp TOV%', measure: 'both', aliases: ['opp tov%', 'opp tov', 'opponent turnover %', 'opponent tov%', 'forced turnover %'] },
  { key: 'Opp OREB%', measure: 'both', aliases: ['opp oreb%', 'opp oreb', 'opponent offensive rebound %', 'opponent oreb%'] },

  // Hustle, Misc & Tracking
  { key: 'Opp Paint PTS', measure: 'Teams', aliases: ['opp paint pts', 'opponent paint points', 'opponent paint pts', 'paint points allowed'] },
  { key: 'Opp Fast Break PTS', measure: 'Teams', aliases: ['opp fast break pts', 'opponent fast break points', 'fast break points allowed'] },
  { key: 'Paint PTS', measure: 'both', aliases: ['paint pts', 'paint points', 'points in the paint', 'pitp', 'paint scoring'] },
  { key: 'Fast Break PTS', measure: 'both', aliases: ['fast break pts', 'fast break points', 'transition points', 'fast break'] },
  { key: 'Second Chance PTS', measure: 'both', aliases: ['second chance pts', 'second chance points', '2nd chance pts', '2nd chance points'] },
  { key: 'PTS Off TOV', measure: 'both', aliases: ['pts off tov', 'points off turnovers', 'points off tov'] },
  { key: 'Fouls Drawn', measure: 'Players', aliases: ['fouls drawn', 'drawn fouls'] },
  { key: 'Contested FG%', measure: 'Players', aliases: ['contested fg%', 'contested fg'] },
  { key: 'Contested Shots', measure: 'both', aliases: ['contested shots', 'contests'] },
  { key: 'Deflections', measure: 'both', aliases: ['deflections', 'deflection'] },
  { key: 'Charges Drawn', measure: 'Players', aliases: ['charges drawn', 'charges'] },
  { key: 'Screen Assists', measure: 'both', aliases: ['screen assists', 'screen ast'] },
  { key: 'Loose Balls', measure: 'both', aliases: ['loose balls recovered', 'loose balls'] },
  { key: 'Box Outs', measure: 'both', aliases: ['box outs', 'boxouts'] },
  { key: 'Secondary AST', measure: 'Players', aliases: ['secondary assists', 'secondary ast', 'hockey assists'] },
  { key: 'Rim DFG%', measure: 'Players', aliases: ['rim dfg%', 'rim dfg', 'rim defense', 'rim fg%', 'defended at rim'] },
  { key: 'Touches', measure: 'both', aliases: ['touches'] },
  { key: 'Passes', measure: 'both', aliases: ['passes'] },
  { key: 'Distance', measure: 'Players', aliases: ['distance'] },
  { key: 'Speed', measure: 'Players', aliases: ['speed'] },

  // Advanced
  { key: 'Offensive Rating', measure: 'both', aliases: ['offensive rating', 'off rating', 'ortg'] },
  { key: 'Defensive Rating', measure: 'both', aliases: ['defensive rating', 'def rating', 'drtg'] },
  { key: 'Net Rating', measure: 'both', aliases: ['net rating', 'net rtg', 'nrtg'] },
  { key: 'True Shooting %', measure: 'both', aliases: ['true shooting percentage', 'true shooting %', 'true shooting', 'ts%', 'ts pct', 'ts'] },
  { key: 'Effective FG%', measure: 'both', aliases: ['effective field goal percentage', 'effective fg%', 'effective field goal %', 'efg%', 'efg'] },
  { key: 'Usage %', measure: 'Players', aliases: ['usage percentage', 'usage %', 'usage rate', 'usage', 'usg%', 'usg'] },
  { key: 'Assist Turnover Ratio', measure: 'both', aliases: ['assist turnover ratio', 'assist to turnover', 'ast/tov', 'ast/to'] },
  { key: 'Assist Ratio', measure: 'Players', aliases: ['assist ratio'] },
  { key: 'Assist %', measure: 'both', aliases: ['assist %', 'assist percentage', 'ast%'] },
  { key: 'Offensive Rebound %', measure: 'both', aliases: ['offensive rebound %', 'oreb%', 'orb%'] },
  { key: 'Defensive Rebound %', measure: 'both', aliases: ['defensive rebound %', 'dreb%', 'drb%'] },
  { key: 'Rebound %', measure: 'both', aliases: ['rebound %', 'reb%'] },
  { key: 'Turnover %', measure: 'both', aliases: ['turnover %', 'tov%'] },
  { key: 'PIE', measure: 'both', aliases: ['pie', 'player impact estimate'] },
  { key: 'Pace', measure: 'both', aliases: ['pace'] },

  // Traditional
  { key: 'Games Played', measure: 'both', aliases: ['games played', 'gp'] },
  { key: 'Win %', measure: 'Teams', aliases: ['win %', 'win percentage', 'winning percentage'] },
  { key: 'Wins', measure: 'Teams', aliases: ['wins'] },
  { key: 'Losses', measure: 'Teams', aliases: ['losses'] },
  { key: 'MINS', measure: 'Players', aliases: ['minutes per game', 'minutes', 'mins', 'mpg'] },
  { key: 'FG%', measure: 'both', aliases: ['field goal %', 'field goal percentage', 'fg%', 'fg pct', 'fg percentage'] },
  { key: '3P%', measure: 'both', aliases: ['three point percentage', 'three-point percentage', '3 point percentage', '3-point percentage', '3pt percentage', '3p percentage', 'three point %', 'three-point %', '3 point %', '3-point %', '3pt%', '3p%', '3pt pct', 'from 3-point range', 'from three-point range', 'from three', 'from deep', 'from downtown', 'from 3'] },
  { key: 'FT%', measure: 'both', aliases: ['free throw %', 'free throw percentage', 'ft%', 'ft pct', 'ft percentage'] },
  { key: '3PM', measure: 'both', aliases: ['threes made', '3 pointers made', '3pm', '3pt made', 'threes'] },
  { key: '3PA', measure: 'both', aliases: ['threes attempted', '3 pointers attempted', 'three point attempts', 'three-point attempts', '3 point attempts', '3-point attempts', '3pt attempts', '3pa'] },
  { key: 'FGM', measure: 'both', aliases: ['field goals made', 'fgm'] },
  { key: 'FGA', measure: 'both', aliases: ['field goals attempted', 'fga'] },
  { key: 'FTM', measure: 'both', aliases: ['free throws made', 'ftm'] },
  { key: 'FTA', measure: 'both', aliases: ['free throws attempted', 'fta'] },
  { key: 'OREB', measure: 'both', aliases: ['offensive rebounds', 'oreb', 'orb'] },
  { key: 'DREB', measure: 'both', aliases: ['defensive rebounds', 'dreb', 'drb'] },
  { key: 'REB', measure: 'both', aliases: ['rebounds per game', 'rebounds', 'rebound', 'rpg', 'reb'] },
  { key: 'AST', measure: 'both', aliases: ['assists per game', 'assists', 'apg', 'ast'] },
  { key: 'STL', measure: 'both', aliases: ['steals per game', 'steals', 'spg', 'stl'] },
  { key: 'BLK', measure: 'both', aliases: ['blocks per game', 'blocks', 'bpg', 'blk'] },
  { key: 'TOV', measure: 'both', aliases: ['turnovers per game', 'turnovers', 'turnover', 'tpg', 'tov'] },
  { key: 'PF', measure: 'Players', aliases: ['personal fouls', 'fouls', 'pf'] },
  { key: '+/-', measure: 'both', aliases: ['plus minus', 'plus/minus', '+/-'] },
  { key: 'PTS', measure: 'both', aliases: ['points per game', 'points', 'ppg', 'pts', 'scoring'] },
  { key: 'Age', measure: 'Players', aliases: ['age', 'years old'] }
];

// Qualitative preset archetypes when user asks for "best ___" without explicit numbers
const QUALITATIVE_ARCHETYPES = [
  {
    pattern: /\b(3[- ]?point|three[- ]?point|3pt|perimeter)\s+(shooters?|shooting)\b/i,
    measure: 'Players',
    filters: [{ type: '3PA', operator: 'greater than', value: '3' }],
    sortConfig: { column: '3P%', direction: 'desc' },
    title: 'Top 3-Point Shooters (3+ 3PA)'
  },
  {
    pattern: /\b(rim protectors?|shot blockers?)\b/i,
    measure: 'Players',
    filters: [
      { type: 'BLK', operator: 'greater than', value: '1' },
      { type: 'Rim DFG%', operator: 'greater than', value: '0' }
    ],
    sortConfig: { column: 'Rim DFG%', direction: 'asc' },
    title: 'Top Rim Protectors (1+ BLK, Lowest Rim DFG%)'
  },
  {
    pattern: /\b(self[- ]?creators?|iso scorers?|shot creators?)\b/i,
    measure: 'Players',
    filters: [
      { type: 'PTS', operator: 'greater than', value: '15' },
      { type: '%UAST FGM', operator: 'greater than', value: '40' }
    ],
    sortConfig: { column: '%UAST FGM', direction: 'desc' },
    title: 'Top Self-Creators (15+ PPG, >40% Unassisted FGM)'
  },
  {
    pattern: /\b(paint scorers?|interior scorers?|inside scorers?)\b/i,
    measure: 'Players',
    filters: [{ type: 'Paint PTS', operator: 'greater than', value: '8' }],
    sortConfig: { column: 'Paint PTS', direction: 'desc' },
    title: 'Top Paint Scorers'
  },
  {
    pattern: /\b(hustle players?|defensive disruptors?|deflections? leaders?)\b/i,
    measure: 'Players',
    filters: [{ type: 'Deflections', operator: 'greater than', value: '1.5' }],
    sortConfig: { column: 'Deflections', direction: 'desc' },
    title: 'Top Hustle & Deflection Leaders'
  },
  {
    pattern: /\b(efficient scorers?|most efficient)\b/i,
    measure: 'Players',
    filters: [
      { type: 'PTS', operator: 'greater than', value: '15' },
      { type: 'True Shooting %', operator: 'greater than', value: '60' }
    ],
    sortConfig: { column: 'True Shooting %', direction: 'desc' },
    title: 'Most Efficient Scorers (15+ PPG, >60% TS%)'
  },
  {
    pattern: /\b(playmakers?|passers?|facilitators?)\b/i,
    measure: 'Players',
    filters: [{ type: 'AST', operator: 'greater than', value: '5' }],
    sortConfig: { column: 'AST', direction: 'desc' },
    title: 'Top Playmakers (5+ APG)'
  },
  {
    pattern: /\b(defensive teams?|best defenses?|top defenses?)\b/i,
    measure: 'Teams',
    filters: [{ type: 'Defensive Rating', operator: 'greater than', value: '0' }],
    sortConfig: { column: 'Defensive Rating', direction: 'asc' },
    title: 'Top Defensive Teams (Lowest DRTG)'
  },
  {
    pattern: /\b(offensive teams?|best offenses?|top offenses?)\b/i,
    measure: 'Teams',
    filters: [{ type: 'Offensive Rating', operator: 'greater than', value: '0' }],
    sortConfig: { column: 'Offensive Rating', direction: 'desc' },
    title: 'Top Offensive Teams (Highest ORTG)'
  },
  {
    pattern: /\b(mid[- ]?range)\s+(scorers?|shooters?|specialists?)\b/i,
    measure: 'Players',
    filters: [{ type: '%PTS Midrange', operator: 'greater than', value: '0' }],
    sortConfig: { column: '%PTS Midrange', direction: 'desc' },
    title: 'Top Midrange Scorers (%PTS Midrange)'
  },
  {
    pattern: /\b(scorers?|scoring leaders?)\b/i,
    measure: 'Players',
    filters: [{ type: 'PTS', operator: 'greater than', value: '15' }],
    sortConfig: { column: 'PTS', direction: 'desc' },
    title: 'Top Scorers'
  }
];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasStatAlias = (text, alias) => {
  const re = new RegExp(`(?:^|[^a-z0-9%])${escapeRegex(alias)}(?:$|[^a-z0-9%])`, 'i');
  return re.test(text);
};

const extractCareerScope = (text) => {
  const lower = normalizeWordNumbers(text.toLowerCase());
  const seasonType = /\b(playoffs?|postseason)\b/i.test(lower) ? 'playoffs' : 'regular';

  const firstMatch = lower.match(/\bfirst\s+(\d+)\s+(?:(?:regular|playoff|postseason)\s+)?(?:seasons?|years?)\b/i);
  if (firstMatch) {
    return { mode: 'first_n', count: parseInt(firstMatch[1], 10), seasonType, label: `First ${firstMatch[1]} Seasons (${seasonType === 'playoffs' ? 'Playoffs' : 'Regular Season'})` };
  }

  const lastMatch = lower.match(/\b(?:last|past|recent)\s+(\d+)\s+(?:(?:regular|playoff|postseason)\s+)?(?:seasons?|years?)\b/i);
  if (lastMatch) {
    return { mode: 'last_n', count: parseInt(lastMatch[1], 10), seasonType, label: `Last ${lastMatch[1]} Seasons (${seasonType === 'playoffs' ? 'Playoffs' : 'Regular Season'})` };
  }

  const rookieMatch = lower.match(/\brookie\s+(?:season|year)\b/i);
  if (rookieMatch) {
    return { mode: 'first_n', count: 1, seasonType, label: `Rookie Season (${seasonType === 'playoffs' ? 'Playoffs' : 'Regular Season'})` };
  }

  const hasCurrentSeasonCue = /\b(this season|current season|2026-27|2026|last \d+ games|past \d+ games|home games|away games|this year|deflections|paint pts|rim dfg|unassisted|touches)\b/i.test(lower);
  const hasCareerCue = /\b(career|seasons|all[- ]?time|playoffs?|postseason|progression|trajectory|history)\b/i.test(lower);

  if (hasCurrentSeasonCue && !hasCareerCue) {
    return { mode: 'current_season', count: null, seasonType: 'regular', label: '2026-27 Season' };
  }

  return { mode: 'all_seasons', count: null, seasonType, label: seasonType === 'playoffs' ? 'Career Playoffs' : 'Career (Regular Season)' };
};

const extractOrganizer = (text) => {
  const lower = normalizeWordNumbers(text.toLowerCase());

  const lastGames = lower.match(/\b(?:last|past|recent)\s+(\d+)\s+games?\b/i);
  if (lastGames) {
    return { type: 'last_games', value: Math.max(1, Math.min(82, parseInt(lastGames[1], 10))) };
  }

  const lastDays = lower.match(/\b(?:last|past)\s+(\d+)\s+days?\b/i);
  if (lastDays) {
    return { type: 'last_period', value: parseInt(lastDays[1], 10), period: 'days' };
  }

  const lastWeeks = lower.match(/\b(?:last|past)\s+(\d+)\s+weeks?\b/i);
  if (lastWeeks) {
    return { type: 'last_period', value: parseInt(lastWeeks[1], 10), period: 'weeks' };
  }

  const lastMonths = lower.match(/\b(?:last|past)\s+(\d+)\s+months?\b/i);
  if (lastMonths) {
    return { type: 'last_period', value: parseInt(lastMonths[1], 10), period: 'months' };
  }

  if (/\b(?:last|past)\s+week\b/i.test(lower)) {
    return { type: 'last_period', value: 1, period: 'weeks' };
  }

  if (/\b(?:last|past)\s+month\b/i.test(lower)) {
    return { type: 'last_period', value: 1, period: 'months' };
  }

  if (/\b(home games?|home teams?|at home)\b/i.test(lower)) {
    return { type: 'home_away', gameType: 'home' };
  }

  if (/\b(away games?|away teams?|on the road|road games?)\b/i.test(lower)) {
    return { type: 'home_away', gameType: 'away' };
  }

  return { type: 'all_games' };
};

const extractLimit = (text) => {
  const lower = normalizeWordNumbers(text.toLowerCase());
  const m = lower.match(/\b(?:top|best|first|bottom|worst)\s+(\d+)\b/i);
  if (m) {
    return Math.max(1, Math.min(100, parseInt(m[1], 10)));
  }
  return 25;
};

const LOWER_IS_BETTER_STATS = new Set([
  'Defensive Rating',
  'Opp eFG%',
  'Opp Paint PTS',
  'Opp Fast Break PTS',
  'Opp FTA Rate',
  'Opp OREB%',
  'Rim DFG%',
  'TOV',
  'Turnover %'
]);

const STAT_WORD_FOLLOWING_RE = /^\s*(?:%|ppg|pts|points?|apg|ast|assists?|rpg|reb|rebounds?|mpg|mins?|minutes?|fg%?|3p%?|3pt%?|ft%?|ts%?|efg%?|tov%?|turnovers?|stl|steals?|blk|blocks?|wins?|losses?|games?|gp|usage|usg%?|pace|ortg|drtg|net|paint|deflections?|attempts?|threes?|shots?|touches|passes|fouls?|charges?|screens?|box|oreb|dreb|pie|plus)\b/i;

const extractNumericFilters = (text, measure) => {
  const normalized = normalizeWordNumbers(text);
  const filters = [];
  const usedTypes = new Set();
  const consumedSpans = [];

  const isSpanConsumed = (start, end) =>
    consumedSpans.some(([s, e]) => start < e && end > s);

  const markSpanConsumed = (start, end) => {
    consumedSpans.push([start, end]);
  };

  const matchUnconsumed = (re) => {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const globalRe = new RegExp(re.source, flags);
    let m;
    while ((m = globalRe.exec(normalized)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!isSpanConsumed(start, end)) {
        return { match: m, start, end };
      }
    }
    return null;
  };

  const mapStatKey = (key) => {
    if (measure === 'Teams' && key === 'PTS') return 'Points';
    return key;
  };

  // Qualitative +/- filters: "negative plus minus" / "positive plus minus"
  const negPm = matchUnconsumed(/\bnegative\s+(?:plus[- /]?minus|\+\/-)(?![a-z0-9%])/i);
  if (negPm) {
    filters.push({ type: '+/-', operator: 'less than', value: '0' });
    usedTypes.add('+/-');
    markSpanConsumed(negPm.start, negPm.end);
  } else {
    const posPm = matchUnconsumed(/\bpositive\s+(?:plus[- /]?minus|\+\/-)(?![a-z0-9%])/i);
    if (posPm) {
      filters.push({ type: '+/-', operator: 'greater than', value: '0' });
      usedTypes.add('+/-');
      markSpanConsumed(posPm.start, posPm.end);
    }
  }

  const B_START = '(?<![a-z0-9%])';
  const B_END = '(?![a-z0-9%])';
  const NUM = '(-?\\d+(?:\\.\\d+)?)';

  for (const stat of STAT_DEFINITIONS) {
    if (stat.measure !== 'both' && stat.measure !== measure) continue;
    const mappedKey = mapStatKey(stat.key);
    if (usedTypes.has(mappedKey)) continue;

    // Sort aliases longest first within each stat definition
    const sortedAliases = [...stat.aliases].sort((a, b) => b.length - a.length);

    for (const alias of sortedAliases) {
      const esc = escapeRegex(alias);

      // Pattern A1: "<stat> between X and Y" (including negative numbers)
      const betweenAfter = new RegExp(
        `${B_START}${esc}${B_END}(?:\\s+(?:is|of|averaging|with|ranging))?\\s*\\bbetween\\s+${NUM}%?\\s+(?:and|to|-)\\s+${NUM}%?`,
        'i'
      );
      const mBetweenAfter = matchUnconsumed(betweenAfter);
      if (mBetweenAfter) {
        filters.push({ type: mappedKey, operator: 'between', value: mBetweenAfter.match[1], value2: mBetweenAfter.match[2] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mBetweenAfter.start, mBetweenAfter.end);
        break;
      }

      // Pattern A2: "between X and Y <stat>" (including negative numbers)
      const betweenBefore = new RegExp(
        `\\bbetween\\s+${NUM}%?\\s+(?:and|to|-)\\s+${NUM}%?\\s*(?:in\\s+|of\\s+)?${esc}${B_END}`,
        'i'
      );
      const mBetweenBefore = matchUnconsumed(betweenBefore);
      if (mBetweenBefore) {
        filters.push({ type: mappedKey, operator: 'between', value: mBetweenBefore.match[1], value2: mBetweenBefore.match[2] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mBetweenBefore.start, mBetweenBefore.end);
        break;
      }

      // Pattern N1: Negated LT — "no more than X" / "not more than X" / "no greater than X" -> less than
      const negLtAfter = new RegExp(
        `${B_START}${esc}\\s*(?:is\\s+|of\\s+)?(?:no|not)\\s+(?:more|greater)\\s+than\\s+${NUM}%?`,
        'i'
      );
      const mNegLtAfter = matchUnconsumed(negLtAfter);
      if (mNegLtAfter) {
        filters.push({ type: mappedKey, operator: 'less than', value: mNegLtAfter.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mNegLtAfter.start, mNegLtAfter.end);
        break;
      }

      const negLtBefore = new RegExp(
        `\\b(?:no|not)\\s+(?:more|greater)\\s+than\\s+${NUM}%?\\s*(?:in\\s+)?${esc}${B_END}`,
        'i'
      );
      const mNegLtBefore = matchUnconsumed(negLtBefore);
      if (mNegLtBefore) {
        filters.push({ type: mappedKey, operator: 'less than', value: mNegLtBefore.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mNegLtBefore.start, mNegLtBefore.end);
        break;
      }

      // Pattern N2: Negated GT — "no less than X" / "not less than X" / "no fewer than X" -> greater than
      const negGtAfter = new RegExp(
        `${B_START}${esc}\\s*(?:is\\s+|of\\s+)?(?:no|not)\\s+(?:less|fewer)\\s+than\\s+${NUM}%?`,
        'i'
      );
      const mNegGtAfter = matchUnconsumed(negGtAfter);
      if (mNegGtAfter) {
        filters.push({ type: mappedKey, operator: 'greater than', value: mNegGtAfter.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mNegGtAfter.start, mNegGtAfter.end);
        break;
      }

      const negGtBefore = new RegExp(
        `\\b(?:no|not)\\s+(?:less|fewer)\\s+than\\s+${NUM}%?\\s*(?:in\\s+)?${esc}${B_END}`,
        'i'
      );
      const mNegGtBefore = matchUnconsumed(negGtBefore);
      if (mNegGtBefore) {
        filters.push({ type: mappedKey, operator: 'greater than', value: mNegGtBefore.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mNegGtBefore.start, mNegGtBefore.end);
        break;
      }

      // Pattern B1: "<stat> (> | >= | over | above | more than | at least | greater than) X"
      const gtAfter = new RegExp(
        `${B_START}${esc}\\s*(?:is\\s+|of\\s+)?(>=|>|over|above|more than|at least|greater than)\\s*${NUM}%?`,
        'i'
      );
      const mGtAfter = matchUnconsumed(gtAfter);
      if (mGtAfter) {
        filters.push({ type: mappedKey, operator: 'greater than', value: mGtAfter.match[2] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mGtAfter.start, mGtAfter.end);
        break;
      }

      // Pattern B2: "<stat> X or more" / "<stat> X+"
      const gtOrMoreAfter = new RegExp(
        `${B_START}${esc}\\s*(?:is\\s+|of\\s+)?${NUM}%?(?:\\s+or\\s+more|\\+)`,
        'i'
      );
      const mGtOrMoreAfter = matchUnconsumed(gtOrMoreAfter);
      if (mGtOrMoreAfter) {
        filters.push({ type: mappedKey, operator: 'greater than', value: mGtOrMoreAfter.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mGtOrMoreAfter.start, mGtOrMoreAfter.end);
        break;
      }

      // Pattern C1: "(> | >= | over | above | more than | at least | greater than) X <stat>"
      const gtBefore = new RegExp(
        `(>=|>|over|above|more than|at least|greater than)\\s*${NUM}%?\\s*(?:in\\s+)?${esc}${B_END}`,
        'i'
      );
      const mGtBefore = matchUnconsumed(gtBefore);
      if (mGtBefore) {
        filters.push({ type: mappedKey, operator: 'greater than', value: mGtBefore.match[2] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mGtBefore.start, mGtBefore.end);
        break;
      }

      // Pattern C2: "X+ <stat>" or "X or more <stat>"
      const plusBefore = new RegExp(
        `(?<![a-z0-9%-])${NUM}%?(?:\\+|\\s+or\\s+more)\\s*(?:in\\s+)?${esc}${B_END}`,
        'i'
      );
      const mPlusBefore = matchUnconsumed(plusBefore);
      if (mPlusBefore) {
        filters.push({ type: mappedKey, operator: 'greater than', value: mPlusBefore.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mPlusBefore.start, mPlusBefore.end);
        break;
      }

      // Pattern D1: "<stat> (< | <= | under | below | less than | at most | fewer than) X"
      const ltAfter = new RegExp(
        `${B_START}${esc}\\s*(?:is\\s+|of\\s+)?(<=|<|under|below|less than|at most|fewer than)\\s*${NUM}%?`,
        'i'
      );
      const mLtAfter = matchUnconsumed(ltAfter);
      if (mLtAfter) {
        filters.push({ type: mappedKey, operator: 'less than', value: mLtAfter.match[2] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mLtAfter.start, mLtAfter.end);
        break;
      }

      // Pattern D2: "<stat> X or fewer" / "<stat> X or less"
      const ltOrFewerAfter = new RegExp(
        `${B_START}${esc}\\s*(?:is\\s+|of\\s+)?${NUM}%?\\s+or\\s+(?:fewer|less)\\b`,
        'i'
      );
      const mLtOrFewerAfter = matchUnconsumed(ltOrFewerAfter);
      if (mLtOrFewerAfter) {
        filters.push({ type: mappedKey, operator: 'less than', value: mLtOrFewerAfter.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mLtOrFewerAfter.start, mLtOrFewerAfter.end);
        break;
      }

      // Pattern E1: "(< | <= | under | below | less than | at most | fewer than) X <stat>"
      const ltBefore = new RegExp(
        `(<=|<|under|below|less than|at most|fewer than)\\s*${NUM}%?\\s*(?:in\\s+)?${esc}${B_END}`,
        'i'
      );
      const mLtBefore = matchUnconsumed(ltBefore);
      if (mLtBefore) {
        filters.push({ type: mappedKey, operator: 'less than', value: mLtBefore.match[2] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mLtBefore.start, mLtBefore.end);
        break;
      }

      // Pattern E2: "X or fewer <stat>" / "X or less <stat>"
      const ltOrFewerBefore = new RegExp(
        `(?<![a-z0-9%-])${NUM}%?\\s+or\\s+(?:fewer|less)\\s+(?:in\\s+)?${esc}${B_END}`,
        'i'
      );
      const mLtOrFewerBefore = matchUnconsumed(ltOrFewerBefore);
      if (mLtOrFewerBefore) {
        filters.push({ type: mappedKey, operator: 'less than', value: mLtOrFewerBefore.match[1] });
        usedTypes.add(mappedKey);
        markSpanConsumed(mLtOrFewerBefore.start, mLtOrFewerBefore.end);
        break;
      }
    }
  }

  // Contextual "attempts" after 3-point shooting phrasing (e.g., "shooting over 40% from 3 on at least 6 attempts")
  if (
    !usedTypes.has('3PA') &&
    (usedTypes.has('3P%') || /\b(from 3|from three|from deep|from downtown|3p%|3pt|three[- ]?point|3[- ]?point)\b/i.test(normalized))
  ) {
    const attNegLt = matchUnconsumed(/\b(?:no|not)\s+(?:more|greater)\s+than\s+(\d+(?:\.\d+)?)\s+attempts?\b/i);
    const attGt = !attNegLt && matchUnconsumed(/(>=|>|over|above|more than|at least|greater than)\s*(\d+(?:\.\d+)?)\s+attempts?\b/i);
    const attPlus = !attNegLt && !attGt && matchUnconsumed(/(?<![a-z0-9%-])(\d+(?:\.\d+)?)(?:\+|\s+or\s+more)\s+attempts?\b/i);
    const attLt = !attNegLt && !attGt && !attPlus && matchUnconsumed(/(<=|<|under|below|less than|at most|fewer than)\s*(\d+(?:\.\d+)?)\s+attempts?\b/i);
    if (attNegLt) {
      filters.push({ type: '3PA', operator: 'less than', value: attNegLt.match[1] });
      usedTypes.add('3PA');
      markSpanConsumed(attNegLt.start, attNegLt.end);
    } else if (attGt) {
      filters.push({ type: '3PA', operator: 'greater than', value: attGt.match[2] });
      usedTypes.add('3PA');
      markSpanConsumed(attGt.start, attGt.end);
    } else if (attPlus) {
      filters.push({ type: '3PA', operator: 'greater than', value: attPlus.match[1] });
      usedTypes.add('3PA');
      markSpanConsumed(attPlus.start, attPlus.end);
    } else if (attLt) {
      filters.push({ type: '3PA', operator: 'less than', value: attLt.match[2] });
      usedTypes.add('3PA');
      markSpanConsumed(attLt.start, attLt.end);
    }
  }

  // Special Age shorthand (Players only, never falsely matching stat thresholds like "averaging under 25 PPG")
  if (measure === 'Players' && !usedTypes.has('Age')) {
    const explicitYounger = matchUnconsumed(/\b(?:younger than\s+(\d{2})|(\d{2})\s+(?:and|or)\s+younger)\b/i);
    const explicitOlder = !explicitYounger && matchUnconsumed(/\b(?:older than\s+(\d{2})|(\d{2})\s+(?:and|or)\s+older)\b/i);
    if (explicitYounger) {
      const val = explicitYounger.match[1] || explicitYounger.match[2];
      const n = parseInt(val, 10);
      if (n >= 18 && n <= 45) {
        filters.push({ type: 'Age', operator: 'less than', value: val });
        usedTypes.add('Age');
        markSpanConsumed(explicitYounger.start, explicitYounger.end);
      }
    } else if (explicitOlder) {
      const val = explicitOlder.match[1] || explicitOlder.match[2];
      const n = parseInt(val, 10);
      if (n >= 18 && n <= 45) {
        filters.push({ type: 'Age', operator: 'greater than', value: val });
        usedTypes.add('Age');
        markSpanConsumed(explicitOlder.start, explicitOlder.end);
      }
    } else {
      // "under XX" as Age ONLY when not consumed by a stat filter and NOT followed by a stat word or %
      const ageUnder = matchUnconsumed(/\bunder\s+(\d{2})\b/i);
      if (ageUnder) {
        const val = ageUnder.match[1];
        const n = parseInt(val, 10);
        const after = normalized.slice(ageUnder.end);
        const before = normalized.slice(Math.max(0, ageUnder.start - 25), ageUnder.start);
        if (
          n >= 18 && n <= 45 &&
          !STAT_WORD_FOLLOWING_RE.test(after) &&
          !/\b(averaging|scoring|shooting|allowing|holding|opponents?)\s*$/i.test(before)
        ) {
          filters.push({ type: 'Age', operator: 'less than', value: val });
          usedTypes.add('Age');
          markSpanConsumed(ageUnder.start, ageUnder.end);
        }
      }

      // "players over XX" as Age ONLY when preceded by "players" and NOT followed by a stat word or %
      if (!usedTypes.has('Age')) {
        const playersOver = matchUnconsumed(/\bplayers?\s+over\s+(\d{2})\b/i);
        if (playersOver) {
          const val = playersOver.match[1];
          const n = parseInt(val, 10);
          const after = normalized.slice(playersOver.end);
          if (n >= 18 && n <= 45 && !STAT_WORD_FOLLOWING_RE.test(after)) {
            filters.push({ type: 'Age', operator: 'greater than', value: val });
            usedTypes.add('Age');
            markSpanConsumed(playersOver.start, playersOver.end);
          }
        }
      }
    }
  }

  return filters;
};

const resolveSortColumn = (key, measure) => {
  if (measure === 'Teams' && key === 'PTS') return 'Points';
  if (measure === 'Players' && key === 'Points') return 'PTS';
  return key;
};

const resolveSortDirection = (col, cueText, fullLower) => {
  const isLowerBetter = LOWER_IS_BETTER_STATS.has(col);
  const isExplicitLow = /\b(lowest|fewest|least|smallest)\b/i.test(cueText);
  const isExplicitHigh = /\b(highest|most)\b/i.test(cueText);
  const isWorst = /\b(worst|bottom)\b/i.test(cueText) || (!isExplicitLow && !isExplicitHigh && /\b(worst|bottom)\b/i.test(fullLower));
  const isBest = /\b(best|top)\b/i.test(cueText);

  if (isExplicitLow) return 'asc';
  if (isExplicitHigh) return 'desc';
  if (isWorst) return isLowerBetter ? 'desc' : 'asc';
  if (isBest) return isLowerBetter ? 'asc' : 'desc';
  return isLowerBetter ? 'asc' : 'desc';
};

const findEarliestStatInPhrase = (phrase, measure) => {
  let best = null;
  for (const stat of STAT_DEFINITIONS) {
    if (stat.measure !== 'both' && stat.measure !== measure) continue;
    for (const alias of stat.aliases) {
      const re = new RegExp(`(?<![a-z0-9%])${escapeRegex(alias)}(?![a-z0-9%])`, 'i');
      const m = phrase.match(re);
      if (m) {
        const idx = m.index;
        const len = m[0].length;
        if (!best || idx < best.idx || (idx === best.idx && len > best.len)) {
          best = { key: stat.key, idx, len };
        }
      }
    }
  }
  return best ? best.key : null;
};

const detectSortConfig = (text, measure, filters) => {
  const lower = normalizeWordNumbers(text.toLowerCase());

  // Explicit sort/superlative cues:
  // "sort by X", "ranked by X", "leaders in X", "top/bottom/best/worst N [players/teams] [in/by] X", "highest/lowest/fewest/least/most/best/worst X"
  const sortCueMatch = lower.match(
    /\b(sort(?:ed)?\s+by|rank(?:ed)?\s+by|leaders?\s+in|(?:top|bottom|best|worst)\s+\d+\s+(?:(?:players?|teams?)\s+(?:in|by)\s+)?|most|highest|lowest|fewest|least|best|worst)\s*([a-z0-9%\s/-]{2,60})/i
  );
  if (sortCueMatch) {
    const cueText = sortCueMatch[1];
    // Trim phrase before filter/scope clauses so we sort by the requested metric, not a secondary filter
    const rawPhrase = sortCueMatch[2];
    const clauseBreak = rawPhrase.search(/\b(?:with|averaging|shooting\s+(?:over|under|above|below|at\s+least|more\s+than|less\s+than|>|<|\d)|holding|where|having|who|over\s+the|in\s+the|at\s+home|on\s+the\s+road|last\s+\d+)\b/i);
    const phrase = clauseBreak !== -1 ? rawPhrase.slice(0, clauseBreak) : rawPhrase;

    const matchedKey = findEarliestStatInPhrase(phrase, measure);
    if (matchedKey) {
      const col = resolveSortColumn(matchedKey, measure);
      const dir = resolveSortDirection(col, cueText, lower);
      return { column: col, direction: dir };
    }
  }

  // Otherwise sort by the first numeric stat filter
  const firstStatFilter = filters.find((f) => !['Team', 'Age', 'Games Played'].includes(f.type));
  if (firstStatFilter) {
    const col = resolveSortColumn(firstStatFilter.type, measure);
    const dir = resolveSortDirection(col, '', lower);
    return { column: col, direction: dir };
  }

  return measure === 'Teams'
    ? { column: 'Wins', direction: /\b(worst|bottom|fewest|lowest)\b/i.test(lower) ? 'asc' : 'desc' }
    : { column: 'PTS', direction: /\b(worst|bottom|fewest|lowest)\b/i.test(lower) ? 'asc' : 'desc' };
};

const formatOrganizerScopeLabel = (organizer) => {
  if (!organizer || organizer.type === 'all_games') return '2026-27 Season';
  if (organizer.type === 'home_away') {
    return organizer.gameType === 'home' ? 'Home Games' : 'Away Games';
  }
  if (organizer.type === 'last_games') {
    return `Last ${organizer.value} Games`;
  }
  if (organizer.type === 'last_period') {
    return `Last ${organizer.value} ${organizer.period}`;
  }
  return organizer.type.replace('_', ' ');
};

/**
 * Main parse entry point.
 * @param {string} promptText - Raw user prompt
 * @param {{ players: Array, teams: Array }} resolved - Output of entityResolver
 */
const parsePrompt = (promptText, resolved = { players: [], teams: [] }) => {
  const raw = (promptText || '').trim();
  const lower = normalizeWordNumbers(raw.toLowerCase());
  const players = resolved.players || [];
  const teams = resolved.teams || [];

  const hasCompareCue = /\b(compare|comparison|vs\.?|versus|against|head[- ]?to[- ]?head|better than|or)\b/i.test(lower);
  const hasExplicitCompare = /\b(compare|comparison|head[- ]?to[- ]?head)\b/i.test(lower);

  // 0. REJECT explicit "compare ..." when 0 players and 0 teams were resolved
  if (hasExplicitCompare && players.length === 0 && teams.length === 0) {
    return {
      intent: 'unrecognized',
      error: 'Could not recognize any NBA players or teams to compare. Try full player names (e.g., "Compare Victor Wembanyama and Nikola Jokic") or 3-letter team codes (e.g., "Compare SAS and OKC").'
    };
  }

  // 1. PLAYER COMPARISON (2+ players mentioned)
  if (players.length >= 2) {
    const scope = extractCareerScope(raw);
    const organizer = extractOrganizer(raw);
    const targetPlayers = players.slice(0, 4);
    const namesLabel = targetPlayers.map((p) => p.name).join(' vs ');
    return {
      intent: 'player_comparison',
      title: `${namesLabel} — ${scope.label}`,
      players: targetPlayers,
      scope,
      organizer,
      interpretation: [
        { label: 'Mode', value: 'Player Comparison' },
        { label: 'Players', value: targetPlayers.map((p) => p.name).join(', ') },
        { label: 'Scope', value: scope.label }
      ]
    };
  }

  // 2. TEAM COMPARISON (2+ teams + comparison cue, and no numeric filter criteria)
  const teamFiltersPreview = extractNumericFilters(raw, 'Teams');
  if (teams.length >= 2 && hasCompareCue && teamFiltersPreview.length === 0 && !/\b(players?|scorers?|shooters?|guards?|forwards?|centers?)\b/i.test(lower)) {
    const organizer = extractOrganizer(raw);
    const targetTeams = teams.slice(0, 4);
    return {
      intent: 'team_comparison',
      title: `${targetTeams.map((t) => t.team_code).join(' vs ')} Comparison`,
      teams: targetTeams,
      organizer,
      interpretation: [
        { label: 'Mode', value: 'Team Comparison' },
        { label: 'Teams', value: targetTeams.map((t) => t.team_code).join(', ') },
        { label: 'Scope', value: formatOrganizerScopeLabel(organizer) }
      ]
    };
  }

  // 3. PLAYER SPOTLIGHT (1 player mentioned, not a general leaderboard filter query)
  const playerFiltersPreview = extractNumericFilters(raw, 'Players');
  if (players.length === 1 && playerFiltersPreview.length === 0) {
    const scope = extractCareerScope(raw);
    const organizer = extractOrganizer(raw);
    const player = players[0];
    const orgLabel = formatOrganizerScopeLabel(organizer);
    return {
      intent: 'player_spotlight',
      title: `${player.name} — ${organizer.type !== 'all_games' ? orgLabel : scope.label}`,
      player,
      scope,
      organizer,
      interpretation: [
        { label: 'Mode', value: 'Player Spotlight' },
        { label: 'Player', value: `${player.name}${player.team_code ? ` (${player.team_code})` : ''}` },
        { label: 'Scope', value: organizer.type !== 'all_games' ? `2026-27 (${orgLabel})` : scope.label }
      ]
    };
  }

  // 4. FILTERED REPORT QUERY (Players or Teams leaderboard)
  const isTeamQuery =
    (/\b(teams?|franchises?|squads?|defenses?|offenses?|opp paint|opp fast break)\b/i.test(lower) &&
      !/\b(players?|scorers?|shooters?|guards?|forwards?|centers?|rookies?)\b/i.test(lower)) ||
    (/\b(wins?|win %|win percentage|winning percentage|losses?)\b/i.test(lower) && !/\b(players?|ppg|usage)\b/i.test(lower));

  let measure = isTeamQuery ? 'Teams' : 'Players';
  const organizer = extractOrganizer(raw);
  const limit = extractLimit(raw);
  let filters = extractNumericFilters(raw, measure);
  let sortConfig = null;
  let matchedArchetype = false;
  let title = raw.length > 68 ? raw.slice(0, 65) + '...' : raw;

  // Add team filter for Player queries when teams are mentioned (e.g., "Celtics or Knicks shooters")
  if (measure === 'Players' && teams.length > 0) {
    if (teams.length === 1) {
      filters.push({ type: 'Team', operator: 'equals', value: teams[0].team_code });
    } else {
      filters.push({ type: 'Team', operator: 'in', values: teams.map((t) => t.team_code) });
    }
  }

  // Fallback to qualitative archetypes if no numeric filters were extracted
  if (filters.filter((f) => f.type !== 'Team').length === 0) {
    for (const arch of QUALITATIVE_ARCHETYPES) {
      if (arch.pattern.test(raw)) {
        measure = arch.measure;
        filters = [...filters.filter((f) => f.type === 'Team' && measure === 'Players'), ...arch.filters];
        const wantsWorst = /\b(worst|bottom)\b/i.test(raw);
        sortConfig = wantsWorst
          ? { column: arch.sortConfig.column, direction: arch.sortConfig.direction === 'asc' ? 'desc' : 'asc' }
          : { ...arch.sortConfig };
        title = arch.title;
        matchedArchetype = true;
        break;
      }
    }
  }

  // Final safety fallback: if user asked for a specific stat without a number (e.g. "Top 5 teams in 3 point percentage" or "lowest turnover teams")
  if (filters.filter((f) => f.type !== 'Team').length === 0) {
    const detectedSort = detectSortConfig(raw, measure, filters);
    const matchedStat = STAT_DEFINITIONS.find(
      (s) => (s.measure === 'both' || s.measure === measure) && s.aliases.some((a) => hasStatAlias(lower, a))
    );

    if (matchedStat) {
      const targetKey = matchedStat.key;
      const filterKey = measure === 'Teams' && targetKey === 'PTS' ? 'Points' : targetKey;
      const minVal = ['Net Rating', '+/-'].includes(filterKey) ? '-999' : '0';
      filters.push({ type: filterKey, operator: 'greater than', value: minVal });
      if (!sortConfig) {
        sortConfig = detectedSort;
      }
    } else if (players.length === 0 && teams.length === 0 && !matchedArchetype && organizer.type === 'all_games') {
      // Reject gibberish / unrecognized prompts with 0 entities, 0 stats, 0 archetypes, 0 organizers
      return {
        intent: 'unrecognized',
        error: 'Could not understand that query. Try asking for player or team stats (e.g., "Top scorers > 20 PPG"), a player spotlight, or a comparison (e.g., "Compare SAS and OKC").'
      };
    } else {
      // Ultimate safe fallback when a team or organizer was provided (e.g., "best teams at home", "Celtics players")
      filters.push(
        measure === 'Teams'
          ? { type: 'Games Played', operator: 'greater than', value: '0' }
          : { type: 'PTS', operator: 'greater than', value: '0' }
      );
    }
  }

  if (!sortConfig) {
    sortConfig = detectSortConfig(raw, measure, filters);
  }

  const interpretation = [
    { label: 'Mode', value: `${measure} Report` },
    { label: 'Filters', value: filters.map((f) => `${f.type} ${f.operator} ${f.values ? f.values.join('/') : f.value2 ? `${f.value}-${f.value2}` : f.value}`).join(' · ') },
    { label: 'Sort', value: `${sortConfig.column} (${sortConfig.direction.toUpperCase()})` }
  ];
  if (organizer.type !== 'all_games') {
    interpretation.push({ label: 'Scope', value: formatOrganizerScopeLabel(organizer) });
  }

  return {
    intent: 'report_query',
    title,
    measure,
    filters,
    organizer,
    sortConfig,
    limit,
    interpretation
  };
};

module.exports = {
  parsePrompt,
  extractCareerScope,
  extractOrganizer,
  extractNumericFilters,
  normalizeWordNumbers,
  STAT_DEFINITIONS
};
