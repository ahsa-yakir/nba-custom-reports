import React, { useState, useMemo } from 'react';
import { TrendingUp, List, X, Loader2 } from 'lucide-react';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine
} from 'recharts';

const TREND_METRICS = [
  { key: 'pts', rollingKey: 'rolling_pts', label: 'PTS', color: '#2563EB', careerKey: 'ppg' },
  { key: 'plus_minus', rollingKey: 'rolling_plus_minus', label: '+/-', color: '#8B5CF6', careerKey: null },
  { key: 'ts_pct', rollingKey: 'rolling_ts_pct', label: 'TS%', color: '#10B981', careerKey: 'ts_pct' },
  { key: 'usg_pct', rollingKey: 'rolling_usg_pct', label: 'USG%', color: '#F59E0B', careerKey: null },
  { key: 'net_rtg', rollingKey: 'rolling_net_rtg', label: 'NetRtg', color: '#06B6D4', careerKey: null }
];

const QUICK_FILTERS = [
  { id: 'all', label: 'All Games' },
  { id: '30plus', label: '30+ PTS' },
  { id: 'dd', label: 'Double-Doubles' },
  { id: 'wins', label: 'Wins' },
  { id: 'losses', label: 'Losses' },
  { id: 'home', label: 'Home' },
  { id: 'away', label: 'Away' },
  { id: 'b2b', label: 'Back-to-Back' }
];

const CareerGameLogTab = ({
  gameLog,
  isLoading,
  careerData,
  activeFilter,
  onFilterChange
}) => {
  const [trendMetric, setTrendMetric] = useState('pts');
  const [tableView, setTableView] = useState('traditional'); // 'traditional' | 'advanced'
  const [sortKey, setSortKey] = useState('game_date');
  const [sortDir, setSortDir] = useState('desc');

  const games = useMemo(() => gameLog?.games || [], [gameLog]);

  const filteredGames = useMemo(() => {
    const f = activeFilter || { type: 'all' };
    return games.filter((g) => {
      if (f.type === 'opponent' && f.opponent) return g.opponent === f.opponent;
      if (f.type === '30plus') return g.pts >= 30;
      if (f.type === 'dd') return g.double_double;
      if (f.type === 'wins') return g.win;
      if (f.type === 'losses') return !g.win;
      if (f.type === 'home') return g.is_home;
      if (f.type === 'away') return !g.is_home;
      if (f.type === 'b2b') return g.is_b2b;
      return true;
    });
  }, [games, activeFilter]);

  const sortedGames = useMemo(() => {
    const copy = [...filteredGames];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return copy;
  }, [filteredGames, sortKey, sortDir]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const metricMeta = TREND_METRICS.find((m) => m.key === trendMetric) || TREND_METRICS[0];
  const careerBaseline = metricMeta.careerKey && careerData?.career_stats?.regular_season
    ? parseFloat(careerData.career_stats.regular_season[metricMeta.careerKey]) || null
    : null;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600 mr-2" />
        <span className="text-sm text-gray-600">Loading 2026–27 game log...</span>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">
        No 2026–27 regular-season game logs found for this player.
      </div>
    );
  }

  const SortHeader = ({ col, label, align = 'right' }) => (
    <th
      onClick={() => handleSort(col)}
      className={`py-2.5 px-2 font-semibold cursor-pointer select-none hover:text-gray-900 ${
        align === 'left' ? 'text-left' : 'text-right'
      }`}
    >
      {label}
      {sortKey === col && <span className="ml-0.5 text-blue-600">{sortDir === 'desc' ? '↓' : '↑'}</span>}
    </th>
  );

  return (
    <div className="space-y-5">
      {/* Rolling 5-Game Trend Chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="text-base font-bold text-gray-900">2026–27 Game-by-Game Trend & 5-Game Rolling Avg</h3>
              <p className="text-xs text-gray-500">
                Bars = single-game value · Solid line = 5-game rolling average
                {careerBaseline ? ` · Dashed = Career Avg (${careerBaseline})` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {TREND_METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setTrendMetric(m.key)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                  trendMetric === m.key ? 'text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                style={{ backgroundColor: trendMetric === m.key ? m.color : undefined }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={filteredGames} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="game_date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 11 }} stroke="#6B7280" />
              <YAxis tick={{ fontSize: 12 }} stroke="#6B7280" />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const g = payload[0].payload;
                  return (
                    <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-sm text-xs">
                      <div className="font-semibold text-gray-900">{g.game_date} · {g.matchup} ({g.result})</div>
                      <div className="mt-1 text-gray-700">
                        {metricMeta.label}: <strong>{g[metricMeta.key] ?? '—'}</strong> · 5G Avg:{' '}
                        <strong>{g[metricMeta.rollingKey] ?? '—'}</strong>
                      </div>
                      <div className="text-gray-500 mt-0.5">
                        {g.pts} PTS / {g.reb} REB / {g.ast} AST · {g.fgm}-{g.fga} FG
                      </div>
                    </div>
                  );
                }}
              />
              <Legend />
              {careerBaseline !== null && (
                <ReferenceLine
                  y={careerBaseline}
                  stroke="#9CA3AF"
                  strokeDasharray="5 5"
                  label={{ value: `Career (${careerBaseline})`, position: 'insideTopRight', fontSize: 11, fill: '#6B7280' }}
                />
              )}
              <Bar dataKey={metricMeta.key} name={`Game ${metricMeta.label}`} fill={metricMeta.color} fillOpacity={0.3} radius={[3, 3, 0, 0]} />
              <Line
                type="monotone"
                dataKey={metricMeta.rollingKey}
                name={`5-Game Avg ${metricMeta.label}`}
                stroke={metricMeta.color}
                strokeWidth={2.5}
                dot={{ r: 3 }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter Bar + Game Log Table */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <List className="w-5 h-5 text-gray-700" />
            <h3 className="text-base font-bold text-gray-900">
              Game Log <span className="text-xs font-normal text-gray-500">({sortedGames.length} of {games.length} games)</span>
            </h3>
          </div>

          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTableView('traditional')}
              className={`px-3 py-1 rounded-md font-medium ${
                tableView === 'traditional' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Traditional
            </button>
            <button
              type="button"
              onClick={() => setTableView('advanced')}
              className={`px-3 py-1 rounded-md font-medium ${
                tableView === 'advanced' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Advanced
            </button>
          </div>
        </div>

        {/* Quick Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 mb-4">
          {QUICK_FILTERS.map((f) => {
            const isActive = (activeFilter?.type || 'all') === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onFilterChange({ type: f.id })}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {f.label}
              </button>
            );
          })}
          {activeFilter?.type === 'opponent' && activeFilter?.opponent && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
              vs {activeFilter.opponent}
              <button type="button" onClick={() => onFilterChange({ type: 'all' })} className="hover:text-indigo-950">
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                <SortHeader col="game_date" label="Date" align="left" />
                <th className="py-2.5 px-2 text-left font-semibold">Matchup</th>
                <th className="py-2.5 px-2 text-left font-semibold">Result</th>
                <SortHeader col="min" label="MIN" />
                {tableView === 'traditional' ? (
                  <>
                    <SortHeader col="pts" label="PTS" />
                    <SortHeader col="reb" label="REB" />
                    <SortHeader col="ast" label="AST" />
                    <SortHeader col="stl" label="STL" />
                    <SortHeader col="blk" label="BLK" />
                    <SortHeader col="tov" label="TOV" />
                    <th className="py-2.5 px-2 text-right font-semibold">FG</th>
                    <th className="py-2.5 px-2 text-right font-semibold">3PT</th>
                    <th className="py-2.5 px-2 text-right font-semibold">FT</th>
                    <SortHeader col="plus_minus" label="+/-" />
                  </>
                ) : (
                  <>
                    <SortHeader col="pts" label="PTS" />
                    <SortHeader col="ts_pct" label="TS%" />
                    <SortHeader col="efg_pct" label="eFG%" />
                    <SortHeader col="usg_pct" label="USG%" />
                    <SortHeader col="ortg" label="ORTG" />
                    <SortHeader col="drtg" label="DRTG" />
                    <SortHeader col="net_rtg" label="NET" />
                    <SortHeader col="ast_pct" label="AST%" />
                    <SortHeader col="tov_pct" label="TOV%" />
                    <SortHeader col="pie" label="PIE" />
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedGames.map((g) => (
                <tr key={g.game_id} className="hover:bg-gray-50">
                  <td className="py-2 px-2 text-gray-700 whitespace-nowrap font-mono">{g.game_date}</td>
                  <td className="py-2 px-2 font-medium text-gray-900 whitespace-nowrap">
                    {g.matchup}
                    {g.is_b2b && <span className="ml-1 text-[10px] px-1 py-0.5 rounded bg-amber-100 text-amber-700">B2B</span>}
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <span className={`font-semibold ${g.win ? 'text-emerald-600' : 'text-red-500'}`}>{g.result}</span>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-600">{g.min}</td>
                  {tableView === 'traditional' ? (
                    <>
                      <td className="py-2 px-2 text-right tabular-nums font-bold text-gray-900">
                        {g.pts}
                        {g.triple_double && <span className="ml-1 text-[10px] text-purple-600 font-semibold">TD</span>}
                        {!g.triple_double && g.double_double && <span className="ml-1 text-[10px] text-blue-600 font-semibold">DD</span>}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.reb}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.ast}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.stl}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.blk}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{g.tov}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{g.fgm}-{g.fga}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{g.fg3m}-{g.fg3a}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-600">{g.ftm}-{g.fta}</td>
                      <td className={`py-2 px-2 text-right tabular-nums font-medium ${g.plus_minus > 0 ? 'text-emerald-600' : g.plus_minus < 0 ? 'text-red-500' : 'text-gray-500'}`}>
                        {g.plus_minus > 0 ? `+${g.plus_minus}` : g.plus_minus}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-2 px-2 text-right tabular-nums font-bold text-gray-900">{g.pts}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-sky-700 font-medium">{g.ts_pct !== null ? `${g.ts_pct}%` : '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.efg_pct !== null ? `${g.efg_pct}%` : '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.usg_pct !== null ? `${g.usg_pct}%` : '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.ortg ?? '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.drtg ?? '—'}</td>
                      <td className={`py-2 px-2 text-right tabular-nums font-medium ${g.net_rtg > 0 ? 'text-emerald-600' : g.net_rtg < 0 ? 'text-red-500' : 'text-gray-500'}`}>
                        {g.net_rtg !== null ? (g.net_rtg > 0 ? `+${g.net_rtg}` : g.net_rtg) : '—'}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.ast_pct !== null ? `${g.ast_pct}%` : '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.tov_pct !== null ? `${g.tov_pct}%` : '—'}</td>
                      <td className="py-2 px-2 text-right tabular-nums text-gray-700">{g.pie ?? '—'}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CareerGameLogTab;
