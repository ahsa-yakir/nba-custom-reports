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
  const statCols = getRelevantStatColumns(report, preview);
  const rawRows = preview?.data || [];
  const sortConfig = preview?.sortConfig || report.sortConfig;
  const sortedRows = rawRows.length > 0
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
            <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-500">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-medium">
                {report.measure}
              </span>
              <span className="text-gray-300">·</span>
              <span className="truncate">{report.organizerDescription || 'All Games'}</span>
            </div>
          </div>

          {/* Hover & Active Actions */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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

        {/* Top 3 Summary Table */}
        <div className="border-t border-gray-100 pt-2.5">
          {previewLoading && topRows.length === 0 ? (
            <div className="space-y-2 py-1">
              <div className="h-3.5 bg-gray-100 rounded animate-pulse w-full" />
              <div className="h-3.5 bg-gray-100 rounded animate-pulse w-5/6" />
              <div className="h-3.5 bg-gray-100 rounded animate-pulse w-4/6" />
            </div>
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
        <span className="text-gray-500">
          {totalCount > 0
            ? totalCount > 3
              ? `${totalCount} ${report.measure.toLowerCase()} (+${totalCount - 3} more)`
              : `${totalCount} ${report.measure.toLowerCase()}`
            : previewLoading
              ? 'Loading preview...'
              : '0 results'}
        </span>
        <span className={`font-medium ${isEditing ? 'text-amber-600' : isExpanded ? 'text-blue-600' : 'text-gray-400 group-hover:text-blue-600'}`}>
          {isEditing ? 'Editing' : isExpanded ? 'Expanded' : 'Expand'}
        </span>
      </div>
    </div>
  );
};

export default SavedReportCard;
