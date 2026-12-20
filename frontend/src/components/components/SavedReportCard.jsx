import React from 'react';
import { Edit3, Trash2, Heart, Maximize2, Minimize2, Loader2 } from 'lucide-react';
import { getColumnKey } from '../utils/columnManager';
import { sortData } from '../utils/dataFormatting';

const SHORT_STAT_LABELS = {
  'Offensive Rating': 'ORTG',
  'Defensive Rating': 'DRTG',
  'Net Rating': 'NET',
  'Usage %': 'USG%',
  'True Shooting %': 'TS%',
  'Effective FG%': 'eFG%',
  'Assist %': 'AST%',
  'Assist Turnover Ratio': 'AST/TO',
  'Assist Ratio': 'AST R',
  'Offensive Rebound %': 'OREB%',
  'Defensive Rebound %': 'DREB%',
  'Rebound %': 'REB%',
  'Turnover %': 'TOV%',
  'Games Played': 'GP',
  'Win %': 'WIN%',
  'PTS Off TOV': 'POT',
  '2nd Chance PTS': '2ND',
  'Fast Break PTS': 'FB',
  'Paint PTS': 'PNT',
  'Opp Paint PTS': 'OPNT',
  'Deflections': 'DEFL',
  'Contested Shots': 'CONT',
  'Screen Assists': 'SAST',
  'Screen AST PTS': 'SPTS',
  'Loose Balls': 'LBR',
  'Box Outs': 'BOX',
  'Charges Drawn': 'CHG',
  'Distance (mi)': 'DIST',
  'Touches': 'TCH',
  'Secondary AST': '2AST',
  'Free Throw AST': 'FTAST',
  'Passes': 'PASS',
  'Contested FG%': 'CFG%',
  'Rim DFG%': 'RIM%',
  'Speed (mph)': 'SPD',
  '%FGA 3PT': '3PAr',
  '%PTS Midrange': '%MID',
  '%PTS 3PT': '%3PT',
  '%PTS Paint': '%PNT',
  '%PTS Fast Break': '%FB',
  '%PTS FT': '%FT',
  '%PTS Off TOV': '%POT',
  '%AST FGM': '%AST',
  '%UAST FGM': '%UAST',
  '%AST 3PM': '%A3',
  '%UAST 2PM': '%U2',
  'FTA Rate': 'FTr',
  'Opp eFG%': 'OeFG',
  'Opp FTA Rate': 'OFTr',
  'Opp TOV%': 'OTOV',
  'Opp OREB%': 'OORB'
};

const IDENTITY_FILTERS = new Set(['Team', 'TEAM', 'Name', 'Age', 'AGE', 'Position']);

const getShortLabel = (col) => SHORT_STAT_LABELS[col] || col;

const formatStatValue = (col, val) => {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  if (col.includes('%')) return `${num.toFixed(1)}%`;
  if (col === 'PIE') return num.toFixed(3);
  if (['Games Played', 'Wins', 'Losses'].includes(col)) return String(Math.round(num));
  return num.toFixed(1);
};

const getRelevantStatColumns = (report, preview) => {
  const filters = preview?.filters || report.filters || [];
  const sortCol = preview?.sortConfig?.column || report.sortConfig?.column;
  const cols = [];

  filters.forEach((f) => {
    const col = f.type === 'Points' ? 'PTS' : f.type;
    if (col && !IDENTITY_FILTERS.has(col) && !cols.includes(col)) {
      cols.push(col);
    }
  });

  if (sortCol && !IDENTITY_FILTERS.has(sortCol) && !cols.includes(sortCol)) {
    cols.push(sortCol);
  }

  // Fill up to 2 relevant stat columns with sensible defaults
  const defaults = report.measure === 'Teams'
    ? ['PTS', 'Net Rating', 'Win %']
    : ['PTS', 'True Shooting %', 'REB'];

  for (const def of defaults) {
    if (cols.length >= 2) break;
    if (!cols.includes(def)) cols.push(def);
  }

  return cols.slice(0, 2);
};

const PROMPT_REPORT_BADGES = {
  player_comparison: {
    label: 'Comparison',
    className: 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
  },
  team_comparison: {
    label: 'Team Matchup',
    className: 'bg-purple-50 text-purple-700 border border-purple-200/80'
  },
  player_spotlight: {
    label: 'Spotlight',
    className: 'bg-amber-50 text-amber-700 border border-amber-200/80'
  }
};

const fmtDec1 = (val) => {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(1) : '—';
};

const fmtPct = (val) => {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  return Number.isFinite(num) ? `${num.toFixed(1)}%` : '—';
};

const fmtSignedDec1 = (val) => {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  return `${num > 0 ? '+' : ''}${num.toFixed(1)}`;
};

const getComparisonScopeLabel = (promptData, report) => {
  const scope = promptData?.scope || report.promptConfig?.scope;
  if (scope) {
    if (typeof scope === 'string') return scope;
    if (scope.label) return scope.label;
    const suffix = scope.seasonType === 'playoffs' ? ' Playoffs' : '';
    if (scope.mode === 'first_n' && scope.count) return `First ${scope.count} Seasons${suffix}`;
    if (scope.mode === 'last_n' && scope.count) return `Last ${scope.count} Seasons${suffix}`;
    if (scope.mode === 'current_season') {
      return promptData?.organizerDescription || report.organizerDescription || '2026-27 Season';
    }
    if (scope.mode === 'all') return `Career${suffix || ' Totals'}`;
  }
  return promptData?.organizerDescription || report.organizerDescription || 'Career';
};

const SavedReportCard = ({
  report,
  preview,
  isExpanded,
  isLoading,
  isEditing,
  onToggleExpand,
  onEdit,
  onDelete
}) => {
  const reportType = report.reportType || preview?.reportType || 'report_query';
  const isPromptReport = reportType !== 'report_query';
  const promptData = preview?.promptData || null;
  const categoryBadge = PROMPT_REPORT_BADGES[reportType] || null;

  const statCols = getRelevantStatColumns(report, preview);
  const rawRows = preview?.data || [];
  const sortConfig = preview?.sortConfig || report.sortConfig;
  const sortedRows = !isPromptReport && rawRows.length > 0
    ? sortData(
        rawRows,
        sortConfig?.column
          ? sortConfig
          : { column: statCols[0] || 'PTS', direction: 'desc' }
      )
    : [];
  const topRows = sortedRows.slice(0, 3);
  const totalCount = sortedRows.length;
  const previewLoading = isLoading || preview?.loading;

  const subtitleLabel =
    reportType === 'player_comparison'
      ? getComparisonScopeLabel(promptData, report)
      : promptData?.organizerDescription || report.organizerDescription || 'All Games';

  const getFooterSummary = () => {
    if (previewLoading && !promptData && totalCount === 0) {
      return 'Loading preview...';
    }
    if (reportType === 'player_comparison') {
      const count = promptData?.players?.length || 0;
      return count > 0 ? `${count} players · ${getComparisonScopeLabel(promptData, report)}` : 'Comparison';
    }
    if (reportType === 'team_comparison') {
      const count = promptData?.teams?.length || 0;
      return count > 0 ? `${count} teams compared` : 'Team matchup';
    }
    if (reportType === 'player_spotlight') {
      if (promptData?.recentGames?.length > 0) {
        return `${promptData.recentGames.length} recent games`;
      }
      if (promptData?.seasons?.length > 0) {
        return `${promptData.seasons.length} career seasons`;
      }
      return 'Player spotlight';
    }
    if (totalCount > 0) {
      return totalCount > 3
        ? `${totalCount} ${report.measure.toLowerCase()} (+${totalCount - 3} more)`
        : `${totalCount} ${report.measure.toLowerCase()}`;
    }
    return '0 results';
  };

  return (
    <div
      onClick={() => !isLoading && !isEditing && onToggleExpand()}
      className={`group relative flex flex-col justify-between rounded-xl border bg-white p-4 cursor-pointer transition-all ${
        isEditing
          ? 'border-amber-400 ring-2 ring-amber-200 bg-amber-50/30'
          : isExpanded
            ? 'border-blue-500 ring-2 ring-blue-100 shadow-sm'
            : 'border-gray-200 hover:border-blue-300 hover:shadow-sm'
      }`}
    >
      {/* Card Header */}
      <div>
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h4 className="font-semibold text-sm text-gray-900 truncate" title={report.name}>
                {report.name}
              </h4>
              {report.isFavorite && (
                <Heart className="w-3.5 h-3.5 text-red-500 fill-current flex-shrink-0" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-gray-500">
              {categoryBadge && (
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded font-medium ${categoryBadge.className}`}>
                  {categoryBadge.label}
                </span>
              )}
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-medium">
                {report.measure}
              </span>
              <span className="text-gray-300">·</span>
              <span className="truncate">{subtitleLabel}</span>
            </div>
          </div>

          {/* Hover & Active Actions */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {!isPromptReport && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                  className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded"
                  title="Edit report"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                title="Delete report"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <span
              className={`p-1 rounded ${
                isExpanded
                  ? 'text-blue-600 bg-blue-50'
                  : 'text-gray-400 group-hover:text-blue-600'
              }`}
              title={isExpanded ? 'Minimize report' : 'Expand full report'}
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
              ) : isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </span>
          </div>
        </div>

        {/* Summary Preview Body */}
        <div className="border-t border-gray-100 pt-2.5">
          {previewLoading && !promptData && topRows.length === 0 ? (
            <div className="space-y-2 py-1">
              <div className="h-3.5 bg-gray-100 rounded animate-pulse w-full" />
              <div className="h-3.5 bg-gray-100 rounded animate-pulse w-5/6" />
              <div className="h-3.5 bg-gray-100 rounded animate-pulse w-4/6" />
            </div>
          ) : reportType === 'player_comparison' ? (
            promptData?.players?.length > 0 ? (
              <div>
                <div className="grid grid-cols-12 gap-1 text-[11px] font-medium text-gray-400 uppercase tracking-wide pb-1">
                  <div className="col-span-6 truncate">{getComparisonScopeLabel(promptData, report)}</div>
                  <div className="col-span-2 text-right">PPG</div>
                  <div className="col-span-2 text-right">RPG</div>
                  <div className="col-span-2 text-right">APG</div>
                </div>
                <div className="divide-y divide-gray-50">
                  {promptData.players.slice(0, 3).map((p, idx) => (
                    <div
                      key={p.id || idx}
                      className="grid grid-cols-12 gap-1 items-center py-1 text-xs"
                    >
                      <div className="col-span-6 flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-gray-800 truncate">{p.name}</span>
                        {p.team && p.team !== '—' && (
                          <span className="text-[11px] text-gray-400 flex-shrink-0">{p.team}</span>
                        )}
                      </div>
                      <div className="col-span-2 text-right tabular-nums font-semibold text-gray-900">
                        {fmtDec1(p.summary?.ppg)}
                      </div>
                      <div className="col-span-2 text-right tabular-nums text-gray-600">
                        {fmtDec1(p.summary?.rpg)}
                      </div>
                      <div className="col-span-2 text-right tabular-nums text-gray-600">
                        {fmtDec1(p.summary?.apg)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-3 text-xs text-gray-400 text-center">
                {preview?.error ? 'Click to load comparison' : 'Click to view comparison'}
              </div>
            )
          ) : reportType === 'team_comparison' ? (
            promptData?.teams?.length > 0 ? (
              <div>
                <div className="grid grid-cols-12 gap-1 text-[11px] font-medium text-gray-400 uppercase tracking-wide pb-1">
                  <div className="col-span-5">Team</div>
                  <div className="col-span-3 text-right">W-L</div>
                  <div className="col-span-2 text-right">NET</div>
                  <div className="col-span-2 text-right">PPG</div>
                </div>
                <div className="divide-y divide-gray-50">
                  {promptData.teams.slice(0, 3).map((t, idx) => (
                    <div
                      key={t.team_code || idx}
                      className="grid grid-cols-12 gap-1 items-center py-1 text-xs"
                    >
                      <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-gray-800">{t.team_code}</span>
                        {t.team_name && (
                          <span className="text-[11px] text-gray-400 truncate">{t.team_name}</span>
                        )}
                      </div>
                      <div className="col-span-3 text-right tabular-nums font-semibold text-gray-900">
                        {t.stats?.wins ?? 0}-{t.stats?.losses ?? 0}
                      </div>
                      <div className="col-span-2 text-right tabular-nums text-gray-600">
                        {fmtSignedDec1(t.stats?.net_rating)}
                      </div>
                      <div className="col-span-2 text-right tabular-nums text-gray-600">
                        {fmtDec1(t.stats?.pts)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-3 text-xs text-gray-400 text-center">
                {preview?.error ? 'Click to load matchup' : 'Click to view team matchup'}
              </div>
            )
          ) : reportType === 'player_spotlight' ? (
            promptData?.player ? (
              <div className="space-y-2 py-0.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-gray-900 truncate">{promptData.player.name}</span>
                    {promptData.player.team && (
                      <span className="text-[11px] text-gray-400 flex-shrink-0">{promptData.player.team}</span>
                    )}
                  </div>
                  <span className="text-[11px] text-gray-400 flex-shrink-0">
                    {promptData.currentSeason ? '2026-27' : 'Career'}
                  </span>
                </div>
                {(() => {
                  const s = promptData.currentSeason || promptData.careerSummary;
                  if (!s) {
                    return <div className="text-xs text-gray-400">No stat line available</div>;
                  }
                  const hasTs = s.ts_pct !== null && s.ts_pct !== undefined;
                  return (
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      <div className="rounded bg-gray-50 px-1.5 py-1">
                        <div className="text-[10px] text-gray-400 font-medium">PPG</div>
                        <div className="text-xs font-semibold text-gray-900 tabular-nums">{fmtDec1(s.ppg)}</div>
                      </div>
                      <div className="rounded bg-gray-50 px-1.5 py-1">
                        <div className="text-[10px] text-gray-400 font-medium">RPG</div>
                        <div className="text-xs font-semibold text-gray-900 tabular-nums">{fmtDec1(s.rpg)}</div>
                      </div>
                      <div className="rounded bg-gray-50 px-1.5 py-1">
                        <div className="text-[10px] text-gray-400 font-medium">APG</div>
                        <div className="text-xs font-semibold text-gray-900 tabular-nums">{fmtDec1(s.apg)}</div>
                      </div>
                      <div className="rounded bg-gray-50 px-1.5 py-1">
                        <div className="text-[10px] text-gray-400 font-medium">{hasTs ? 'TS%' : 'FG%'}</div>
                        <div className="text-xs font-semibold text-gray-900 tabular-nums">
                          {fmtPct(hasTs ? s.ts_pct : s.fg_pct)}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="py-3 text-xs text-gray-400 text-center">
                {preview?.error ? 'Click to load spotlight' : 'Click to view player spotlight'}
              </div>
            )
          ) : topRows.length > 0 ? (
            <div>
              <div className="grid grid-cols-12 gap-1 text-[11px] font-medium text-gray-400 uppercase tracking-wide pb-1">
                <div className="col-span-6">{report.measure === 'Teams' ? 'Team' : 'Top 3'}</div>
                {statCols.map((col) => (
                  <div
                    key={col}
                    className={`${statCols.length === 1 ? 'col-span-6' : 'col-span-3'} text-right truncate`}
                    title={col}
                  >
                    {getShortLabel(col)}
                  </div>
                ))}
              </div>
              <div className="divide-y divide-gray-50">
                {topRows.map((row, idx) => (
                  <div
                    key={row.player_id || row.team || idx}
                    className="grid grid-cols-12 gap-1 items-center py-1 text-xs"
                  >
                    <div className="col-span-6 flex items-center gap-1.5 min-w-0">
                      <span className="text-gray-400 font-mono text-[11px] w-3 flex-shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-gray-800 truncate">
                        {report.measure === 'Teams' ? row.team : row.name}
                      </span>
                      {report.measure !== 'Teams' && row.team && (
                        <span className="text-[11px] text-gray-400 flex-shrink-0">
                          {row.team}
                        </span>
                      )}
                    </div>
                    {statCols.map((col, colIdx) => {
                      const key = getColumnKey(col);
                      return (
                        <div
                          key={col}
                          className={`${
                            statCols.length === 1 ? 'col-span-6' : 'col-span-3'
                          } text-right tabular-nums ${
                            colIdx === 0 ? 'font-semibold text-gray-900' : 'text-gray-600'
                          }`}
                        >
                          {formatStatValue(col, row[key])}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-3 text-xs text-gray-400 text-center">
              {preview?.error ? 'Click to load report' : 'No matching results'}
            </div>
          )}
        </div>
      </div>

      {/* Compact Card Footer */}
      <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
        <span className="text-gray-500 truncate pr-2">
          {getFooterSummary()}
        </span>
        <span className={`font-medium flex-shrink-0 ${isEditing ? 'text-amber-600' : isExpanded ? 'text-blue-600' : 'text-gray-400 group-hover:text-blue-600'}`}>
          {isEditing ? 'Editing' : isExpanded ? 'Expanded' : 'Expand'}
        </span>
      </div>
    </div>
  );
};

export default SavedReportCard;
