// Modal for displaying a player's full career statistics, head-to-head comparison,
// era-adjusted dominance/rankings, 2026-27 game log, and contextual splits.
import React, { useState, useEffect, useCallback } from 'react';
import {
  X, User, Trophy, Award, List, Split, Search, Loader2, AlertCircle
} from 'lucide-react';
import { careerApiService } from '../services/careerApi';
import CareerOverviewTab from './career/CareerOverviewTab';
import CareerDominanceTab from './career/CareerDominanceTab';
import CareerGameLogTab from './career/CareerGameLogTab';
import CareerSplitsTab from './career/CareerSplitsTab';

const MODAL_TABS = [
  { id: 'overview', label: 'Overview & Compare', icon: Trophy },
  { id: 'dominance', label: 'Dominance & Ranks', icon: Award },
  { id: 'gamelog', label: '2026–27 Game Log', icon: List },
  { id: 'splits', label: 'Splits & Form', icon: Split }
];

const PlayerCareerModal = ({ isOpen, onClose, playerId, playerName }) => {
  const [activeTab, setActiveTab] = useState('overview');
  const [careerData, setCareerData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [headshotError, setHeadshotError] = useState(false);

  // Lazy-loaded 2026-27 Game Log & Splits
  const [gameLog, setGameLog] = useState(null);
  const [loadingGameLog, setLoadingGameLog] = useState(false);
  const [gameLogFilter, setGameLogFilter] = useState({ type: 'all' });

  const [splits, setSplits] = useState(null);
  const [loadingSplits, setLoadingSplits] = useState(false);

  // Head-to-Head Comparison state
  const [compareQuery, setCompareQuery] = useState('');
  const [compareResults, setCompareResults] = useState([]);
  const [compareSearching, setCompareSearching] = useState(false);
  const [compareData, setCompareData] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  const fetchCareerData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await careerApiService.getPlayerCareerData(playerId);
      setCareerData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [playerId]);

  const ensureGameLogLoaded = useCallback(async () => {
    if (!playerId || gameLog || loadingGameLog) return;
    setLoadingGameLog(true);
    try {
      const data = await careerApiService.getPlayerGameLog(playerId);
      setGameLog(data);
    } catch (err) {
      console.error('Failed to load game log:', err);
    } finally {
      setLoadingGameLog(false);
    }
  }, [playerId, gameLog, loadingGameLog]);

  const ensureSplitsLoaded = useCallback(async () => {
    if (!playerId || splits || loadingSplits) return;
    setLoadingSplits(true);
    try {
      const data = await careerApiService.getPlayerSplits(playerId);
      setSplits(data);
    } catch (err) {
      console.error('Failed to load splits:', err);
    } finally {
      setLoadingSplits(false);
    }
  }, [playerId, splits, loadingSplits]);

  // Reset state and load career data when modal opens for a player
  useEffect(() => {
    if (isOpen && playerId) {
      setHeadshotError(false);
      setActiveTab('overview');
      setGameLog(null);
      setSplits(null);
      setGameLogFilter({ type: 'all' });
      setCompareQuery('');
      setCompareResults([]);
      setCompareData(null);
      fetchCareerData();
    }
  }, [isOpen, playerId, fetchCareerData]);

  // Lazy-load tab-specific datasets when switching tabs
  useEffect(() => {
    if (!isOpen || !playerId) return;
    if (activeTab === 'gamelog' || activeTab === 'dominance') {
      ensureGameLogLoaded();
    }
    if (activeTab === 'splits') {
      ensureSplitsLoaded();
    }
  }, [isOpen, playerId, activeTab, ensureGameLogLoaded, ensureSplitsLoaded]);

  // Debounced player search for Head-to-Head comparison
  useEffect(() => {
    if (!compareQuery || compareQuery.trim().length < 2) {
      setCompareResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCompareSearching(true);
      try {
        const res = await careerApiService.searchPlayersByName(compareQuery.trim());
        if (!cancelled && res.success) {
          setCompareResults((res.players || []).filter((p) => String(p.id) !== String(playerId)));
        }
      } catch (err) {
        console.error('Compare search failed:', err);
      } finally {
        if (!cancelled) setCompareSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [compareQuery, playerId]);

  const handleSelectComparePlayer = async (targetPlayer) => {
    setCompareQuery('');
    setCompareResults([]);
    setLoadingCompare(true);
    try {
      const data = await careerApiService.getPlayerCareerData(targetPlayer.id);
      setCompareData(data);
      setActiveTab('overview');
    } catch (err) {
      console.error('Failed to load comparison player:', err);
    } finally {
      setLoadingCompare(false);
    }
  };

  const handleJumpToGameLog = (filter = { type: 'all' }) => {
    setGameLogFilter(filter);
    setActiveTab('gamelog');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-gray-50 rounded-xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-left">
        {/* Top Modal Header + Compare With Search */}
        <div className="bg-white px-5 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 truncate">
            {playerName ? `${playerName} — Career Analytics` : 'Player Career Analytics'}
          </h2>

          <div className="flex items-center gap-3">
            {/* Compare With Search Input */}
            <div className="relative w-56 sm:w-64">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={compareQuery}
                  onChange={(e) => setCompareQuery(e.target.value)}
                  placeholder={compareData ? `Comparing: ${compareData.player.name}` : 'Compare with player...'}
                  className="w-full pl-8 pr-7 py-1.5 text-xs border border-gray-300 rounded-lg bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {(compareSearching || loadingCompare) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500 absolute right-2.5" />
                )}
              </div>

              {compareResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-30 max-h-56 overflow-y-auto">
                  {compareResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectComparePlayer(p)}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center justify-between border-b border-gray-50 last:border-b-0"
                    >
                      <span className="font-medium text-gray-900">{p.name}</span>
                      <span className="text-gray-400 font-mono">{p.team_code}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Player Bio Strip + 4-Tab Bar */}
        {careerData && !isLoading && !error && (
          <div className="bg-white border-b border-gray-200 px-5 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
              <div className="flex items-center gap-4">
                {!headshotError ? (
                  <img
                    src={`https://cdn.nba.com/headshots/nba/latest/260x190/${careerData.player.id}.png`}
                    alt={careerData.player.name}
                    onError={() => setHeadshotError(true)}
                    className="w-16 h-16 rounded-full object-cover object-top bg-gray-100 border border-gray-200 flex-shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
                    <User className="w-8 h-8 text-white" />
                  </div>
                )}

                <div>
                  <h3 className="text-lg font-bold text-gray-900">{careerData.player.name}</h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 mt-0.5">
                    <span className="font-semibold text-gray-800">{careerData.player.current_team?.code || 'FA'}</span>
                    <span>·</span>
                    <span>Pos: <strong className="text-gray-700">{careerData.player.position}</strong></span>
                    <span>·</span>
                    <span>Age: <strong className="text-gray-700">{careerData.player.age}</strong></span>
                    <span>·</span>
                    <span>Exp: <strong className="text-gray-700">{careerData.player.experience} yrs</strong></span>
                  </div>
                </div>
              </div>

              {/* Active Comparison Player Chip */}
              {compareData && (
                <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-full pl-3 pr-2 py-1 text-xs">
                  <span className="text-orange-700 font-medium">
                    vs. <strong>{compareData.player.name}</strong> ({compareData.player.current_team?.code})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCompareData(null)}
                    className="p-0.5 rounded-full text-orange-600 hover:bg-orange-100"
                    title="Clear comparison"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* 4-Tab Navigation */}
            <div className="flex items-center gap-1 overflow-x-auto -mb-px">
              {MODAL_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      isActive
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading && (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600 mr-3" />
              <span className="text-sm text-gray-600">Loading career analytics...</span>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-red-800">Failed to load career data</h3>
                <p className="text-xs text-red-700 mt-1">{error}</p>
                <button
                  type="button"
                  onClick={fetchCareerData}
                  className="mt-2.5 px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {careerData && !isLoading && !error && (
            <>
              {activeTab === 'overview' && (
                <CareerOverviewTab
                  careerData={careerData}
                  compareData={compareData}
                  onJumpToGameLog={() => handleJumpToGameLog({ type: 'all' })}
                />
              )}

              {activeTab === 'dominance' && (
                <CareerDominanceTab
                  careerData={careerData}
                  gameLog={gameLog}
                />
              )}

              {activeTab === 'gamelog' && (
                <CareerGameLogTab
                  gameLog={gameLog}
                  isLoading={loadingGameLog}
                  careerData={careerData}
                  activeFilter={gameLogFilter}
                  onFilterChange={setGameLogFilter}
                />
              )}

              {activeTab === 'splits' && (
                <CareerSplitsTab
                  splits={splits}
                  isLoading={loadingSplits}
                  careerData={careerData}
                  onSelectSplitForGameLog={handleJumpToGameLog}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlayerCareerModal;
