import React, { useState, useMemo } from 'react';
import { Flame, Split, Shield, Loader2, ArrowUpRight } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';

const DeltaBadge = ({ value, baseline, suffix = '' }) => {
  if (value === null || value === undefined || baseline === null || baseline === undefined) return null;
  const diff = Number(value) - Number(baseline);
  if (Math.abs(diff) < 0.2) return null;
  const isPos = diff > 0;
  return (
    <span className={`ml-1 text-[10px] font-semibold px-1 py-0.5 rounded ${
      isPos ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
    }`}>
      {isPos ? '+' : ''}{diff.toFixed(1)}{suffix}
    </span>
  );
};

const CareerSplitsTab = ({
  splits,
  isLoading,
  careerData,
  onSelectSplitForGameLog
}) => {
  const [splitCategory, setSplitCategory] = useState('location');

  const careerBaseline = careerData?.career_stats?.regular_season;
  const seasonBucket = useMemo(
    () => (splits?.form || []).find((f) => f.key === 'season'),
    [splits]
  );

  // Recent form vs. career baseline bar chart data
  const formChartData = useMemo(() => {
    const form = splits?.form || [];
    const rows = form.map((f) => ({
      name: f.label.replace(' Games', ''),
      PPG: f.ppg,
      'TS%': f.ts_pct,
      'USG%': f.usg_pct || 0
    }));
    if (careerBaseline) {
      rows.push({
        name: 'Career Avg',
        PPG: parseFloat(careerBaseline.ppg) || 0,
        'TS%': parseFloat(careerBaseline.ts_pct) || 0,
        'USG%': 0
      });
    }
    return rows;
  }, [splits, careerBaseline]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600 mr-2" />
        <span className="text-sm text-gray-600">Calculating 2026–27 splits...</span>
      </div>
    );
  }

  if (!splits || splits.total_games === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">
        No 2026–27 games available to compute splits.
      </div>
    );
  }

  const situationalCategories = [
    { id: 'location', label: 'Home / Away', rows: splits.situational?.location || [] },
    { id: 'outcome', label: 'Wins / Losses', rows: splits.situational?.outcome || [] },
    { id: 'rest', label: 'Rest / B2B', rows: splits.situational?.rest || [] },
    { id: 'conference', label: 'East / West', rows: splits.situational?.conference || [] },
    { id: 'role', label: 'Starter / Bench', rows: splits.situational?.role || [] },
    { id: 'monthly', label: 'By Month', rows: splits.monthly || [] }
  ];

  const activeSplitRows = situationalCategories.find((c) => c.id === splitCategory)?.rows || [];
  const last5 = (splits.form || []).find((f) => f.key === 'l5');

  return (
    <div className="space-y-5">
      {/* Recent Form vs. Career Baseline */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-orange-500" />
            <div>
              <h3 className="text-base font-bold text-gray-900">Hot Form vs. Career Baseline</h3>
              <p className="text-xs text-gray-500">
                Comparing Last 5 / 10 / 15 games against 2026–27 season and career averages
              </p>
            </div>
          </div>
          {last5 && careerBaseline && (
            <div className="text-xs bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5">
              <span className="text-gray-500">Last 5 PPG: </span>
              <span className="font-bold text-gray-900">{last5.ppg}</span>
              <DeltaBadge value={last5.ppg} baseline={careerBaseline.ppg} />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-6 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={formChartData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#6B7280" />
                <YAxis tick={{ fontSize: 11 }} stroke="#6B7280" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '8px',
                    fontSize: '12px'
                  }}
                />
                <Legend />
                <Bar dataKey="PPG" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="TS%" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-6 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <th className="py-2 px-2 text-left font-semibold">Window</th>
                  <th className="py-2 px-2 text-right font-semibold">W-L</th>
                  <th className="py-2 px-2 text-right font-semibold">PPG</th>
                  <th className="py-2 px-2 text-right font-semibold">RPG</th>
                  <th className="py-2 px-2 text-right font-semibold">APG</th>
                  <th className="py-2 px-2 text-right font-semibold">TS%</th>
                  <th className="py-2 px-2 text-right font-semibold">USG%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(splits.form || []).map((f) => (
                  <tr key={f.key} className="hover:bg-gray-50">
                    <td className="py-2 px-2 font-medium text-gray-900">{f.label}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-gray-600">{f.wins}-{f.losses}</td>
                    <td className="py-2 px-2 text-right tabular-nums font-semibold text-gray-900">
                      {f.ppg}
                      {f.key !== 'season' && seasonBucket && <DeltaBadge value={f.ppg} baseline={seasonBucket.ppg} />}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-gray-700">{f.rpg}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-gray-700">{f.apg}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-sky-700 font-medium">{f.ts_pct}%</td>
                    <td className="py-2 px-2 text-right tabular-nums text-gray-700">{f.usg_pct !== null ? `${f.usg_pct}%` : '—'}</td>
                  </tr>
                ))}
                {careerBaseline && (
                  <tr className="bg-blue-50/40 font-medium">
                    <td className="py-2 px-2 text-blue-900">Career Average</td>
                    <td className="py-2 px-2 text-right tabular-nums text-blue-700">{careerBaseline.games_played} GP</td>
                    <td className="py-2 px-2 text-right tabular-nums text-blue-900">{careerBaseline.ppg}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-blue-800">{careerBaseline.rpg}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-blue-800">{careerBaseline.apg}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-blue-800">{careerBaseline.ts_pct}%</td>
                    <td className="py-2 px-2 text-right text-blue-400">—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Situational Splits */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Split className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-bold text-gray-900">2026–27 Situational Splits</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {situationalCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSplitCategory(cat.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  splitCategory === cat.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {activeSplitRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-600">
                  <th className="py-2 px-3 text-left font-semibold">Split</th>
                  <th className="py-2 px-2 text-right font-semibold">GP</th>
                  <th className="py-2 px-2 text-right font-semibold">W-L</th>
                  <th className="py-2 px-2 text-right font-semibold">PPG</th>
                  <th className="py-2 px-2 text-right font-semibold">RPG</th>
                  <th className="py-2 px-2 text-right font-semibold">APG</th>
                  <th className="py-2 px-2 text-right font-semibold">FG%</th>
                  <th className="py-2 px-2 text-right font-semibold">3P%</th>
                  <th className="py-2 px-2 text-right font-semibold">TS%</th>
                  <th className="py-2 px-2 text-right font-semibold">USG%</th>
                  <th className="py-2 px-2 text-right font-semibold">NetRtg</th>
                  <th className="py-2 px-2 text-right font-semibold">+/-</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {activeSplitRows.map((row) => {
                  const clickable = row.filter && row.filter.type !== 'all';
                  return (
                    <tr
                      key={row.key}
                      onClick={() => clickable && onSelectSplitForGameLog && onSelectSplitForGameLog(row.filter)}
                      className={clickable ? 'hover:bg-blue-50/60 cursor-pointer' : 'hover:bg-gray-50'}
                      title={clickable ? 'Click to filter Game Log by this split' : undefined}
                    >
                      <td className="py-2.5 px-3 font-medium text-gray-900">
                        <span className="inline-flex items-center gap-1">
                          {row.label}
                          {clickable && <ArrowUpRight className="w-3 h-3 text-blue-500" />}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-600">{row.gp}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-600">{row.wins}-{row.losses}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-gray-900">
                        {row.ppg}
                        {seasonBucket && <DeltaBadge value={row.ppg} baseline={seasonBucket.ppg} />}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{row.rpg}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{row.apg}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{row.fg_pct}%</td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{row.three_p_pct}%</td>
                      <td className="py-2.5 px-2 text-right tabular-nums font-medium text-sky-700">
                        {row.ts_pct}%
                        {seasonBucket && <DeltaBadge value={row.ts_pct} baseline={seasonBucket.ts_pct} suffix="%" />}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{row.usg_pct !== null ? `${row.usg_pct}%` : '—'}</td>
                      <td className={`py-2.5 px-2 text-right tabular-nums font-medium ${row.net_rtg > 0 ? 'text-emerald-600' : row.net_rtg < 0 ? 'text-red-500' : 'text-gray-500'}`}>
                        {row.net_rtg !== null ? (row.net_rtg > 0 ? `+${row.net_rtg}` : row.net_rtg) : '—'}
                      </td>
                      <td className={`py-2.5 px-2 text-right tabular-nums font-medium ${row.plus_minus > 0 ? 'text-emerald-600' : row.plus_minus < 0 ? 'text-red-500' : 'text-gray-500'}`}>
                        {row.plus_minus > 0 ? `+${row.plus_minus}` : row.plus_minus}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-center py-6 text-sm text-gray-400">No games in this split category.</p>
        )}
      </div>

      {/* Opponent Matchup Breakdown */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-gray-900">2026–27 Opponent Matchups</h3>
              <p className="text-xs text-gray-500">Click any opponent to jump to those games in the Game Log</p>
            </div>
          </div>
          <span className="text-xs text-gray-400">{splits.opponents?.length || 0} opponents</span>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-gray-50">
              <tr className="border-b border-gray-200 text-gray-600">
                <th className="py-2 px-3 text-left font-semibold">Opponent</th>
                <th className="py-2 px-2 text-right font-semibold">GP</th>
                <th className="py-2 px-2 text-right font-semibold">W-L</th>
                <th className="py-2 px-2 text-right font-semibold">PPG</th>
                <th className="py-2 px-2 text-right font-semibold">RPG</th>
                <th className="py-2 px-2 text-right font-semibold">APG</th>
                <th className="py-2 px-2 text-right font-semibold">FG%</th>
                <th className="py-2 px-2 text-right font-semibold">3P%</th>
                <th className="py-2 px-2 text-right font-semibold">TS%</th>
                <th className="py-2 px-2 text-right font-semibold">+/-</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(splits.opponents || []).map((opp) => (
                <tr
                  key={opp.key}
                  onClick={() => onSelectSplitForGameLog && onSelectSplitForGameLog(opp.filter)}
                  className="hover:bg-indigo-50/50 cursor-pointer"
                >
                  <td className="py-2 px-3 font-medium text-gray-900">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="font-semibold">{opp.label}</span>
                      <span className="text-gray-400 font-normal">{opp.opponent_name}</span>
                      <ArrowUpRight className="w-3 h-3 text-indigo-500" />
                    </span>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-600">{opp.gp}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-600">{opp.wins}-{opp.losses}</td>
                  <td className="py-2 px-2 text-right tabular-nums font-semibold text-gray-900">{opp.ppg}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-700">{opp.rpg}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-700">{opp.apg}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-700">{opp.fg_pct}%</td>
                  <td className="py-2 px-2 text-right tabular-nums text-gray-700">{opp.three_p_pct}%</td>
                  <td className="py-2 px-2 text-right tabular-nums font-medium text-sky-700">{opp.ts_pct}%</td>
                  <td className={`py-2 px-2 text-right tabular-nums font-medium ${opp.plus_minus > 0 ? 'text-emerald-600' : opp.plus_minus < 0 ? 'text-red-500' : 'text-gray-500'}`}>
                    {opp.plus_minus > 0 ? `+${opp.plus_minus}` : opp.plus_minus}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CareerSplitsTab;
