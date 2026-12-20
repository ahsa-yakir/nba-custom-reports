import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  Sparkles,
  SlidersHorizontal,
  Trophy,
  X,
  User,
  TrendingUp,
  Clock,
  Bookmark
} from 'lucide-react';
import DataTable from '../components/DataTable';
import ViewTypeSelector from '../components/ViewTypeSelector';
import PlayerCareerModal from '../PlayerCareerModal';
import { formatApiResults, sortData } from '../utils/dataFormatting';
import { getColumnsForView, getColumnMetadata } from '../utils/columnManager';
import { getViewOptions, getViewDisplayInfo } from '../utils/viewDetection';

const PLAYER_COLORS = ['#2563eb', '#9333ea', '#059669', '#ea580c'];

const TRAJECTORY_METRICS = [
  { key: 'ppg', label: 'PPG' },
  { key: 'rpg', label: 'RPG' },
  { key: 'apg', label: 'APG' },
  { key: 'spg', label: 'SPG' },
  { key: 'bpg', label: 'BPG' },
  { key: 'mpg', label: 'MPG' },
  { key: 'fg_pct', label: 'FG%' },
  { key: 'tp_pct', label: '3P%' },
  { key: 'ft_pct', label: 'FT%' }
];

const toFiniteNumber = (val) => {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

const formatMetricValue = (val, format) => {
  const num = toFiniteNumber(val);
  if (num === null) return '—';
  if (format === 'pct') return `${num.toFixed(1)}%`;
  if (format === 'int') return Math.round(num).toLocaleString();
  if (format === 'dec3') return num.toFixed(3);
  return num.toFixed(1);
};

const PlayerAvatar = ({ playerId, name, color }) => {
  const [imgError, setImgError] = useState(false);
  if (imgError || !playerId) {
    return (
      <div
        className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
        style={{ backgroundColor: color || '#2563eb' }}
      >
        {(name || '?').split(' ').map((n) => n[0]).join('').slice(0, 2)}
      </div>
    );
  }
  return (
    <img
      src={`https://cdn.nba.com/headshots/nba/latest/260x190/${playerId}.png`}
      alt={name}
      onError={() => setImgError(true)}
      className="w-12 h-12 rounded-full object-cover bg-gray-100 border-2 shrink-0"
      style={{ borderColor: color || '#2563eb' }}
    />
  );
};

const PromptResultView = ({
  result,
  onClose,
  onLoadReportConfig,
  embedded = false,
  onSaveToDashboard = null,
  canSave = false
}) => {
  const [chartMetric, setChartMetric] = useState('ppg');
  const [reportViewType, setReportViewType] = useState(
    result?.reportResponse?.viewType || 'custom'
  );
  const [reportSort, setReportSort] = useState(
    result?.reportResponse?.sortConfig || { column: null, direction: 'desc' }
  );
  const [careerModal, setCareerModal] = useState({
    isOpen: false,
    playerId: null,
    playerName: null
  });

  // Sync local view/sort/chart state when a new prompt result arrives
  React.useEffect(() => {
    setChartMetric('ppg');
    if (result?.type === 'report_query' && result.reportResponse) {
      setReportViewType(result.reportResponse.viewType || 'custom');
      setReportSort(result.reportResponse.sortConfig || { column: null, direction: 'desc' });
    } else {
      setReportViewType('custom');
      setReportSort({ column: null, direction: 'desc' });
    }
  }, [result]);

  const reportFormattedData = useMemo(() => {
    if (result?.type !== 'report_query' || !result.reportResponse?.results) return [];
    const formatted = formatApiResults(result.reportResponse.results, result.reportResponse);
    return sortData(formatted, reportSort);
  }, [result, reportSort]);

  const reportColumns = useMemo(() => {
    if (result?.type !== 'report_query' || !result.reportResponse) return [];
    return getColumnsForView(
      reportViewType,
      result.reportResponse.measure,
      result.reportResponse,
      result.reportResponse.filters
    );
  }, [result, reportViewType]);

  const reportColumnMetadata = useMemo(
    () => getColumnMetadata(reportColumns),
    [reportColumns]
  );

  const reportViewOptions = useMemo(() => {
    if (result?.type !== 'report_query' || !result.reportResponse) return [];
    return getViewOptions(result.reportResponse, result.reportResponse.filters);
  }, [result]);

  const reportViewInfo = useMemo(() => {
    if (result?.type !== 'report_query' || !result.reportResponse) return null;
    return getViewDisplayInfo(reportViewType, result.reportResponse, result.reportResponse.filters);
  }, [result, reportViewType]);

  if (!result) return null;

  const openCareerModal = (playerId, playerName) => {
    setCareerModal({ isOpen: true, playerId, playerName });
  };

  const bodyContent = (
    <>
      {/* 1. PLAYER COMPARISON VIEW */}
      {result.type === 'player_comparison' && (() => {
        const playerCount = result.players.length;
        const playerCardsGridClass =
          playerCount === 1
            ? 'grid grid-cols-1 max-w-md gap-4'
            : playerCount === 2
              ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
              : playerCount === 3
                ? 'grid grid-cols-1 md:grid-cols-3 gap-4'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4';

        const hasChartData = Boolean(result.chartData && result.chartData.length > 0);

        const comparisonTable = (
          <div className="rounded-xl border border-gray-200 overflow-hidden bg-white">
            <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 text-xs font-bold uppercase tracking-wide text-gray-600">
              Head-to-Head Metrics
            </div>
            <div className="overflow-x-auto">
              <table className="w-full table-auto divide-y divide-gray-200 text-xs sm:text-sm">
                <thead className="bg-gray-50/70">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">Metric</th>
                    {result.players.map((p, idx) => (
                      <th
                        key={p.id}
                        className="px-3 py-2 text-right text-xs font-semibold uppercase whitespace-nowrap"
                        style={{ color: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}
                      >
                        {p.name}
                      </th>
                    ))}
                    {playerCount === 2 && (
                      <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">Diff</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {result.comparisonMetrics.map((metric) => {
                    const values = result.players.map((p) => toFiniteNumber(p.summary?.[metric.key]));
                    const validVals = values.filter((v) => v !== null);
                    const bestVal = validVals.length > 0
                      ? (metric.lowerBetter ? Math.min(...validVals) : Math.max(...validVals))
                      : null;

                    const diff = playerCount === 2 && values[0] !== null && values[1] !== null
                      ? values[0] - values[1]
                      : null;

                    return (
                      <tr key={metric.key} className="hover:bg-gray-50/70">
                        <td className="px-3 py-1.5 font-medium text-gray-700 whitespace-nowrap">{metric.label}</td>
                        {result.players.map((p, idx) => {
                          const v = values[idx];
                          const isWinner = bestVal !== null && v !== null && v === bestVal && validVals.filter((x) => x === bestVal).length === 1;
                          const formatted = formatMetricValue(p.summary?.[metric.key], metric.format);
                          return (
                            <td
                              key={p.id}
                              className={`px-3 py-1.5 text-right font-mono whitespace-nowrap ${
                                isWinner ? 'font-bold text-emerald-700' : 'text-gray-700'
                              }`}
                            >
                              {isWinner ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                                  {formatted}
                                </span>
                              ) : (
                                formatted
                              )}
                            </td>
                          );
                        })}
                        {playerCount === 2 && (
                          <td className="px-3 py-1.5 text-right font-mono text-xs text-gray-500 whitespace-nowrap">
                            {diff !== null ? `${diff > 0 ? '+' : ''}${formatMetricValue(diff, metric.format)}` : '—'}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );

        return (
          <>
            {/* Side-by-side Player Cards */}
            <div className={playerCardsGridClass}>
              {result.players.map((p, idx) => {
                const color = PLAYER_COLORS[idx % PLAYER_COLORS.length];
                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-gray-200 p-4 bg-gray-50/50 hover:border-indigo-300 transition-colors"
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <PlayerAvatar playerId={p.id} name={p.name} color={color} />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openCareerModal(p.id, p.name)}
                          className="text-sm font-bold text-gray-900 hover:text-indigo-600 truncate block text-left"
                        >
                          {p.name}
                        </button>
                        <div className="text-xs text-gray-500">
                          {p.team} · {p.position}
                          {p.summary?.season_range ? ` · ${p.summary.season_range}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-white rounded-lg p-2 border border-gray-100">
                        <div className="text-[10px] uppercase text-gray-400 font-semibold">PPG</div>
                        <div className="text-base font-bold text-gray-900">{formatMetricValue(p.summary?.ppg, 'dec1')}</div>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-gray-100">
                        <div className="text-[10px] uppercase text-gray-400 font-semibold">RPG</div>
                        <div className="text-base font-bold text-gray-900">{formatMetricValue(p.summary?.rpg, 'dec1')}</div>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-gray-100">
                        <div className="text-[10px] uppercase text-gray-400 font-semibold">APG</div>
                        <div className="text-base font-bold text-gray-900">{formatMetricValue(p.summary?.apg, 'dec1')}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Chart + Head-to-Head Metrics */}
            {hasChartData ? (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                <div className="xl:col-span-7 rounded-xl border border-gray-200 p-4 bg-white flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-indigo-600" />
                      <h4 className="text-sm font-semibold text-gray-800">
                        Year-by-Year Trajectory ({TRAJECTORY_METRICS.find((m) => m.key === chartMetric)?.label})
                      </h4>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {TRAJECTORY_METRICS.map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setChartMetric(m.key)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                            chartMetric === m.key
                              ? 'bg-indigo-600 text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex-1 min-h-[22rem] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={result.chartData} margin={{ top: 8, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip
                          formatter={(value, name) => {
                            const num = toFiniteNumber(value);
                            if (num === null) return ['—', name];
                            const suffix = chartMetric.includes('pct') ? '%' : '';
                            return [`${num.toFixed(1)}${suffix}`, name];
                          }}
                        />
                        <Legend />
                        {result.players.map((p, idx) => (
                          <Line
                            key={p.id}
                            type="monotone"
                            dataKey={`${p.id}_${chartMetric}`}
                            name={p.name}
                            stroke={PLAYER_COLORS[idx % PLAYER_COLORS.length]}
                            strokeWidth={2.5}
                            dot={{ r: 4 }}
                            activeDot={{ r: 6 }}
                            connectNulls
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="xl:col-span-5">
                  {comparisonTable}
                </div>
              </div>
            ) : (
              <div className={playerCount <= 2 ? 'max-w-3xl' : 'max-w-4xl'}>
                {comparisonTable}
              </div>
            )}

            {/* Season-by-Season Breakdown Grid (Career mode) */}
            {result.mode === 'career' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {result.players.map((p, idx) => (
                  <div key={p.id} className="rounded-xl border border-gray-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide" style={{ color: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}>
                        {p.name} — Season Breakdown
                      </span>
                      <span className="text-xs text-gray-500">{p.seasons.length} seasons</span>
                    </div>
                    <div className="overflow-x-auto">
                      {p.seasons && p.seasons.length > 0 ? (
                        <table className="min-w-full text-xs divide-y divide-gray-100">
                          <thead className="bg-white text-gray-500">
                            <tr>
                              <th className="px-3 py-2 text-left">Yr</th>
                              <th className="px-3 py-2 text-left">Season</th>
                              <th className="px-3 py-2 text-left">Team</th>
                              <th className="px-3 py-2 text-right">GP</th>
                              <th className="px-3 py-2 text-right">PPG</th>
                              <th className="px-3 py-2 text-right">RPG</th>
                              <th className="px-3 py-2 text-right">APG</th>
                              <th className="px-3 py-2 text-right">FG%</th>
                              <th className="px-3 py-2 text-right">3P%</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {p.seasons.map((s) => (
                              <tr key={`${p.id}-${s.season_id}`} className="hover:bg-gray-50">
                                <td className="px-3 py-1.5 font-semibold text-gray-400">Y{s.yearNumber}</td>
                                <td className="px-3 py-1.5 font-medium text-gray-800">{s.season_id}</td>
                                <td className="px-3 py-1.5 text-gray-600">{s.team}</td>
                                <td className="px-3 py-1.5 text-right font-mono">{s.gp ?? '—'}</td>
                                <td className="px-3 py-1.5 text-right font-mono font-semibold text-gray-900">{formatMetricValue(s.ppg, 'dec1')}</td>
                                <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.rpg, 'dec1')}</td>
                                <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.apg, 'dec1')}</td>
                                <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.fg_pct, 'pct')}</td>
                                <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.tp_pct, 'pct')}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="px-4 py-6 text-center text-xs text-gray-500">
                          No season breakdown data available for this player.
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        );
      })()}

        {/* 2. TEAM COMPARISON VIEW */}
        {result.type === 'team_comparison' && (() => {
          const teamCount = result.teams.length;
          const teamCardsGridClass =
            teamCount === 1
              ? 'grid grid-cols-1 max-w-sm gap-3'
              : teamCount === 2
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                : teamCount === 3
                  ? 'grid grid-cols-1 sm:grid-cols-3 gap-3'
                  : 'grid grid-cols-2 md:grid-cols-4 gap-3';

          const categoryCount = result.categories.length;
          const teamCategoriesGridClass =
            categoryCount === 1
              ? 'grid grid-cols-1 max-w-xl gap-4'
              : categoryCount === 2
                ? 'grid grid-cols-1 lg:grid-cols-2 max-w-4xl gap-4'
                : 'grid grid-cols-1 lg:grid-cols-3 gap-4';

          return (
            <div className="space-y-5">
              <div className={teamCardsGridClass}>
                {result.teams.map((t, idx) => (
                  <div key={t.team_code} className="rounded-xl border border-gray-200 p-4 bg-gray-50/50">
                    <div className="text-lg font-bold" style={{ color: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}>
                      {t.team_code}
                    </div>
                    <div className="text-xs text-gray-500 mb-2">{t.team_name}</div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-bold text-gray-900">
                        {t.stats?.wins ?? 0}–{t.stats?.losses ?? 0}
                      </span>
                      <span className="text-xs text-gray-500">({t.stats?.win_pct ?? 0}%)</span>
                    </div>
                    <div className="text-xs text-gray-600 mt-1">
                      Net Rating: <span className="font-semibold">{t.stats?.net_rating ?? '—'}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className={teamCategoriesGridClass}>
                {result.categories.map((cat) => (
                  <div key={cat.name} className="rounded-xl border border-gray-200 overflow-hidden bg-white">
                    <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-bold uppercase text-gray-600">
                      {cat.name}
                    </div>
                    <table className="w-full table-auto text-xs divide-y divide-gray-100">
                      <thead className="bg-white">
                        <tr>
                          <th className="px-3 py-2 text-left text-gray-500">Metric</th>
                          {result.teams.map((t, idx) => (
                            <th key={t.team_code} className="px-3 py-2 text-right font-bold" style={{ color: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}>
                              {t.team_code}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {cat.metrics.map((m) => {
                          const vals = result.teams.map((t) => toFiniteNumber(t.stats?.[m.key]));
                          const valid = vals.filter((v) => v !== null);
                          const best = valid.length ? (m.lowerBetter ? Math.min(...valid) : Math.max(...valid)) : null;
                          return (
                            <tr key={m.key}>
                              <td className="px-3 py-1.5 font-medium text-gray-700">{m.label}</td>
                              {result.teams.map((t, idx) => {
                                const isWinner = best !== null && vals[idx] !== null && vals[idx] === best && valid.filter((x) => x === best).length === 1;
                                const formatted = formatMetricValue(t.stats?.[m.key], m.format);
                                return (
                                  <td
                                    key={t.team_code}
                                    className={`px-3 py-1.5 text-right font-mono ${isWinner ? 'font-bold text-emerald-700' : 'text-gray-700'}`}
                                  >
                                    {isWinner ? (
                                      <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                                        {formatted}
                                      </span>
                                    ) : (
                                      formatted
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* 3. PLAYER SPOTLIGHT VIEW */}
        {result.type === 'player_spotlight' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
              <div className="flex items-center gap-3">
                <PlayerAvatar playerId={result.player.id} name={result.player.name} color="#2563eb" />
                <div>
                  <h4 className="text-lg font-bold text-gray-900">{result.player.name}</h4>
                  <p className="text-xs text-gray-500">
                    {result.player.team} · {result.player.position} · Age {result.player.age || '—'} · {result.organizerDescription}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openCareerModal(result.player.id, result.player.name)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <User className="w-3.5 h-3.5" />
                <span>Open Full Career Profile</span>
              </button>
            </div>

            {result.currentSeason && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                {[
                  { label: 'PPG', val: result.currentSeason.ppg, format: 'dec1' },
                  { label: 'RPG', val: result.currentSeason.rpg, format: 'dec1' },
                  { label: 'APG', val: result.currentSeason.apg, format: 'dec1' },
                  { label: 'TS%', val: result.currentSeason.ts_pct, format: 'pct' },
                  { label: 'USG%', val: result.currentSeason.usg_pct, format: 'pct' },
                  { label: 'Paint PTS', val: result.currentSeason.paint_pts, format: 'dec1' },
                  { label: 'Deflections', val: result.currentSeason.deflections, format: 'dec1' },
                  { label: '%UAST FGM', val: result.currentSeason.pct_uast_fgm, format: 'pct' }
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-gray-200 p-3 text-center bg-white">
                    <div className="text-[10px] font-semibold uppercase text-gray-400">{item.label}</div>
                    <div className="text-base font-bold text-gray-900 mt-0.5">{formatMetricValue(item.val, item.format)}</div>
                  </div>
                ))}
              </div>
            )}

            {result.recentGames && result.recentGames.length > 0 && (
              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-bold uppercase text-gray-600">
                  Recent 2026–27 Game Log ({result.recentGames.length} games)
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs divide-y divide-gray-100">
                    <thead className="bg-white text-gray-500">
                      <tr>
                        <th className="px-3 py-2 text-left">Date</th>
                        <th className="px-3 py-2 text-left">Opp</th>
                        <th className="px-3 py-2 text-right">MIN</th>
                        <th className="px-3 py-2 text-right">PTS</th>
                        <th className="px-3 py-2 text-right">REB</th>
                        <th className="px-3 py-2 text-right">AST</th>
                        <th className="px-3 py-2 text-right">STL</th>
                        <th className="px-3 py-2 text-right">BLK</th>
                        <th className="px-3 py-2 text-right">FG</th>
                        <th className="px-3 py-2 text-right">3PT</th>
                        <th className="px-3 py-2 text-right">TS%</th>
                        <th className="px-3 py-2 text-right">Paint</th>
                        <th className="px-3 py-2 text-right">DEFL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {result.recentGames.map((g, i) => (
                        <tr key={`${g.game_date || 'date'}-${g.opponent || 'opp'}-${g.pts ?? ''}-${g.mins ?? ''}-${i}`} className="hover:bg-gray-50">
                          <td className="px-3 py-1.5 text-gray-700">{g.game_date ? String(g.game_date).slice(0, 10) : '—'}</td>
                          <td className="px-3 py-1.5 font-semibold text-gray-800">{g.opponent ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.mins ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold text-gray-900">{g.pts ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.reb ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.ast ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.stl ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.blk ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.fgm ?? '—'}-{g.fga ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.tpm ?? '—'}-{g.tpa ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.ts_pct !== null && g.ts_pct !== undefined ? `${g.ts_pct}%` : '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.paint_pts ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{g.deflections ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {result.careerSummary && result.careerSummary.seasons_count > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-gray-500">
                  Career Summary{result.careerSummary.season_range ? ` (${result.careerSummary.season_range})` : ''}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                  {[
                    { label: 'Seasons', val: result.careerSummary.seasons_count, format: 'int' },
                    { label: 'GP', val: result.careerSummary.gp, format: 'int' },
                    { label: 'PPG', val: result.careerSummary.ppg, format: 'dec1' },
                    { label: 'RPG', val: result.careerSummary.rpg, format: 'dec1' },
                    { label: 'APG', val: result.careerSummary.apg, format: 'dec1' },
                    { label: 'FG%', val: result.careerSummary.fg_pct, format: 'pct' },
                    { label: '3P%', val: result.careerSummary.tp_pct, format: 'pct' },
                    { label: 'FT%', val: result.careerSummary.ft_pct, format: 'pct' }
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-gray-200 p-3 text-center bg-white">
                      <div className="text-[10px] font-semibold uppercase text-gray-400">{item.label}</div>
                      <div className="text-base font-bold text-gray-900 mt-0.5">{formatMetricValue(item.val, item.format)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.seasons && result.seasons.length > 0 && (
              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 text-xs font-bold uppercase text-gray-600">
                  Career Season Breakdown ({result.seasons.length} seasons)
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs divide-y divide-gray-100">
                    <thead className="bg-white text-gray-500">
                      <tr>
                        <th className="px-3 py-2 text-left">Yr</th>
                        <th className="px-3 py-2 text-left">Season</th>
                        <th className="px-3 py-2 text-left">Team</th>
                        <th className="px-3 py-2 text-right">GP</th>
                        <th className="px-3 py-2 text-right">PPG</th>
                        <th className="px-3 py-2 text-right">RPG</th>
                        <th className="px-3 py-2 text-right">APG</th>
                        <th className="px-3 py-2 text-right">FG%</th>
                        <th className="px-3 py-2 text-right">3P%</th>
                        <th className="px-3 py-2 text-right">FT%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {result.seasons.map((s) => (
                        <tr key={`${result.player.id}-${s.season_id}`} className="hover:bg-gray-50">
                          <td className="px-3 py-1.5 font-semibold text-gray-400">Y{s.yearNumber}</td>
                          <td className="px-3 py-1.5 font-medium text-gray-800">{s.season_id}</td>
                          <td className="px-3 py-1.5 text-gray-600">{s.team}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{s.gp ?? '—'}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-semibold text-gray-900">{formatMetricValue(s.ppg, 'dec1')}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.rpg, 'dec1')}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.apg, 'dec1')}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.fg_pct, 'pct')}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.tp_pct, 'pct')}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{formatMetricValue(s.ft_pct, 'pct')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {!result.currentSeason && (!result.recentGames || result.recentGames.length === 0) && (
              <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-6 text-center text-sm text-gray-500">
                {result.seasons && result.seasons.length > 0
                  ? 'No current-season games found for the selected scope. Showing career history above.'
                  : 'No current-season or career game data available for this player.'}
              </div>
            )}
          </div>
        )}

        {/* 4. GENERATED REPORT QUERY VIEW */}
        {result.type === 'report_query' && result.reportResponse && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ViewTypeSelector
                viewType={reportViewType}
                viewOptions={reportViewOptions}
                detectedViewType={result.reportResponse.queryMetadata?.recommendedViewType}
                viewInfo={reportViewInfo}
                onViewTypeChange={setReportViewType}
                isLoading={false}
              />
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                {reportFormattedData.length} {result.reportResponse.measure.toLowerCase()} matched
              </span>
            </div>

            <DataTable
              data={reportFormattedData}
              columns={reportColumns}
              columnMetadata={reportColumnMetadata}
              sortConfig={reportSort}
              onSort={(column) =>
                setReportSort((prev) => ({
                  column,
                  direction: prev.column === column && prev.direction === 'desc' ? 'asc' : 'desc'
                }))
              }
              measure={result.reportResponse.measure}
              viewType={reportViewType}
              isLoading={false}
            />
          </div>
        )}
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-6">
        {bodyContent}
        <PlayerCareerModal
          isOpen={careerModal.isOpen}
          onClose={() => setCareerModal({ isOpen: false, playerId: null, playerName: null })}
          playerId={careerModal.playerId}
          playerName={careerModal.playerName}
        />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-indigo-200 shadow-sm overflow-hidden">
      {/* Header + Interpretation Bar */}
      <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-purple-50 px-5 py-4 border-b border-indigo-100">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
              <h3 className="text-base font-bold text-gray-900">{result.title}</h3>
              {result.elapsedMs !== undefined && (
                <span className="inline-flex items-center gap-1 text-xs text-gray-500 bg-white/80 px-2 py-0.5 rounded-full border border-gray-200">
                  <Clock className="w-3 h-3" />
                  {result.elapsedMs}ms
                </span>
              )}
            </div>

            {/* Interpretation Chips */}
            {result.interpretation && result.interpretation.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.interpretation.map((chip, idx) => (
                  <span
                    key={`${chip.label}-${chip.value}-${idx}`}
                    className="inline-flex items-center text-xs bg-white/90 border border-indigo-200/80 text-gray-700 px-2.5 py-0.5 rounded-full"
                  >
                    <span className="font-semibold text-indigo-700 mr-1">{chip.label}:</span>
                    {chip.value}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canSave && onSaveToDashboard && (
              <button
                type="button"
                onClick={() => onSaveToDashboard(result)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors shadow-sm"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Save to Dashboard</span>
              </button>
            )}
            {result.type === 'report_query' && onLoadReportConfig && (
              <button
                type="button"
                onClick={() =>
                  onLoadReportConfig(
                    {
                      ...result.reportConfig,
                      viewType: reportViewType,
                      sortConfig: reportSort
                    },
                    result.reportResponse
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Open in Report Builder</span>
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-white/70 rounded-lg transition-colors"
                title="Close result"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-5 space-y-6">{bodyContent}</div>

      {/* Career Modal triggered by clicking player names */}
      <PlayerCareerModal
        isOpen={careerModal.isOpen}
        onClose={() => setCareerModal({ isOpen: false, playerId: null, playerName: null })}
        playerId={careerModal.playerId}
        playerName={careerModal.playerName}
      />
    </div>
  );
};

export default PromptResultView;
