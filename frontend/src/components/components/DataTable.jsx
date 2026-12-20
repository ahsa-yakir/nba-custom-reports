import React, { useState } from 'react';
import { ChevronUp, ChevronDown, Minus, Info } from 'lucide-react';
import { getValueForColumn, formatTableValue } from '../utils/dataFormatting';
import { getColumnTooltip } from '../utils/columnManager';
import PlayerCareerModal from '../PlayerCareerModal';

// Crisp, single-line NBA header labels across all 4 stat categories (full name shown on hover)
const HEADER_LABELS = {
  'Games Played': 'GP',
  'Win %': 'WIN%',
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
  'Paint PTS': 'PAINT',
  'Fast Break PTS': 'FB PTS',
  'Second Chance PTS': '2ND CH',
  'PTS Off TOV': 'OFF TOV',
  'Opp Paint PTS': 'OPP PNT',
  'Opp Fast Break PTS': 'OPP FB',
  'Fouls Drawn': 'FD',
  'Contested Shots': 'CONTEST',
  'Deflections': 'DEFL',
  'Charges Drawn': 'CHG',
  'Screen Assists': 'SCR AST',
  'Loose Balls': 'LBR',
  'Box Outs': 'BOX OUT',
  'Touches': 'TOUCH',
  'Passes': 'PASS',
  'Distance': 'DIST',
  'Speed': 'SPD',
  'Secondary AST': '2ND AST',
  'Contested FG%': 'C-FG%',
  'Rim DFG%': 'RIM DFG%',
  '%FGA 3PT': '%FGA 3P',
  '%PTS Midrange': '%PTS MID',
  '%PTS 3PT': '%PTS 3P',
  '%PTS Paint': '%PTS PNT',
  '%PTS Fast Break': '%PTS FB',
  '%PTS FT': '%PTS FT',
  '%PTS Off TOV': '%PTS TOV',
  '%AST FGM': '%AST FG',
  '%UAST FGM': '%UAST FG',
  '%AST 3PM': '%AST 3P',
  '%UAST 2PM': '%UAST 2P',
  'FTA Rate': 'FTr',
  'Opp eFG%': 'OPP eFG%',
  'Opp FTA Rate': 'OPP FTr',
  'Opp TOV%': 'OPP TOV%',
  'Opp OREB%': 'OPP ORB%'
};

const getHeaderLabel = (column) => HEADER_LABELS[column] || column;

const DataTable = ({ 
  data, 
  columns, 
  columnMetadata, 
  sortConfig, 
  viewType, 
  measure, 
  onSort, 
  isLoading 
}) => {
  const [careerModal, setCareerModal] = useState({
    isOpen: false,
    playerId: null,
    playerName: null
  });

  const safeData = Array.isArray(data) ? data : [];
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeMetadata = Array.isArray(columnMetadata) ? columnMetadata : [];
  const safeSortConfig = sortConfig || { column: null, direction: 'desc' };
  const measureLabel = measure ? measure.toLowerCase() : 'items';

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded mb-4"></div>
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-12 bg-gray-100 rounded mb-2"></div>
        ))}
      </div>
    );
  }

  if (safeData.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        <div className="text-lg font-medium mb-2">No data available</div>
        <div className="text-sm">Try adjusting your filters or generating a new report.</div>
      </div>
    );
  }

  const getSortIcon = (column) => {
    if (safeSortConfig.column !== column) {
      return <Minus className="w-4 h-4 text-gray-300" />;
    }
    return safeSortConfig.direction === 'asc' 
      ? <ChevronUp className="w-4 h-4 text-blue-500" />
      : <ChevronDown className="w-4 h-4 text-blue-500" />;
  };

  const getCellClassName = (column, value) => {
    let baseClass = "px-3.5 py-2.5 text-sm whitespace-nowrap";
    
    if (column === 'Name') {
      baseClass += " text-left font-medium min-w-[11rem] sticky left-0 bg-white z-10";
    } else if (['Team', 'TEAM'].includes(column)) {
      baseClass += ` text-left font-medium${measure === 'Teams' ? ' sticky left-0 bg-white z-10' : ''}`;
    } else {
      baseClass += " text-right tabular-nums";
    }

    // Highlight null/missing stats
    if ((viewType === 'advanced' || viewType === 'hustle' || viewType === 'scoring') && (value === null || value === undefined)) {
      baseClass += " text-gray-400";
    }

    return baseClass;
  };

  const handlePlayerClick = (item) => {
    // Only handle clicks for player names in Players measure
    if (measure !== 'Players') return;

    // Extract player ID and name from the item
    // Try multiple possible fields for player ID
    const playerId = item.player_id || item.id || item.playerId;
    const playerName = item.name || getValueForColumn(item, 'Name');

    if (playerId && playerName) {
      console.log('Opening career modal for:', { playerId, playerName });
      setCareerModal({
        isOpen: true,
        playerId: playerId,
        playerName: playerName
      });
    } else {
      console.warn('Unable to extract player ID for career modal', item);
      console.warn('Available fields:', Object.keys(item));
      
      // Fallback: try to use the player name as ID for search
      if (playerName) {
        console.log('Attempting fallback: using player name for search');
        // You could implement a search-by-name fallback here
        // For now, show an alert to the user
        alert(`Career data not available for ${playerName}. Player ID missing from data.`);
      }
    }
  };

  const renderCellValue = (item, column) => {
    const value = getValueForColumn(item, column);
    
    if (value === null || value === undefined) {
      return <span className="text-gray-400">-</span>;
    }

    const columnMeta = safeMetadata.find(m => m.key === column);
    const formattedValue = formatTableValue(value, column, columnMeta?.format);

    // Make player names clickable for Players measure
    if (column === 'Name' && measure === 'Players') {
      return (
        <button
          onClick={() => handlePlayerClick(item)}
          className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer text-left font-medium"
          title={`View ${value}'s career stats`}
        >
          {formattedValue}
        </button>
      );
    }

    return formattedValue;
  };

  const closeCareerModal = () => {
    setCareerModal({
      isOpen: false,
      playerId: null,
      playerName: null
    });
  };

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {safeColumns.map((column) => {
                const tooltip = getColumnTooltip(column);
                const label = getHeaderLabel(column);
                const isLeftAligned = ['Name', 'Team', 'TEAM'].includes(column);
                const isSticky = column === 'Name' || (measure === 'Teams' && ['Team', 'TEAM'].includes(column));
                const fullTooltip = tooltip ? `${column}: ${tooltip}` : (label !== column ? column : undefined);
                
                let headerClass = "px-3.5 py-3 text-[11px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap cursor-pointer hover:bg-gray-100 select-none transition-colors";
                headerClass += isLeftAligned ? " text-left" : " text-right";
                if (column === 'Name') {
                  headerClass += " min-w-[11rem]";
                }
                if (isSticky) {
                  headerClass += " sticky left-0 bg-gray-50 z-20";
                }
                
                return (
                  <th
                    key={column}
                    className={headerClass}
                    onClick={() => onSort(column)}
                    title={fullTooltip}
                  >
                    <div className={`inline-flex items-center gap-1 ${isLeftAligned ? 'justify-start' : 'justify-end'}`}>
                      <span>{label}</span>
                      {tooltip && (
                        <Info className="w-3 h-3 text-gray-400 shrink-0" />
                      )}
                      {getSortIcon(column)}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {safeData.map((item, index) => (
              <tr 
                key={item.player_id || item.team || index} 
                className={`hover:bg-gray-50 ${
                  item._has_advanced_data === false && viewType === 'advanced' 
                    ? 'bg-yellow-50' 
                    : ''
                }`}
              >
                {safeColumns.map((column) => (
                  <td
                    key={column}
                    className={getCellClassName(column, getValueForColumn(item, column))}
                  >
                    {renderCellValue(item, column)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        
        {/* Table footer with metadata */}
        <div className="mt-4 flex items-center justify-between text-xs text-gray-500">
          <div>
            Showing {safeData.length} {measureLabel}
            {viewType === 'custom' && ` with ${safeColumns.length} selected columns`}
            {measure === 'Players' && (
              <span className="ml-2 text-blue-600">• Click player names to view career stats</span>
            )}
          </div>
          <div className="flex items-center space-x-4">
            {viewType === 'advanced' && (
              <div className="flex items-center space-x-1">
                <div className="w-3 h-3 bg-yellow-100 border border-yellow-300 rounded"></div>
                <span>Limited advanced data</span>
              </div>
            )}
            <div>
              Sort: {safeSortConfig.column || 'Default'} {safeSortConfig.direction === 'asc' ? '↑' : '↓'}
            </div>
          </div>
        </div>
      </div>

      {/* Career Modal */}
      <PlayerCareerModal
        isOpen={careerModal.isOpen}
        onClose={closeCareerModal}
        playerId={careerModal.playerId}
        playerName={careerModal.playerName}
      />
    </>
  );
};

export default DataTable;