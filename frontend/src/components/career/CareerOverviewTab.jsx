import React, { useState, useMemo } from 'react';
import { Trophy, Calendar, TrendingUp, Award, ArrowUpRight, Users } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar
} from 'recharts';

const STAT_OPTIONS = [
  { key: 'ppg', label: 'PPG', color: '#2563EB' },
  { key: 'rpg', label: 'RPG', color: '#10B981' },
  { key: 'apg', label: 'APG', color: '#F59E0B' },
  { key: 'spg', label: 'SPG', color: '#EF4444' },
  { key: 'bpg', label: 'BPG', color: '#8B5CF6' },
  { key: 'fg_pct', label: 'FG%', color: '#06B6D4' },
  { key: 'three_p_pct', label: '3P%', color: '#F97316' },
  { key: 'ft_pct', label: 'FT%', color: '#EC4899' },
  { key: 'ts_pct', label: 'TS%', color: '#0EA5E9' }
];

const BADGE_STYLES = {
  gold: 'bg-amber-50 text-amber-800 border-amber-300',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  blue: 'bg-blue-50 text-blue-800 border-blue-200',
  slate: 'bg-gray-100 text-gray-700 border-gray-200'
};

// Roll up multi-team traded seasons into a single weighted season entry for clean trajectory charts
const rollupSeasons = (seasons = []) => {
  const bySeason = new Map();
  seasons.forEach((s) => {
    if (!bySeason.has(s.season)) {
      bySeason.set(s.season, []);
    }
    bySeason.get(s.season).push(s);
  });

  return Array.from(bySeason.entries()).map(([season, list], idx) => {
    if (list.length === 1) {
      return {
        ...list[0],
        careerYear: idx + 1,
        ppg: parseFloat(list[0].ppg) || 0,
        rpg: parseFloat(list[0].rpg) || 0,
        apg: parseFloat(list[0].apg) || 0,
        spg: parseFloat(list[0].spg) || 0,
        bpg: parseFloat(list[0].bpg) || 0,
        fg_pct: parseFloat(list[0].fg_pct) || 0,
        three_p_pct: parseFloat(list[0].three_p_pct) || 0,
        ft_pct: parseFloat(list[0].ft_pct) || 0,
        ts_pct: parseFloat(list[0].ts_pct) || 0
      };
    }

    const gp = list.reduce((a, b) => a + (b.gp || 0), 0);
    const t = list.reduce(
      (acc, s) => {
        const raw = s._totals || {};
        acc.pts += raw.pts || 0;
        acc.reb += raw.reb || 0;
        acc.ast += raw.ast || 0;
        acc.stl += raw.stl || 0;
        acc.blk += raw.blk || 0;
        acc.fgm += raw.fgm || 0;
        acc.fga += raw.fga || 0;
        acc.fg3m += raw.fg3m || 0;
        acc.fg3a += raw.fg3a || 0;
        acc.ftm += raw.ftm || 0;
        acc.fta += raw.fta || 0;
        return acc;
      },
      { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0 }
    );
    const tsDenom = 2 * (t.fga + 0.44 * t.fta);

    return {
      season,
      team: list.map((x) => x.team).join('/'),
      age: list[list.length - 1].age,
      gp,
      careerYear: idx + 1,
      ppg: gp > 0 ? Number((t.pts / gp).toFixed(1)) : 0,
      rpg: gp > 0 ? Number((t.reb / gp).toFixed(1)) : 0,
      apg: gp > 0 ? Number((t.ast / gp).toFixed(1)) : 0,
      spg: gp > 0 ? Number((t.stl / gp).toFixed(1)) : 0,
      bpg: gp > 0 ? Number((t.blk / gp).toFixed(1)) : 0,
      fg_pct: t.fga > 0 ? Number(((t.fgm / t.fga) * 100).toFixed(1)) : 0,
      three_p_pct: t.fg3a > 0 ? Number(((t.fg3m / t.fg3a) * 100).toFixed(1)) : 0,
      ft_pct: t.fta > 0 ? Number(((t.ftm / t.fta) * 100).toFixed(1)) : 0,
      ts_pct: tsDenom > 0 ? Number(((t.pts / tsDenom) * 100).toFixed(1)) : 0
    };
  });
};

const normalizeRadarScore = (val, maxVal) =>
  Math.min(100, Math.max(0, Math.round(((parseFloat(val) || 0) / maxVal) * 100)));

const CareerOverviewTab = ({
  careerData,
  compareData,
  onJumpToGameLog
}) => {
  const [seasonTab, setSeasonTab] = useState('regular_season');
  const [alignMode, setAlignMode] = useState('season'); // 'season' | 'careerYear' | 'age'
  const [compareStat, setCompareStat] = useState('ppg');
  const [chartStats, setChartStats] = useState({
    ppg: true,
    rpg: false,
    apg: false,
    spg: false,
    bpg: false,
    fg_pct: false,
    three_p_pct: false,
    ft_pct: false,
    ts_pct: false
  });

  const formatPercentage = (value) => {
    const num = Number(value);
    return value !== null && value !== undefined && !Number.isNaN(num) ? `${num.toFixed(1)}%` : '0.0%';
  };
  const formatNumber = (value) => (value ? Number(value).toLocaleString() : '0');

  const primaryRolled = useMemo(
    () => rollupSeasons(careerData?.season_stats?.[seasonTab] || []),
    [careerData, seasonTab]
  );

  const compareRolled = useMemo(
    () => (compareData ? rollupSeasons(compareData?.season_stats?.[seasonTab] || []) : []),
    [compareData, seasonTab]
  );

  // Build aligned chart series (single-player multi-stat OR two-player head-to-head)
  const mergedChartData = useMemo(() => {
    if (!compareData) {
      return primaryRolled.map((s) => ({
        xLabel: alignMode === 'age' ? `Age ${s.age}` : alignMode === 'careerYear' ? `Yr ${s.careerYear}` : s.season,
        ...s
      }));
    }

    const map = new Map();
    const getKey = (s) => (alignMode === 'age' ? s.age : alignMode === 'careerYear' ? s.careerYear : s.season);
    const getLabel = (k) => (alignMode === 'age' ? `Age ${k}` : alignMode === 'careerYear' ? `Yr ${k}` : k);

    primaryRolled.forEach((s) => {
      const k = getKey(s);
      if (!k) return;
      map.set(k, { sortKey: k, xLabel: getLabel(k), primary: s[compareStat] });
    });

    compareRolled.forEach((s) => {
      const k = getKey(s);
      if (!k) return;
      const existing = map.get(k) || { sortKey: k, xLabel: getLabel(k) };
      existing.compare = s[compareStat];
      map.set(k, existing);
    });

    return Array.from(map.values()).sort((a, b) =>
      typeof a.sortKey === 'number' ? a.sortKey - b.sortKey : String(a.sortKey).localeCompare(String(b.sortKey))
    );
  }, [primaryRolled, compareRolled, compareData, alignMode, compareStat]);

  // 6-axis Skill Radar data for Head-to-Head Comparison
  const radarData = useMemo(() => {
    if (!compareData || !careerData?.career_stats?.regular_season || !compareData?.career_stats?.regular_season) {
      return [];
    }
    const pReg = careerData.career_stats.regular_season;
    const pPo = careerData.career_stats.playoffs;
    const cReg = compareData.career_stats.regular_season;
    const cPo = compareData.career_stats.playoffs;

    const pPlayoffDelta = pPo && parseFloat(pReg.ppg) > 0
      ? Math.max(0, 50 + ((parseFloat(pPo.ppg) - parseFloat(pReg.ppg)) / parseFloat(pReg.ppg)) * 100)
      : 50;
    const cPlayoffDelta = cPo && parseFloat(cReg.ppg) > 0
      ? Math.max(0, 50 + ((parseFloat(cPo.ppg) - parseFloat(cReg.ppg)) / parseFloat(cReg.ppg)) * 100)
      : 50;

    return [
      {
        axis: 'Scoring',
        primary: normalizeRadarScore(pReg.ppg, 32),
        compare: normalizeRadarScore(cReg.ppg, 32),
        pRaw: `${pReg.ppg} PPG`,
        cRaw: `${cReg.ppg} PPG`
      },
      {
        axis: 'Playmaking',
        primary: normalizeRadarScore(pReg.apg, 11),
        compare: normalizeRadarScore(cReg.apg, 11),
        pRaw: `${pReg.apg} APG`,
        cRaw: `${cReg.apg} APG`
      },
      {
        axis: 'Rebounding',
        primary: normalizeRadarScore(pReg.rpg, 13),
        compare: normalizeRadarScore(cReg.rpg, 13),
        pRaw: `${pReg.rpg} RPG`,
        cRaw: `${cReg.rpg} RPG`
      },
      {
        axis: 'Stocks',
        primary: normalizeRadarScore(parseFloat(pReg.spg) + parseFloat(pReg.bpg), 4),
        compare: normalizeRadarScore(parseFloat(cReg.spg) + parseFloat(cReg.bpg), 4),
        pRaw: `${(parseFloat(pReg.spg) + parseFloat(pReg.bpg)).toFixed(1)} STL+BLK`,
        cRaw: `${(parseFloat(cReg.spg) + parseFloat(cReg.bpg)).toFixed(1)} STL+BLK`
      },
      {
        axis: 'Efficiency',
        primary: normalizeRadarScore(Math.max(0, parseFloat(pReg.ts_pct) - 45), 25),
        compare: normalizeRadarScore(Math.max(0, parseFloat(cReg.ts_pct) - 45), 25),
        pRaw: `${pReg.ts_pct}% TS`,
        cRaw: `${cReg.ts_pct}% TS`
      },
      {
        axis: 'Playoff Lift',
        primary: Math.min(100, Math.round(pPlayoffDelta)),
        compare: Math.min(100, Math.round(cPlayoffDelta)),
        pRaw: pPo ? `${pPo.ppg} PO PPG` : 'N/A',
        cRaw: cPo ? `${cPo.ppg} PO PPG` : 'N/A'
      }
    ];
  }, [careerData, compareData]);

  const peakBadges = careerData?.rankings?.peak_badges || [];
  const regCareer = careerData?.career_stats?.regular_season;
  const activeStatMeta = STAT_OPTIONS.find((s) => s.key === compareStat) || STAT_OPTIONS[0];

  return (
    <div className="space-y-6">
      {/* Career Overview + Peak Accolades Badges */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h3 className="text-base font-bold text-gray-900">Career Overview</h3>
          </div>
          {regCareer && (
            <span className="text-xs text-gray-500">
              {formatNumber(regCareer.games_played)} GP · {regCareer.ppg} PPG / {regCareer.rpg} RPG / {regCareer.apg} APG
            </span>
          )}
        </div>

        {/* Peak Accolades Strip (Feature 2) */}
        {peakBadges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-4 pb-4 border-b border-gray-100">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 uppercase tracking-wide mr-1">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              Peaks:
            </span>
            {peakBadges.map((b, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  BADGE_STYLES[b.tier] || BADGE_STYLES.slate
                }`}
              >
                <span>{b.label}</span>
                {b.top10_seasons > 1 && (
                  <span className="opacity-75">· {b.top10_seasons}× Top-10</span>
                )}
              </span>
            ))}
          </div>
        )}

        {regCareer ? (
          <>
            <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
              <div className="text-center p-2.5 rounded-lg bg-gray-50/80">
                <div className="text-xl font-bold text-blue-600 tabular-nums">{formatNumber(regCareer.total_points)}</div>
                <div className="text-xs text-gray-500 mt-0.5">Career PTS</div>
              </div>
              <div className="text-center p-2.5 rounded-lg bg-gray-50/80">
                <div className="text-xl font-bold text-emerald-600 tabular-nums">{formatNumber(regCareer.total_rebounds)}</div>
                <div className="text-xs text-gray-500 mt-0.5">Career REB</div>
              </div>
              <div className="text-center p-2.5 rounded-lg bg-gray-50/80">
                <div className="text-xl font-bold text-amber-600 tabular-nums">{formatNumber(regCareer.total_assists)}</div>
                <div className="text-xs text-gray-500 mt-0.5">Career AST</div>
              </div>
              <div className="text-center p-2.5 rounded-lg bg-gray-50/80">
                <div className="text-xl font-bold text-red-600 tabular-nums">{formatNumber(regCareer.total_steals)}</div>
                <div className="text-xs text-gray-500 mt-0.5">Career STL</div>
              </div>
              <div className="text-center p-2.5 rounded-lg bg-gray-50/80">
                <div className="text-xl font-bold text-purple-600 tabular-nums">{formatNumber(regCareer.total_blocks)}</div>
                <div className="text-xs text-gray-500 mt-0.5">Career BLK</div>
              </div>
              <div className="text-center p-2.5 rounded-lg bg-gray-50/80">
                <div className="text-xl font-bold text-gray-700 tabular-nums">{formatNumber(Math.round(regCareer.total_minutes))}</div>
                <div className="text-xs text-gray-500 mt-0.5">Career MIN</div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-lg font-bold text-blue-600 tabular-nums">{formatPercentage(regCareer.career_fg_pct * 100)}</div>
                <div className="text-xs text-gray-500">Career FG%</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-orange-600 tabular-nums">{formatPercentage(regCareer.career_3p_pct * 100)}</div>
                <div className="text-xs text-gray-500">Career 3P%</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-emerald-600 tabular-nums">{formatPercentage(regCareer.career_ft_pct * 100)}</div>
                <div className="text-xs text-gray-500">Career FT%</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-sky-600 tabular-nums">{formatPercentage(regCareer.ts_pct)}</div>
                <div className="text-xs text-gray-500">Career TS%</div>
              </div>
            </div>
          </>
        ) : (
          <p className="text-gray-500 text-center py-6 text-sm">No career statistics available</p>
        )}
      </div>

      {/* Head-to-Head Skill Radar & Playoff Delta (shown when comparing 2 players) */}
      {compareData && radarData.length > 0 && (
        <div className="bg-white rounded-xl border border-blue-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-gray-900">
                Head-to-Head Profile: {careerData.player.name} vs. {compareData.player.name}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#E5E7EB" />
                  <PolarAngleAxis dataKey="axis" tick={{ fontSize: 12, fill: '#374151' }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name={careerData.player.name}
                    dataKey="primary"
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.25}
                    strokeWidth={2}
                  />
                  <Radar
                    name={compareData.player.name}
                    dataKey="compare"
                    stroke="#F97316"
                    fill="#F97316"
                    fillOpacity={0.2}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                  <Legend />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-6 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500">
                    <th className="py-2 text-left font-medium">Dimension</th>
                    <th className="py-2 text-right font-semibold text-blue-700">{careerData.player.name}</th>
                    <th className="py-2 text-right font-semibold text-orange-600">{compareData.player.name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {radarData.map((row) => (
                    <tr key={row.axis}>
                      <td className="py-2 font-medium text-gray-700">{row.axis}</td>
                      <td className={`py-2 text-right tabular-nums ${row.primary >= row.compare ? 'font-bold text-blue-700' : 'text-gray-600'}`}>
                        {row.pRaw}
                      </td>
                      <td className={`py-2 text-right tabular-nums ${row.compare >= row.primary ? 'font-bold text-orange-600' : 'text-gray-600'}`}>
                        {row.cRaw}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Performance Trajectory Chart (with Season / Career Year / Age Alignment + Head-to-Head Overlay) */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-bold text-gray-900">
              {compareData ? `Trajectory Comparison (${activeStatMeta.label})` : 'Career Trajectory'}
            </h3>
            <span className="text-xs text-gray-500">
              ({seasonTab === 'regular_season' ? 'Regular Season' : 'Playoffs'})
            </span>
          </div>

          {/* X-Axis Alignment Mode Switcher */}
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs">
            {[
              { id: 'season', label: 'Season' },
              { id: 'careerYear', label: 'Career Year' },
              { id: 'age', label: 'By Age' }
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setAlignMode(mode.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  alignMode === mode.id
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Stat Pills */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {STAT_OPTIONS.map((stat) => {
            const isActive = compareData ? compareStat === stat.key : chartStats[stat.key];
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() => {
                  if (compareData) {
                    setCompareStat(stat.key);
                  } else {
                    setChartStats((prev) => ({ ...prev, [stat.key]: !prev[stat.key] }));
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                  isActive ? 'text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                style={{ backgroundColor: isActive ? stat.color : undefined }}
              >
                {stat.label}
              </button>
            );
          })}
        </div>

        {mergedChartData.length > 0 ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mergedChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="xLabel" tick={{ fontSize: 12 }} stroke="#6B7280" />
                <YAxis tick={{ fontSize: 12 }} stroke="#6B7280" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '8px',
                    fontSize: '12px'
                  }}
                />
                <Legend />
                {compareData ? (
                  <>
                    <Line
                      type="monotone"
                      dataKey="primary"
                      name={`${careerData.player.name} (${activeStatMeta.label})`}
                      stroke="#2563EB"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="compare"
                      name={`${compareData.player.name} (${activeStatMeta.label})`}
                      stroke="#F97316"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      dot={{ r: 4 }}
                      connectNulls
                    />
                  </>
                ) : (
                  STAT_OPTIONS.filter((s) => chartStats[s.key]).map((stat) => (
                    <Line
                      key={stat.key}
                      type="monotone"
                      dataKey={stat.key}
                      name={stat.label}
                      stroke={stat.color}
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                    />
                  ))
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-10 text-sm text-gray-400">
            No {seasonTab === 'regular_season' ? 'regular season' : 'playoff'} data available for chart
          </div>
        )}
      </div>

      {/* Season-by-Season Table (with clickable 2026-27 LIVE drill-down) */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-bold text-gray-900">Season by Season</h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSeasonTab('regular_season')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                seasonTab === 'regular_season'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Regular Season
            </button>
            <button
              type="button"
              onClick={() => setSeasonTab('playoffs')}
              disabled={!careerData.metadata?.has_playoff_seasons}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                seasonTab === 'playoffs'
                  ? 'bg-blue-600 text-white'
                  : careerData.metadata?.has_playoff_seasons
                    ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    : 'bg-gray-50 text-gray-400 cursor-not-allowed'
              }`}
            >
              Playoffs {!careerData.metadata?.has_playoff_seasons && '(N/A)'}
            </button>
          </div>
        </div>

        {careerData?.season_stats?.[seasonTab]?.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <th className="py-2.5 px-3 text-left font-semibold">Season</th>
                  <th className="py-2.5 px-2 text-left font-semibold">Team</th>
                  <th className="py-2.5 px-2 text-right font-semibold">Age</th>
                  <th className="py-2.5 px-2 text-right font-semibold">GP</th>
                  <th className="py-2.5 px-2 text-right font-semibold">MPG</th>
                  <th className="py-2.5 px-2 text-right font-semibold">PPG</th>
                  <th className="py-2.5 px-2 text-right font-semibold">RPG</th>
                  <th className="py-2.5 px-2 text-right font-semibold">APG</th>
                  <th className="py-2.5 px-2 text-right font-semibold">SPG</th>
                  <th className="py-2.5 px-2 text-right font-semibold">BPG</th>
                  <th className="py-2.5 px-2 text-right font-semibold">FG%</th>
                  <th className="py-2.5 px-2 text-right font-semibold">3P%</th>
                  <th className="py-2.5 px-2 text-right font-semibold">FT%</th>
                  <th className="py-2.5 px-2 text-right font-semibold">TS%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {careerData.season_stats[seasonTab].map((season, index) => {
                  const isCurrentSeason = seasonTab === 'regular_season' && season.season === '2026-27' && careerData.metadata?.has_current_season_games;
                  return (
                    <tr
                      key={`${season.season}-${season.team}-${index}`}
                      onClick={() => isCurrentSeason && onJumpToGameLog && onJumpToGameLog()}
                      className={`transition-colors ${
                        isCurrentSeason
                          ? 'bg-blue-50/60 hover:bg-blue-100/70 cursor-pointer'
                          : 'hover:bg-gray-50'
                      }`}
                      title={isCurrentSeason ? 'Click to view 2026-27 game log' : undefined}
                    >
                      <td className="py-2 px-3 font-medium text-gray-900 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{season.season}</span>
                          {isCurrentSeason && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold">
                              LIVE
                              <ArrowUpRight className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-gray-600">{season.team}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{season.age}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{season.gp}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{season.mpg}</td>
                      <td className="py-2 px-2 text-right tabular-nums font-semibold text-gray-900">{season.ppg}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.rpg}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.apg}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.spg}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.bpg}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.fg_pct}%</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.three_p_pct}%</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{season.ft_pct}%</td>
                      <td className="py-2 px-2 text-right tabular-nums font-medium text-sky-700">{season.ts_pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-center py-6 text-sm text-gray-400">
            No {seasonTab === 'regular_season' ? 'regular season' : 'playoff'} data available
          </p>
        )}
      </div>
    </div>
  );
};

export default CareerOverviewTab;
