import React, { useState, useMemo } from 'react';
import { Award, Activity, Flame } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceArea, ScatterChart, Scatter, ZAxis, ReferenceLine
} from 'recharts';

const RANK_METRICS = [
  { key: 'points_rank', label: 'Scoring (PPG)', color: '#2563EB' },
  { key: 'total_rebounds_rank', label: 'Rebounding (RPG)', color: '#10B981' },
  { key: 'assists_rank', label: 'Assists (APG)', color: '#F59E0B' },
  { key: 'three_pointers_made_rank', label: '3PM / Game', color: '#F97316' },
  { key: 'steals_rank', label: 'Steals (SPG)', color: '#EF4444' },
  { key: 'blocks_rank', label: 'Blocks (BPG)', color: '#8B5CF6' }
];

const CareerDominanceTab = ({ careerData, gameLog }) => {
  const [rankTab, setRankTab] = useState('regular_season');
  const [activeMetrics, setActiveMetrics] = useState({
    points_rank: true,
    total_rebounds_rank: false,
    assists_rank: true,
    three_pointers_made_rank: false,
    steals_rank: false,
    blocks_rank: false
  });

  const rankings = useMemo(
    () => careerData?.rankings?.[rankTab] || [],
    [careerData, rankTab]
  );

  // Max rank across selected metrics so the inverted Y-axis scales nicely
  const yAxisMax = useMemo(() => {
    let maxVal = 30;
    rankings.forEach((row) => {
      RANK_METRICS.forEach((m) => {
        if (activeMetrics[m.key] && row[m.key]) {
          maxVal = Math.max(maxVal, row[m.key]);
        }
      });
    });
    return Math.min(250, Math.ceil(maxVal / 10) * 10);
  }, [rankings, activeMetrics]);

  // Usage vs. True Shooting scatter points from 2026-27 game log
  const scatterData = useMemo(() => {
    const games = gameLog?.games || [];
    return games
      .filter((g) => g.usg_pct !== null && g.ts_pct !== null)
      .map((g) => ({
        x: g.usg_pct,
        y: g.ts_pct,
        z: Math.max(40, g.pts * 4),
        label: `${g.game_date} ${g.matchup} (${g.result})`,
        pts: g.pts,
        win: g.win,
        net_rtg: g.net_rtg
      }));
  }, [gameLog]);

  const winPoints = scatterData.filter((d) => d.win);
  const lossPoints = scatterData.filter((d) => !d.win);
  const adv = careerData?.current_season_advanced;

  return (
    <div className="space-y-6">
      {/* League-Rank Trajectory Chart (Inverted Y-axis with Top-10 Elite Zone) */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <div>
              <h3 className="text-base font-bold text-gray-900">Era-Adjusted League Rank Trajectory</h3>
              <p className="text-xs text-gray-500">
                Lower rank = better (#1 at top). Shaded green band marks the Top-10 Elite Zone.
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRankTab('regular_season')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                rankTab === 'regular_season'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              Regular Season
            </button>
            <button
              type="button"
              onClick={() => setRankTab('playoffs')}
              disabled={!(careerData?.rankings?.playoffs?.length > 0)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                rankTab === 'playoffs'
                  ? 'bg-blue-600 text-white'
                  : careerData?.rankings?.playoffs?.length > 0
                    ? 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    : 'bg-gray-50 text-gray-400 cursor-not-allowed'
              }`}
            >
              Playoffs {!(careerData?.rankings?.playoffs?.length > 0) && '(N/A)'}
            </button>
          </div>
        </div>

        {/* Metric Toggles */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {RANK_METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setActiveMetrics((prev) => ({ ...prev, [m.key]: !prev[m.key] }))}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                activeMetrics[m.key] ? 'text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
              style={{ backgroundColor: activeMetrics[m.key] ? m.color : undefined }}
            >
              {m.label}
            </button>
          ))}
        </div>

        {rankings.length > 0 ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rankings} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <ReferenceArea y1={1} y2={10} fill="#10B981" fillOpacity={0.12} />
                <XAxis dataKey="season" tick={{ fontSize: 12 }} stroke="#6B7280" />
                <YAxis
                  reversed
                  domain={[1, yAxisMax]}
                  tickFormatter={(v) => `#${v}`}
                  tick={{ fontSize: 12 }}
                  stroke="#6B7280"
                />
                <Tooltip
                  formatter={(value, name) => [`#${value}`, name]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: '8px',
                    fontSize: '12px'
                  }}
                />
                <Legend />
                {RANK_METRICS.filter((m) => activeMetrics[m.key]).map((m) => (
                  <Line
                    key={m.key}
                    type="monotone"
                    dataKey={m.key}
                    name={m.label}
                    stroke={m.color}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-10 text-sm text-gray-400">
            No league ranking data available for this selection.
          </div>
        )}
      </div>

      {/* 2026-27 Advanced Impact & Usage vs. True Shooting Quadrant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Flame className="w-5 h-5 text-orange-500" />
            <h3 className="text-base font-bold text-gray-900">2026–27 Impact & Highs</h3>
          </div>

          {adv ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-2.5 rounded-lg bg-blue-50 text-center">
                  <div className="text-lg font-bold text-blue-700 tabular-nums">{adv.season_high_pts}</div>
                  <div className="text-[11px] text-blue-600">Season High PTS</div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 text-center">
                  <div className="text-lg font-bold text-emerald-700 tabular-nums">{adv.thirty_plus_games}</div>
                  <div className="text-[11px] text-emerald-600">30+ PT Games</div>
                </div>
                <div className="p-2.5 rounded-lg bg-purple-50 text-center">
                  <div className="text-lg font-bold text-purple-700 tabular-nums">
                    {adv.avg_plus_minus >= 0 ? `+${adv.avg_plus_minus}` : adv.avg_plus_minus}
                  </div>
                  <div className="text-[11px] text-purple-600">Avg +/-</div>
                </div>
              </div>

              <div className="divide-y divide-gray-100 text-xs">
                {[
                  { label: 'Offensive / Defensive / Net Rating', val: `${adv.offensive_rating ?? '—'} / ${adv.defensive_rating ?? '—'} / ${adv.net_rating !== null ? (adv.net_rating >= 0 ? `+${adv.net_rating}` : adv.net_rating) : '—'}` },
                  { label: 'Usage %', val: adv.usage_percentage !== null ? `${adv.usage_percentage}%` : '—' },
                  { label: 'True Shooting % / eFG%', val: `${adv.true_shooting_percentage ?? '—'}% / ${adv.effective_field_goal_percentage ?? '—'}%` },
                  { label: 'Assist % / Turnover %', val: `${adv.assist_percentage ?? '—'}% / ${adv.turnover_percentage ?? '—'}%` },
                  { label: 'PIE / Pace', val: `${adv.pie ?? '—'} / ${adv.pace ?? '—'}` }
                ].map((item) => (
                  <div key={item.label} className="py-2 flex items-center justify-between">
                    <span className="text-gray-500">{item.label}</span>
                    <span className="font-semibold text-gray-900 tabular-nums">{item.val}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-400 py-8 text-center">No 2026–27 advanced game data available yet.</p>
          )}
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-600" />
              <div>
                <h3 className="text-base font-bold text-gray-900">2026–27 Usage vs. True Shooting</h3>
                <p className="text-xs text-gray-500">Each dot is a game (sized by PTS · green = win, red = loss)</p>
              </div>
            </div>
          </div>

          {scatterData.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name="USG%"
                    unit="%"
                    tick={{ fontSize: 12 }}
                    stroke="#6B7280"
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name="TS%"
                    unit="%"
                    domain={[20, 100]}
                    tick={{ fontSize: 12 }}
                    stroke="#6B7280"
                  />
                  <ZAxis type="number" dataKey="z" range={[45, 220]} />
                  <ReferenceLine y={58} stroke="#9CA3AF" strokeDasharray="4 4" label={{ value: 'League Avg TS', position: 'insideTopRight', fontSize: 11, fill: '#6B7280' }} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-sm text-xs">
                          <div className="font-semibold text-gray-900 mb-1">{d.label}</div>
                          <div className="text-gray-700">PTS: <strong>{d.pts}</strong> · USG%: <strong>{d.x}%</strong> · TS%: <strong>{d.y}%</strong></div>
                        </div>
                      );
                    }}
                  />
                  <Legend />
                  <Scatter name="Wins" data={winPoints} fill="#10B981" fillOpacity={0.75} />
                  <Scatter name="Losses" data={lossPoints} fill="#EF4444" fillOpacity={0.7} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-gray-400 py-16 text-center">No 2026–27 game-level advanced stats available.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default CareerDominanceTab;
