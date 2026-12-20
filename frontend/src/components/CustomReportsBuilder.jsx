import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Zap, ArrowLeft, FolderOpen, ChevronRight, Minimize2, X, RefreshCw, Edit3, Trash2, Plus, LayoutGrid } from 'lucide-react';
import { apiService } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { detectViewType, shouldAutoSwitchView } from './utils/viewDetection';
import { formatUnifiedResults, sortData, filterDataByView } from './utils/dataFormatting';
import ConnectionStatus from './components/ConnectionStatus';
import ErrorDisplay from './components/ErrorDisplay';
import MeasureSection from './components/MeasureSection';
import FilterSection from './components/FilterSection';
import GenerateReportButton from './components/GenerateReportButton';
import RequirementsWarning from './components/RequirementsWarning';
import ReportResults from './components/ReportResults';
import OrganizerSection from './components/OrganizerSection';
import SavedReportCard from './components/SavedReportCard';
import PromptEngineBar from './prompt/PromptEngineBar';
import PromptResultView from './prompt/PromptResultView';

const EXPANDED_PROMPT_BADGES = {
  player_comparison: { label: 'Comparison', className: 'bg-indigo-50 text-indigo-700' },
  team_comparison: { label: 'Team Matchup', className: 'bg-purple-50 text-purple-700' },
  player_spotlight: { label: 'Spotlight', className: 'bg-amber-50 text-amber-700' }
};

const CustomReportsBuilder = () => {
  const { dashboardId } = useParams(); // Get dashboard ID from URL if present
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authService } = useAuth();

  // Get dashboard info from navigation state
  const dashboardName = location.state?.dashboardName;
  const autoExpandReportId = location.state?.autoExpandReportId;
  const isInDashboard = !!(dashboardId && user);

  // Consolidated report state - NOW INCLUDES ORGANIZER
  const [reportState, setReportState] = useState({
    measure: '',
    filters: [],
    organizer: { type: 'all_games' }, // Default organizer
    sortConfig: { column: null, direction: 'desc' },
    viewType: 'traditional',
    lastViewType: null
  });

  // Cached unified data and metadata
  const [dataCache, setDataCache] = useState({
    rawResults: [],
    formattedData: [],
    apiResponse: null,
    lastFetchConfig: null,
    isStale: false
  });

  // UI state
  const [uiState, setUiState] = useState({
    isLoading: false,
    connectionStatus: 'unknown',
    apiError: null,
    teams: [],
    isAutoSwitching: false
  });

  // Save functionality state
  const [saveState, setSaveState] = useState({
    showSaveModal: false,
    saveName: '',
    saveDescription: '',
    isSaving: false,
    savedReports: [],
    showDeleteModal: false,
    deletingReportId: null,
    deletingReportName: '',
    isDeleting: false
  });

  // Multiple expanded reports state + top-3 card preview cache
  const [expandedReports, setExpandedReports] = useState(new Map());
  const [reportPreviews, setReportPreviews] = useState(new Map());
  const [loadingReports, setLoadingReports] = useState(new Set());

  // Collapsible Report Builder (collapsed by default inside a dashboard with saved reports)
  const [showBuilder, setShowBuilder] = useState(!isInDashboard);
  const builderRef = useRef(null);
  const autoExpandedRef = useRef(null);

  // FLIP morph animation refs (tracks card/report DOM rects across expand & minimize)
  const reportElementRefs = useRef(new Map());
  const prevRectsRef = useRef(new Map());
  const morphingReportIdRef = useRef(null);

  const registerReportElement = useCallback((reportId, el) => {
    if (el) {
      reportElementRefs.current.set(reportId, el);
    } else {
      reportElementRefs.current.delete(reportId);
    }
  }, []);

  const snapshotReportRects = useCallback((morphingId = null) => {
    const rects = new Map();
    reportElementRefs.current.forEach((el, id) => {
      if (el && el.isConnected) {
        rects.set(id, el.getBoundingClientRect());
      }
    });
    prevRectsRef.current = rects;
    morphingReportIdRef.current = morphingId;
  }, []);

  useLayoutEffect(() => {
    const prevRects = prevRectsRef.current;
    if (!prevRects || prevRects.size === 0) return;

    const morphingId = morphingReportIdRef.current;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion) {
      reportElementRefs.current.forEach((el, id) => {
        const prev = prevRects.get(id);
        if (!prev || !el || !el.isConnected || typeof el.animate !== 'function') return;

        const next = el.getBoundingClientRect();
        if (next.width === 0 || next.height === 0) return;

        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        const sx = prev.width / next.width;
        const sy = prev.height / next.height;

        const isMorphing = id === morphingId || Math.abs(sx - 1) > 0.08 || Math.abs(sy - 1) > 0.08;

        if (isMorphing) {
          el.style.transformOrigin = 'top left';
          el.style.willChange = 'transform, opacity';
          const anim = el.animate(
            [
              {
                transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
                opacity: 0.85,
                boxShadow: '0 10px 25px -5px rgba(37, 99, 235, 0.18)'
              },
              {
                transform: 'translate(0px, 0px) scale(1, 1)',
                opacity: 1,
                boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)'
              }
            ],
            {
              duration: 380,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
            }
          );
          anim.onfinish = () => {
            el.style.willChange = '';
            el.style.transformOrigin = '';
          };
        } else if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.style.willChange = 'transform';
          const anim = el.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)` },
              { transform: 'translate(0px, 0px)' }
            ],
            {
              duration: 320,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
            }
          );
          anim.onfinish = () => {
            el.style.willChange = '';
          };
        }
      });
    }

    prevRectsRef.current = new Map();
    morphingReportIdRef.current = null;
  }, [expandedReports]);

  // Edit functionality state
  const [editState, setEditState] = useState({
    editingReportId: null,
    isEditing: false,
    originalReportState: null
  });

  // Smart view detection with auto-switching
  const detectedViewType = useMemo(() => {
    return detectViewType(reportState.filters, dataCache.apiResponse);
  }, [reportState.filters, dataCache.apiResponse]);

  // Memoized sorted and filtered data
  const displayData = useMemo(() => {
    if (dataCache.formattedData.length === 0) return [];
    
    const viewFilteredData = filterDataByView(
      dataCache.formattedData, 
      reportState.viewType, 
      reportState.measure
    );
    
    return sortData(viewFilteredData, reportState.sortConfig);
  }, [dataCache.formattedData, reportState.viewType, reportState.measure, reportState.sortConfig]);

  const loadReportPreview = useCallback(async (reportId) => {
    setReportPreviews(prev => {
      const next = new Map(prev);
      const existing = next.get(reportId);
      next.set(reportId, { ...(existing || {}), loading: true });
      return next;
    });

    try {
      const response = await authService.apiRequest(`/saved-reports/${reportId}?preview=true`);
      if (response.success && response.report) {
        const rep = response.report;
        const reportType = rep.reportType || 'report_query';

        if (reportType !== 'report_query') {
          setReportPreviews(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              reportType,
              promptData: response.data || null,
              promptText: rep.promptText || null,
              promptConfig: rep.promptConfig || null,
              data: [],
              rawData: [],
              metadata: response.metadata,
              filters: rep.filters || [],
              sortConfig: rep.sortConfig,
              viewType: rep.viewType,
              organizer: rep.organizer || { type: 'all_games' },
              organizerDescription: response.data?.organizerDescription || rep.organizerDescription || 'All Games',
              lastLoaded: new Date().toISOString(),
              hasCache: !!response.data,
              loading: false,
              error: false
            });
            return next;
          });
        } else {
          const formattedData = response.data
            ? formatUnifiedResults(response.data, rep.viewType, response.metadata)
            : [];

          setReportPreviews(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              reportType: 'report_query',
              data: formattedData,
              rawData: response.data || [],
              metadata: response.metadata,
              filters: rep.filters || [],
              sortConfig: rep.sortConfig,
              viewType: rep.viewType,
              organizer: rep.organizer || { type: 'all_games' },
              organizerDescription: rep.organizerDescription || 'All Games',
              lastLoaded: new Date().toISOString(),
              hasCache: !!response.data,
              loading: false,
              error: false
            });
            return next;
          });
        }
      }
    } catch (error) {
      console.error(`Failed to load preview for report ${reportId}:`, error);
      setReportPreviews(prev => {
        const next = new Map(prev);
        next.set(reportId, { data: [], loading: false, error: true });
        return next;
      });
    }
  }, [authService]);

  const loadSavedReports = useCallback(async () => {
    if (!isInDashboard) return;

    try {
      const response = await authService.apiRequest(`/dashboards/${dashboardId}/reports`);
      if (response.success) {
        setSaveState(prev => ({ 
          ...prev, 
          savedReports: response.reports 
        }));
        if (response.reports.length === 0) {
          setShowBuilder(true);
        } else {
          // Preload top-3 summary previews for all saved report cards (skip auto-expand target to avoid double fetch)
          response.reports.forEach(report => {
            if (String(report.id) !== String(autoExpandReportId)) {
              loadReportPreview(report.id);
            }
          });
        }
      }
    } catch (error) {
      console.error('Failed to load saved reports:', error);
    }
  }, [isInDashboard, dashboardId, authService, loadReportPreview, autoExpandReportId]);

  // Check if current config needs new data fetch - NOW INCLUDES ORGANIZER
  const needsNewFetch = useMemo(() => {
    if (!dataCache.lastFetchConfig) return true;
    
    const { measure, filters, organizer } = reportState;
    const lastConfig = dataCache.lastFetchConfig;
    
    return (
      measure !== lastConfig.measure ||
      JSON.stringify(filters) !== JSON.stringify(lastConfig.filters) ||
      JSON.stringify(organizer) !== JSON.stringify(lastConfig.organizer) ||
      dataCache.isStale
    );
  }, [reportState, dataCache.lastFetchConfig, dataCache.isStale]);

  // Load saved reports if in dashboard context
  useEffect(() => {
    if (isInDashboard) {
      loadSavedReports();
    }
  }, [isInDashboard, loadSavedReports]);

  // Auto-switch view type when filters change
  useEffect(() => {
    if (reportState.filters.length > 0 && dataCache.apiResponse) {
      const shouldSwitch = shouldAutoSwitchView(
        reportState.lastViewType, 
        detectedViewType, 
        reportState.filters
      );
      
      // Only auto-switch if:
      // 1. We should switch according to the logic
      // 2. The current view is different from detected
      // 3. The user hasn't manually selected a view recently (check if lastViewType is null or matches current)
      const isManualSelection = reportState.lastViewType && reportState.lastViewType === reportState.viewType;
      
      if (shouldSwitch && reportState.viewType !== detectedViewType && !isManualSelection) {
        setUiState(prev => ({ ...prev, isAutoSwitching: true }));
        setReportState(prev => ({ 
          ...prev, 
          viewType: detectedViewType,
          lastViewType: detectedViewType // Mark this as an auto-switch
        }));
        
        setTimeout(() => {
          setUiState(prev => ({ ...prev, isAutoSwitching: false }));
        }, 2000);
      }
    }
  }, [reportState.filters, detectedViewType, dataCache.apiResponse]); // Removed reportState.lastViewType and reportState.viewType from dependencies

  // Initialize connection and teams
  useEffect(() => {
    testConnection();
    loadTeams();
  }, []);

  const testConnection = async () => {
    try {
      setUiState(prev => ({ ...prev, connectionStatus: 'testing' }));
      const result = await apiService.testConnection();
      
      if (result.status === 'connected') {
        setUiState(prev => ({ 
          ...prev, 
          connectionStatus: 'connected', 
          apiError: null 
        }));
      } else {
        setUiState(prev => ({ 
          ...prev, 
          connectionStatus: 'failed', 
          apiError: result.error 
        }));
      }
    } catch (error) {
      setUiState(prev => ({ 
        ...prev, 
        connectionStatus: 'failed', 
        apiError: error.message 
      }));
    }
  };

  const loadTeams = async () => {
    try {
      const response = await apiService.getTeams();
      if (response.success && response.teams) {
        setUiState(prev => ({ 
          ...prev, 
          teams: response.teams.map(team => team.team_code) 
        }));
      }
    } catch (error) {
      console.error('Failed to load teams:', error);
      setUiState(prev => ({ 
        ...prev, 
        teams: ['BOS', 'MIL', 'PHI', 'LAL', 'GSW', 'DAL', 'DEN', 'OKC'] 
      }));
    }
  };

  // UPDATED: Generate report now includes organizer (accepts optional overrideFilters for immediate auto-refresh)
  const generateReport = async (overrideFilters) => {
    const activeFilters = Array.isArray(overrideFilters) ? overrideFilters : reportState.filters;
    if (!reportState.measure || activeFilters.length === 0) return;

    setUiState(prev => ({ ...prev, isLoading: true, apiError: null }));

    try {
      console.log('Generating unified report...', { 
        measure: reportState.measure, 
        filters: activeFilters,
        organizer: reportState.organizer
      });

      const reportConfig = {
        measure: reportState.measure,
        filters: activeFilters.map(filter => ({
          type: filter.type,
          operator: filter.operator,
          value: filter.value,
          value2: filter.value2,
          values: filter.values
        })),
        organizer: reportState.organizer, // Include organizer
        sortConfig: reportState.sortConfig.column ? reportState.sortConfig : null,
        viewType: 'unified'
      };

      const response = await apiService.generateReport(reportConfig);
      
      if (response.success && response.results) {
        console.log(`Unified report generated: ${response.count} results with organizer: ${response.organizerDescription || 'All Games'}`);
        
        const formattedData = formatUnifiedResults(
          response.results, 
          reportState.viewType, 
          response
        );
        
        setDataCache({
          rawResults: response.results,
          formattedData,
          apiResponse: response,
          lastFetchConfig: {
            measure: reportState.measure,
            filters: activeFilters,
            organizer: reportState.organizer // Include organizer in cache config
          },
          isStale: false
        });

        if (!reportState.sortConfig.column) {
          const defaultSort = getSmartDefaultSort(reportState.measure, response);
          setReportState(prev => ({ ...prev, sortConfig: defaultSort }));
        }

        if (!reportState.lastViewType && response.queryMetadata?.recommendedViewType) {
          setReportState(prev => ({ 
            ...prev, 
            viewType: response.queryMetadata.recommendedViewType 
          }));
        }
      } else {
        throw new Error('Invalid response format');
      }
    } catch (error) {
      console.error('Report generation failed:', error);
      setUiState(prev => ({ ...prev, apiError: error.message }));
      setDataCache(prev => ({ ...prev, isStale: true }));
    } finally {
      setUiState(prev => ({ ...prev, isLoading: false }));
    }
  };

  // UPDATED: Save report now includes organizer
  const handleSaveReport = async () => {
    if (!isInDashboard || !saveState.saveName.trim()) return;

    setSaveState(prev => ({ ...prev, isSaving: true }));

    try {
      const reportData = {
        name: saveState.saveName.trim(),
        description: saveState.saveDescription.trim() || null,
        measure: reportState.measure,
        filters: reportState.filters,
        organizer: reportState.organizer, // Include organizer
        sortConfig: reportState.sortConfig,
        viewType: reportState.viewType
      };

      // Create new report
      const response = await authService.apiRequest(`/dashboards/${dashboardId}/reports`, {
        method: 'POST',
        body: JSON.stringify(reportData)
      });

      if (response.success) {
        const newReport = {
          id: response.report.id,
          name: response.report.name,
          description: response.report.description,
          measure: response.report.measure,
          viewType: response.report.viewType,
          organizerDescription: response.report.organizerDescription,
          isFavorite: false,
          viewCount: 0,
          createdAt: response.report.createdAt,
          hasCachedData: response.report.hasCachedData,
          // Add filters and organizer for edit functionality
          filters: reportState.filters,
          organizer: reportState.organizer,
          sortConfig: reportState.sortConfig
        };

        setSaveState(prev => ({ 
          ...prev, 
          savedReports: [newReport, ...prev.savedReports],
          showSaveModal: false,
          saveName: '',
          saveDescription: ''
        }));

        // Populate top-3 card preview immediately from current builder results
        setReportPreviews(prev => {
          const next = new Map(prev);
          next.set(newReport.id, {
            data: dataCache.formattedData,
            rawData: dataCache.rawResults,
            metadata: dataCache.apiResponse,
            filters: reportState.filters,
            sortConfig: reportState.sortConfig,
            viewType: reportState.viewType,
            organizer: reportState.organizer,
            organizerDescription: response.report.organizerDescription || 'All Games',
            lastLoaded: new Date().toISOString(),
            hasCache: true,
            loading: false,
            error: false
          });
          return next;
        });

        setShowBuilder(false);
        console.log('Report saved successfully:', response.report.name);
      }
    } catch (error) {
      console.error('Failed to save report:', error);
      setUiState(prev => ({ 
        ...prev, 
        apiError: 'Failed to save report: ' + error.message 
      }));
    } finally {
      setSaveState(prev => ({ ...prev, isSaving: false }));
    }
  };

  const handleSavePromptReport = async ({ name, description, result }) => {
    if (!isInDashboard || !result || !name?.trim()) return;

    const isReportQuery = result.type === 'report_query';
    const payload = isReportQuery
      ? {
          name: name.trim(),
          description: description?.trim() || null,
          reportType: 'report_query',
          promptText: result.prompt,
          measure: result.reportConfig.measure,
          filters: result.reportConfig.filters,
          organizer: result.reportConfig.organizer,
          sortConfig: result.reportConfig.sortConfig,
          viewType: result.reportConfig.viewType,
          cacheResults: true
        }
      : {
          name: name.trim(),
          description: description?.trim() || null,
          reportType: result.type,
          promptText: result.prompt,
          promptConfig: {
            type: result.type,
            title: result.title,
            scope: result.scope,
            organizer: result.organizer
          },
          measure: result.type === 'team_comparison' ? 'Teams' : 'Players',
          filters: [],
          organizer: result.organizer || { type: 'all_games' },
          viewType: 'custom',
          cachedPayload: result
        };

    const response = await authService.apiRequest(`/dashboards/${dashboardId}/reports`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    if (!response?.success || !response?.report) {
      throw new Error(response?.message || response?.error || 'Failed to save prompt report');
    }

    const rep = response.report;
    const reportType = rep.reportType || result.type || 'report_query';
    const now = new Date().toISOString();

    const newReport = {
      id: rep.id,
      name: rep.name,
      description: rep.description,
      reportType,
      promptText: rep.promptText || result.prompt || null,
      promptConfig: rep.promptConfig || payload.promptConfig || null,
      measure: rep.measure || payload.measure,
      viewType: rep.viewType || payload.viewType,
      organizer: rep.organizer || payload.organizer || { type: 'all_games' },
      organizerDescription:
        result.organizerDescription || rep.organizerDescription || 'All Games',
      filters: rep.filters || payload.filters || [],
      sortConfig: rep.sortConfig || payload.sortConfig || { column: null, direction: 'desc' },
      isFavorite: false,
      viewCount: 0,
      createdAt: rep.createdAt || now,
      hasCachedData: true
    };

    setSaveState(prev => ({
      ...prev,
      savedReports: [newReport, ...prev.savedReports]
    }));

    if (reportType !== 'report_query') {
      setReportPreviews(prev => {
        const next = new Map(prev);
        next.set(newReport.id, {
          reportType,
          promptData: result,
          promptText: newReport.promptText,
          promptConfig: newReport.promptConfig,
          data: [],
          rawData: [],
          metadata: null,
          filters: [],
          sortConfig: newReport.sortConfig,
          viewType: newReport.viewType,
          organizer: newReport.organizer,
          organizerDescription: newReport.organizerDescription,
          lastLoaded: now,
          hasCache: true,
          loading: false,
          error: false
        });
        return next;
      });
    } else {
      const rawResults = result.reportResponse?.results || [];
      const formattedData = rawResults.length > 0
        ? formatUnifiedResults(rawResults, newReport.viewType, result.reportResponse)
        : [];

      setReportPreviews(prev => {
        const next = new Map(prev);
        next.set(newReport.id, {
          reportType: 'report_query',
          data: formattedData,
          rawData: rawResults,
          metadata: result.reportResponse || null,
          filters: newReport.filters,
          sortConfig: newReport.sortConfig,
          viewType: newReport.viewType,
          organizer: newReport.organizer,
          organizerDescription: newReport.organizerDescription,
          lastLoaded: now,
          hasCache: rawResults.length > 0,
          loading: false,
          error: false
        });
        return next;
      });
    }
  };

  const handleLoadSavedReport = async (reportId, reportName) => {
    // Toggle expansion: clicking an expanded card minimizes it back into the summary card grid
    if (expandedReports.has(reportId)) {
      snapshotReportRects(reportId);
      const newExpandedReports = new Map(expandedReports);
      newExpandedReports.delete(reportId);
      setExpandedReports(newExpandedReports);
      return;
    }

    // If preview data is already loaded, expand immediately with FLIP morph animation
    const cachedPreview = reportPreviews.get(reportId);
    const savedMeta = saveState.savedReports.find(r => r.id === reportId);
    if (cachedPreview && !cachedPreview.loading && !cachedPreview.error && savedMeta) {
      const reportType = savedMeta.reportType || cachedPreview.reportType || 'report_query';
      snapshotReportRects(reportId);
      const newExpandedReports = new Map(expandedReports);
      newExpandedReports.set(reportId, {
        id: reportId,
        name: savedMeta.name,
        description: savedMeta.description,
        reportType,
        promptText: savedMeta.promptText || cachedPreview.promptText || null,
        promptConfig: savedMeta.promptConfig || cachedPreview.promptConfig || null,
        promptData: reportType !== 'report_query' ? (cachedPreview.promptData || null) : null,
        measure: savedMeta.measure,
        filters: cachedPreview.filters || savedMeta.filters || [],
        organizer: cachedPreview.organizer || savedMeta.organizer || { type: 'all_games' },
        organizerDescription: cachedPreview.organizerDescription || savedMeta.organizerDescription || 'All Games',
        sortConfig: cachedPreview.sortConfig || savedMeta.sortConfig || { column: null, direction: 'desc' },
        viewType: cachedPreview.viewType || savedMeta.viewType || 'traditional',
        data: reportType !== 'report_query' ? [] : (cachedPreview.data || []),
        rawData: reportType !== 'report_query' ? [] : (cachedPreview.rawData || []),
        metadata: cachedPreview.metadata,
        lastLoaded: cachedPreview.lastLoaded || new Date().toISOString(),
        hasCache: cachedPreview.hasCache
      });
      setExpandedReports(newExpandedReports);
      // Record view count & last_viewed_at in background without blocking expand animation
      authService.apiRequest(`/saved-reports/${reportId}`).catch(() => {});
      return;
    }

    // Otherwise fetch full saved report data and populate both preview & expanded state
    setLoadingReports(prev => {
      const next = new Set(prev);
      next.add(reportId);
      return next;
    });

    try {
      const response = await authService.apiRequest(`/saved-reports/${reportId}`);

      if (response.success) {
        const report = response.report;
        const reportType = report?.reportType || 'report_query';
        const now = new Date().toISOString();

        if (reportType !== 'report_query') {
          setReportPreviews(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              reportType,
              promptData: response.data || null,
              promptText: report.promptText || null,
              promptConfig: report.promptConfig || null,
              data: [],
              rawData: [],
              metadata: response.metadata,
              filters: report.filters || [],
              sortConfig: report.sortConfig,
              viewType: report.viewType,
              organizer: report.organizer || { type: 'all_games' },
              organizerDescription: response.data?.organizerDescription || report.organizerDescription || 'All Games',
              lastLoaded: now,
              hasCache: !!response.data,
              loading: false,
              error: false
            });
            return next;
          });

          snapshotReportRects(reportId);
          setExpandedReports(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              id: reportId,
              name: report.name,
              description: report.description,
              reportType,
              promptText: report.promptText || null,
              promptConfig: report.promptConfig || null,
              promptData: response.data || null,
              measure: report.measure,
              filters: report.filters || [],
              organizer: report.organizer || { type: 'all_games' },
              organizerDescription: response.data?.organizerDescription || report.organizerDescription || 'All Games',
              sortConfig: report.sortConfig,
              viewType: report.viewType,
              data: [],
              rawData: [],
              metadata: response.metadata,
              lastLoaded: now,
              hasCache: !!response.data
            });
            return next;
          });
        } else {
          const formattedData = response.data
            ? formatUnifiedResults(response.data, report.viewType, response.metadata)
            : [];

          setReportPreviews(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              reportType: 'report_query',
              data: formattedData,
              rawData: response.data || [],
              metadata: response.metadata,
              filters: report.filters || [],
              sortConfig: report.sortConfig,
              viewType: report.viewType,
              organizer: report.organizer || { type: 'all_games' },
              organizerDescription: report.organizerDescription || 'All Games',
              lastLoaded: now,
              hasCache: !!response.data,
              loading: false,
              error: false
            });
            return next;
          });

          snapshotReportRects(reportId);
          setExpandedReports(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              id: reportId,
              name: report.name,
              description: report.description,
              reportType: 'report_query',
              measure: report.measure,
              filters: report.filters,
              organizer: report.organizer || { type: 'all_games' },
              organizerDescription: report.organizerDescription || 'All Games',
              sortConfig: report.sortConfig,
              viewType: report.viewType,
              data: formattedData,
              rawData: response.data,
              metadata: response.metadata,
              lastLoaded: now,
              hasCache: !!response.data
            });
            return next;
          });
        }
        console.log('Loaded and expanded report:', report.name);
      }
    } catch (error) {
      console.error('Failed to load saved report:', error);
      setUiState(prev => ({ 
        ...prev, 
        apiError: 'Failed to load report: ' + error.message 
      }));
    } finally {
      setLoadingReports(prev => {
        const next = new Set(prev);
        next.delete(reportId);
        return next;
      });
    }
  };

  // Auto-expand a specific report when navigated from /dashboard Recent Reports
  useEffect(() => {
    if (!isInDashboard || !autoExpandReportId || saveState.savedReports.length === 0) return;
    if (String(autoExpandedRef.current) === String(autoExpandReportId)) return;

    const targetReport = saveState.savedReports.find(
      r => String(r.id) === String(autoExpandReportId)
    );
    if (targetReport) {
      autoExpandedRef.current = autoExpandReportId;
      handleLoadSavedReport(targetReport.id, targetReport.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInDashboard, autoExpandReportId, saveState.savedReports]);

  const handleCloseExpandedReport = (reportId) => {
    snapshotReportRects(reportId);
    const newExpandedReports = new Map(expandedReports);
    newExpandedReports.delete(reportId);
    setExpandedReports(newExpandedReports);
  };

  const handleMinimizeAllReports = () => {
    snapshotReportRects(null);
    setExpandedReports(new Map());
  };

  // UPDATED: Edit saved report now includes organizer and opens the collapsible builder
  const handleEditSavedReport = async (report) => {
    try {
      setShowBuilder(true);
      setTimeout(() => {
        builderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);

      // Store original state so we can restore if user cancels
      setEditState({
        editingReportId: report.id,
        isEditing: true,
        originalReportState: { ...reportState }
      });

      // Load the report configuration into the main builder
      setReportState({
        measure: report.measure,
        filters: report.filters,
        organizer: report.organizer || { type: 'all_games' }, // Include organizer with fallback
        sortConfig: report.sortConfig,
        viewType: report.viewType,
        lastViewType: report.viewType
      });

      // Try to load cached data if available
      const response = await authService.apiRequest(`/saved-reports/${report.id}`);
      if (response.success && response.data) {
        const formattedData = formatUnifiedResults(
          response.data,
          report.viewType,
          response.metadata
        );

        setDataCache({
          rawResults: response.data,
          formattedData,
          apiResponse: response.metadata,
          lastFetchConfig: {
            measure: report.measure,
            filters: report.filters,
            organizer: report.organizer || { type: 'all_games' } // Include organizer with fallback
          },
          isStale: false
        });
      } else {
        // Mark data as stale so user knows to regenerate
        setDataCache(prev => ({ ...prev, isStale: true }));
      }

      console.log('Editing report:', report.name);
    } catch (error) {
      console.error('Failed to load report for editing:', error);
      setUiState(prev => ({ 
        ...prev, 
        apiError: 'Failed to load report for editing: ' + error.message 
      }));
    }
  };

  // UPDATED: Save edited report now includes organizer
  const handleSaveEditedReport = async () => {
    if (!editState.editingReportId) return;

    setSaveState(prev => ({ ...prev, isSaving: true }));

    try {
      const reportData = {
        name: saveState.saveName.trim(),
        description: saveState.saveDescription.trim() || null,
        measure: reportState.measure,
        filters: reportState.filters,
        organizer: reportState.organizer, // Include organizer
        sortConfig: reportState.sortConfig,
        viewType: reportState.viewType
      };

      const response = await authService.apiRequest(`/saved-reports/${editState.editingReportId}`, {
        method: 'PUT',
        body: JSON.stringify(reportData)
      });

      if (response.success) {
        // Update the saved reports list
        setSaveState(prev => ({
          ...prev,
          savedReports: prev.savedReports.map(r => 
            r.id === editState.editingReportId 
              ? {
                  ...r, 
                  name: response.report.name,
                  description: response.report.description,
                  measure: response.report.measure,
                  viewType: response.report.viewType,
                  organizerDescription: response.report.organizerDescription
                }
              : r
          ),
          showSaveModal: false,
          saveName: '',
          saveDescription: ''
        }));

        // Update expanded reports if this report is currently expanded
        if (expandedReports.has(editState.editingReportId)) {
          const newExpandedReports = new Map(expandedReports);
          const expandedReport = newExpandedReports.get(editState.editingReportId);
          newExpandedReports.set(editState.editingReportId, {
            ...expandedReport,
            name: response.report.name,
            description: response.report.description,
            measure: response.report.measure,
            filters: reportState.filters,
            organizer: reportState.organizer,
            organizerDescription: response.report.organizerDescription || expandedReport.organizerDescription,
            sortConfig: reportState.sortConfig,
            viewType: reportState.viewType,
            data: dataCache.formattedData.length > 0 ? dataCache.formattedData : expandedReport.data,
            rawData: dataCache.rawResults.length > 0 ? dataCache.rawResults : expandedReport.rawData,
            metadata: dataCache.apiResponse || expandedReport.metadata,
            lastLoaded: new Date().toISOString()
          });
          setExpandedReports(newExpandedReports);
        }

        // Keep top-3 summary card preview in sync
        setReportPreviews(prev => {
          const next = new Map(prev);
          const existing = next.get(editState.editingReportId) || {};
          next.set(editState.editingReportId, {
            ...existing,
            filters: reportState.filters,
            organizer: reportState.organizer,
            organizerDescription: response.report.organizerDescription || existing.organizerDescription,
            sortConfig: reportState.sortConfig,
            viewType: reportState.viewType,
            data: dataCache.formattedData.length > 0 ? dataCache.formattedData : existing.data || [],
            rawData: dataCache.rawResults.length > 0 ? dataCache.rawResults : existing.rawData || [],
            metadata: dataCache.apiResponse || existing.metadata,
            lastLoaded: new Date().toISOString(),
            loading: false,
            error: false
          });
          return next;
        });

        // Clear edit state and collapse builder back to dashboard view
        setEditState({
          editingReportId: null,
          isEditing: false,
          originalReportState: null
        });
        setShowBuilder(false);

        console.log('Report updated successfully:', response.report.name);
      }
    } catch (error) {
      console.error('Failed to update report:', error);
      setUiState(prev => ({ 
        ...prev, 
        apiError: 'Failed to update report: ' + error.message 
      }));
    } finally {
      setSaveState(prev => ({ ...prev, isSaving: false }));
    }
  };

  const handleCancelEdit = () => {
    if (editState.originalReportState) {
      // Restore original state
      setReportState(editState.originalReportState);
      setDataCache(prev => ({ ...prev, isStale: true }));
    }

    // Clear edit state
    setEditState({
      editingReportId: null,
      isEditing: false,
      originalReportState: null
    });

    console.log('Edit cancelled, restored original state');
  };

  // UPDATED: Refresh expanded report now supports all 4 report types
  const handleRefreshExpandedReport = async (reportId) => {
    setLoadingReports(prev => {
      const next = new Set(prev);
      next.add(reportId);
      return next;
    });

    try {
      const expandedReport = expandedReports.get(reportId);
      if (!expandedReport) return;

      if (expandedReport.reportType && expandedReport.reportType !== 'report_query') {
        const response = await authService.apiRequest(`/saved-reports/${reportId}?regenerate=true`);
        if (response.success) {
          const now = new Date().toISOString();
          snapshotReportRects(reportId);
          setExpandedReports(prev => {
            const next = new Map(prev);
            next.set(reportId, {
              ...expandedReport,
              promptData: response.data || null,
              organizerDescription:
                response.data?.organizerDescription || expandedReport.organizerDescription,
              metadata: response.metadata,
              lastLoaded: now,
              hasCache: !!response.data
            });
            return next;
          });

          setReportPreviews(prev => {
            const next = new Map(prev);
            const existing = next.get(reportId) || {};
            next.set(reportId, {
              ...existing,
              reportType: expandedReport.reportType,
              promptData: response.data || null,
              organizerDescription:
                response.data?.organizerDescription || existing.organizerDescription,
              metadata: response.metadata,
              lastLoaded: now,
              hasCache: !!response.data,
              loading: false,
              error: false
            });
            return next;
          });

          console.log('Refreshed prompt report data:', expandedReport.name);
        }
        return;
      }

      // Generate fresh data using the report's configuration
      const reportConfig = {
        measure: expandedReport.measure,
        filters: expandedReport.filters.map(filter => ({
          type: filter.type,
          operator: filter.operator,
          value: filter.value,
          value2: filter.value2,
          values: filter.values
        })),
        organizer: expandedReport.organizer || { type: 'all_games' }, // Include organizer
        sortConfig: expandedReport.sortConfig,
        viewType: 'unified'
      };

      const response = await apiService.generateReport(reportConfig);
      
      if (response.success && response.results) {
        const formattedData = formatUnifiedResults(
          response.results,
          expandedReport.viewType,
          response
        );

        // Update both expanded report and top-3 summary card preview with fresh data
        const now = new Date().toISOString();
        snapshotReportRects(reportId);
        setExpandedReports(prev => {
          const next = new Map(prev);
          next.set(reportId, {
            ...expandedReport,
            data: formattedData,
            rawData: response.results,
            metadata: response,
            lastLoaded: now,
            hasCache: true
          });
          return next;
        });

        setReportPreviews(prev => {
          const next = new Map(prev);
          const existing = next.get(reportId) || {};
          next.set(reportId, {
            ...existing,
            data: formattedData,
            rawData: response.results,
            metadata: response,
            lastLoaded: now,
            hasCache: true,
            loading: false,
            error: false
          });
          return next;
        });

        console.log('Refreshed report data:', expandedReport.name);
      }
    } catch (error) {
      console.error('Failed to refresh report:', error);
      setUiState(prev => ({ 
        ...prev, 
        apiError: 'Failed to refresh report: ' + error.message 
      }));
    } finally {
      setLoadingReports(prev => {
        const next = new Set(prev);
        next.delete(reportId);
        return next;
      });
    }
  };

  const handleDeleteSavedReport = (report) => {
    setSaveState(prev => ({
      ...prev,
      showDeleteModal: true,
      deletingReportId: report.id,
      deletingReportName: report.name
    }));
  };

  const confirmDeleteReport = async () => {
    if (!saveState.deletingReportId) return;

    setSaveState(prev => ({ ...prev, isDeleting: true }));

    try {
      const response = await authService.apiRequest(`/saved-reports/${saveState.deletingReportId}`, {
        method: 'DELETE'
      });

      if (response.success) {
        // Remove from saved reports list
        setSaveState(prev => ({
          ...prev,
          savedReports: prev.savedReports.filter(r => r.id !== prev.deletingReportId),
          showDeleteModal: false,
          deletingReportId: null,
          deletingReportName: ''
        }));

        // Remove from expanded reports and preview cache
        if (expandedReports.has(saveState.deletingReportId)) {
          const newExpandedReports = new Map(expandedReports);
          newExpandedReports.delete(saveState.deletingReportId);
          setExpandedReports(newExpandedReports);
        }

        setReportPreviews(prev => {
          const next = new Map(prev);
          next.delete(saveState.deletingReportId);
          return next;
        });

        // Clear editing state if this report was being edited
        if (editState.editingReportId === saveState.deletingReportId) {
          if (editState.originalReportState) {
            setReportState(editState.originalReportState);
            setDataCache(prev => ({ ...prev, isStale: true }));
          }
          setEditState({
            editingReportId: null,
            isEditing: false,
            originalReportState: null
          });
        }

        console.log('Report deleted successfully:', saveState.deletingReportName);
      }
    } catch (error) {
      console.error('Failed to delete report:', error);
      setUiState(prev => ({
        ...prev,
        apiError: 'Failed to delete report: ' + error.message
      }));
    } finally {
      setSaveState(prev => ({ ...prev, isDeleting: false }));
    }
  };

  const cancelDeleteReport = () => {
    setSaveState(prev => ({
      ...prev,
      showDeleteModal: false,
      deletingReportId: null,
      deletingReportName: ''
    }));
  };

  const getSmartDefaultSort = (measure, apiResponse) => {
    if (apiResponse?.queryMetadata?.activeColumns?.length > 0) {
      const activeColumns = apiResponse.queryMetadata.activeColumns;
      const numericColumn = activeColumns.find(col => 
        !['Name', 'Team', 'TEAM', 'AGE'].includes(col)
      );
      if (numericColumn) {
        return { column: numericColumn, direction: 'desc' };
      }
    }

    if (measure === 'Players') {
      return { column: 'PTS', direction: 'desc' };
    } else {
      return { column: 'Wins', direction: 'desc' };
    }
  };

  const handleViewChange = (newViewType) => {
    setReportState(prev => ({ 
      ...prev, 
      viewType: newViewType,
      lastViewType: newViewType // This marks it as a manual selection
    }));
  };

  const handleSortChange = (sortConfig) => {
    setReportState(prev => ({ ...prev, sortConfig }));
  };

  // UPDATED: Handle organizer change
  const handleOrganizerChange = (organizer) => {
    setReportState(prev => ({ 
      ...prev, 
      organizer,
      lastViewType: null
    }));
    
    setDataCache(prev => ({ ...prev, isStale: true }));
  };

  const handleFiltersChange = (filters, options = {}) => {
    setReportState(prev => ({ 
      ...prev, 
      filters,
      lastViewType: null
    }));
    
    setDataCache(prev => ({ ...prev, isStale: true }));

    if (
      options.autoGenerate &&
      reportState.measure &&
      filters.length > 0 &&
      uiState.connectionStatus === 'connected'
    ) {
      generateReport(filters);
    }
  };

  const handleLoadFromPrompt = (reportConfig, reportResponse) => {
    if (!reportConfig) return;
    const measure = reportConfig.measure || 'Players';
    const filtersWithIds = (reportConfig.filters || []).map((f, idx) => ({
      ...f,
      id: f.id || `prompt-${Date.now()}-${idx}`
    }));
    const organizer = reportConfig.organizer || { type: 'all_games' };
    const viewType = reportConfig.viewType || 'custom';

    // Reset any in-progress saved report edit so a prompt report never overwrites it
    setEditState({
      editingReportId: null,
      isEditing: false,
      originalReportState: null
    });

    setShowBuilder(true);
    setReportState({
      measure,
      filters: filtersWithIds,
      organizer,
      sortConfig: reportConfig.sortConfig || { column: null, direction: 'desc' },
      viewType,
      lastViewType: viewType
    });

    if (reportResponse && Array.isArray(reportResponse.results)) {
      const formattedData = formatUnifiedResults(
        reportResponse.results,
        viewType,
        reportResponse
      );
      setDataCache({
        rawResults: reportResponse.results,
        formattedData,
        apiResponse: reportResponse,
        lastFetchConfig: {
          measure,
          filters: filtersWithIds,
          organizer
        },
        isStale: false
      });
    } else {
      setDataCache({
        rawResults: [],
        formattedData: [],
        apiResponse: null,
        lastFetchConfig: null,
        isStale: true
      });
    }

    setSaveState((prev) => ({
      ...prev,
      saveName: reportConfig.name || '',
      saveDescription: ''
    }));

    setTimeout(() => {
      builderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const canGenerateReport = reportState.measure && 
    reportState.filters.length > 0 && 
    uiState.connectionStatus === 'connected';

  const canSaveReport = isInDashboard && canGenerateReport && displayData.length > 0;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Enhanced Header with Dashboard Context */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-white" />
              </div>
              
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-bold text-gray-800">NBA Custom Reports</h1>
                
                {/* Dashboard breadcrumb */}
                {isInDashboard && (
                  <>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                    <div className="flex items-center space-x-2">
                      <FolderOpen className="w-4 h-4 text-blue-600" />
                      <span className="text-blue-600 font-medium">{dashboardName || 'Dashboard'}</span>
                    </div>
                  </>
                )}
              </div>
              
              {uiState.isAutoSwitching && (
                <div className="flex items-center space-x-2 text-sm text-blue-600">
                  <Zap className="w-4 h-4" />
                  <span>Auto-switching view...</span>
                </div>
              )}
            </div>
            
            <div className="flex items-center space-x-4">
              {/* Back to Dashboard button */}
              {isInDashboard && (
                <button
                  onClick={() => navigate('/dashboard')}
                  className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Dashboards</span>
                </button>
              )}
              
              <ConnectionStatus 
                status={uiState.connectionStatus}
                onRetry={testConnection}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          
          <ErrorDisplay 
            error={uiState.apiError}
            connectionStatus={uiState.connectionStatus}
            onRetry={testConnection}
          />

          {/* 0. Natural-Language NBA Prompt Engine */}
          <PromptEngineBar
            onLoadReportConfig={handleLoadFromPrompt}
            canSave={isInDashboard}
            onSavePromptReport={handleSavePromptReport}
          />

          {/* 1. Saved Reports Top-3 Summary Cards (only shows collapsed reports — expanded cards move below) */}
          {isInDashboard && saveState.savedReports.length > 0 && (() => {
            const collapsedReports = saveState.savedReports.filter(
              (report) => !expandedReports.has(report.id)
            );
            if (collapsedReports.length === 0) return null;

            return (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-gray-500" />
                    <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
                      Saved Reports
                    </h2>
                    <span className="text-xs text-gray-400">
                      {collapsedReports.length}
                      {expandedReports.size > 0 ? ` · ${expandedReports.size} expanded below` : ''}
                    </span>
                  </div>
                  {expandedReports.size > 1 && (
                    <button
                      type="button"
                      onClick={handleMinimizeAllReports}
                      className="text-xs font-medium text-gray-500 hover:text-gray-800 transition-colors"
                    >
                      Minimize all
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {collapsedReports.map((report) => (
                    <div
                      key={report.id}
                      ref={(el) => registerReportElement(report.id, el)}
                    >
                      <SavedReportCard
                        report={report}
                        preview={reportPreviews.get(report.id)}
                        isExpanded={false}
                        isLoading={loadingReports.has(report.id)}
                        isEditing={editState.editingReportId === report.id}
                        onToggleExpand={() => handleLoadSavedReport(report.id, report.name)}
                        onEdit={() => {
                          handleEditSavedReport(report);
                          setSaveState(prev => ({
                            ...prev,
                            saveName: report.name,
                            saveDescription: report.description || ''
                          }));
                        }}
                        onDelete={() => handleDeleteSavedReport(report)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* 2. Expanded Full Reports (supports multiple expanded reports at once) */}
          {isInDashboard && expandedReports.size > 0 && (
            <section className="space-y-4">
              {expandedReports.size > 1 && saveState.savedReports.every(r => expandedReports.has(r.id)) && (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleMinimizeAllReports}
                    className="text-xs font-medium text-gray-500 hover:text-gray-800 transition-colors"
                  >
                    Minimize all
                  </button>
                </div>
              )}
              {Array.from(expandedReports.values()).map((report) => {
                const isPromptReport = report.reportType && report.reportType !== 'report_query';
                const promptBadge = isPromptReport ? EXPANDED_PROMPT_BADGES[report.reportType] : null;
                const sortedData = !isPromptReport && report.data.length > 0
                  ? sortData(report.data, report.sortConfig)
                  : [];
                const savedMeta = saveState.savedReports.find(r => r.id === report.id) || report;

                return (
                  <div
                    key={report.id}
                    ref={(el) => registerReportElement(report.id, el)}
                    className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
                  >
                    {/* Compact Single-Row Report Header */}
                    <div className="px-4 py-3 border-b border-gray-200 bg-gray-50/70 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h3 className="text-base font-semibold text-gray-900 truncate">
                          {report.name}
                        </h3>
                        {promptBadge && (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${promptBadge.className}`}>
                            {promptBadge.label}
                          </span>
                        )}
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium">
                          {report.measure}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-xs">
                          {report.organizerDescription || 'All Games'}
                        </span>
                        {!isPromptReport && Array.isArray(report.filters) && report.filters.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {report.filters.map((f, idx) => (
                              <span
                                key={f.id ?? idx}
                                className="inline-flex items-center px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 text-xs"
                              >
                                {f.type} {f.operator}{' '}
                                {f.values?.length > 0
                                  ? f.values.join(', ')
                                  : f.operator === 'between'
                                    ? `${f.value}-${f.value2}`
                                    : f.value}
                              </span>
                            ))}
                          </div>
                        )}
                        {!isPromptReport && (
                          <span className="text-xs text-gray-400">
                            {sortedData.length} {report.measure === 'Teams' ? 'teams' : 'players'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        {!isPromptReport && (
                          <button
                            type="button"
                            onClick={() => {
                              handleEditSavedReport(savedMeta);
                              setSaveState(prev => ({
                                ...prev,
                                saveName: savedMeta.name,
                                saveDescription: savedMeta.description || ''
                              }));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                            title="Edit report in builder"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRefreshExpandedReport(report.id)}
                          disabled={loadingReports.has(report.id)}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Refresh report data"
                        >
                          <RefreshCw className={`w-4 h-4 ${loadingReports.has(report.id) ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCloseExpandedReport(report.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                          title="Minimize back to summary card"
                        >
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>Minimize</span>
                        </button>
                      </div>
                    </div>

                    {/* Full Report Body */}
                    <div className="p-4">
                      {loadingReports.has(report.id) ? (
                        <div className="flex items-center justify-center py-8">
                          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-600 mr-3"></div>
                          <span className="text-sm text-gray-600">Refreshing report data...</span>
                        </div>
                      ) : isPromptReport ? (
                        report.promptData ? (
                          <PromptResultView result={report.promptData} embedded />
                        ) : (
                          <div className="text-center py-8 text-sm text-gray-500">
                            <p>No cached data available for this report. Click refresh to regenerate.</p>
                          </div>
                        )
                      ) : sortedData.length > 0 ? (
                        <ReportResults
                          results={sortedData}
                          rawApiResponse={report.metadata}
                          measure={report.measure}
                          viewType={report.viewType}
                          sortConfig={report.sortConfig}
                          isLoading={false}
                          filters={report.filters}
                          detectedViewType={report.viewType}
                          needsNewFetch={false}
                          organizer={report.organizer}
                          onViewTypeChange={(newViewType) => {
                            const newExpandedReports = new Map(expandedReports);
                            newExpandedReports.set(report.id, {
                              ...report,
                              viewType: newViewType
                            });
                            setExpandedReports(newExpandedReports);
                          }}
                          onSortChange={(newSortConfig) => {
                            const newExpandedReports = new Map(expandedReports);
                            newExpandedReports.set(report.id, {
                              ...report,
                              sortConfig: newSortConfig
                            });
                            setExpandedReports(newExpandedReports);
                          }}
                          onFiltersChange={() => {}}
                        />
                      ) : (
                        <div className="text-center py-8 text-sm text-gray-500">
                          <p>No results matched this report. Click refresh to check latest data.</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* 3. Report Builder Row (collapsible behind "+ New Report" when dashboard has saved reports) */}
          <section ref={builderRef}>
            {isInDashboard && saveState.savedReports.length > 0 && !showBuilder && !editState.isEditing ? (
              <div className="bg-white rounded-xl border border-dashed border-gray-300 px-5 py-3.5 flex items-center justify-between hover:border-blue-400 transition-colors">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowBuilder(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Report</span>
                  </button>
                  <span className="text-sm text-gray-500">
                    Build a custom report and save it to this dashboard
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="max-w-5xl space-y-3">
                  {isInDashboard && saveState.savedReports.length > 0 && (
                    <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                      <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
                        {editState.isEditing ? `Editing Report: ${saveState.saveName || 'Saved Report'}` : 'New Report Builder'}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          if (editState.isEditing) {
                            handleCancelEdit();
                          }
                          setShowBuilder(false);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800 px-2.5 py-1 rounded-md hover:bg-gray-100 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{editState.isEditing ? 'Cancel Edit' : 'Hide Builder'}</span>
                      </button>
                    </div>
                  )}

                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden text-left">
                    <div className="flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-gray-200 border-b border-gray-200">
                      <div className="p-4 md:w-60 flex-shrink-0">
                        <MeasureSection
                          measure={reportState.measure}
                          onMeasureChange={(measure) => {
                            setReportState(prev => ({ 
                              ...prev, 
                              measure,
                              organizer: { type: 'all_games' }
                            }));
                            setDataCache(prev => ({ ...prev, isStale: true }));
                          }}
                          disabled={uiState.connectionStatus === 'failed'}
                        />
                      </div>

                      <div className="p-4 flex-1 min-w-0">
                        <OrganizerSection
                          measure={reportState.measure}
                          organizer={reportState.organizer}
                          connectionStatus={uiState.connectionStatus}
                          onOrganizerChange={handleOrganizerChange}
                          disabled={uiState.connectionStatus === 'failed'}
                        />
                      </div>
                    </div>

                    <div className="p-4">
                      <FilterSection
                        measure={reportState.measure}
                        filters={reportState.filters}
                        teams={uiState.teams}
                        connectionStatus={uiState.connectionStatus}
                        onFiltersChange={handleFiltersChange}
                      />
                    </div>

                    <div className="px-4 py-3 bg-gray-50/70 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <RequirementsWarning
                          canGenerate={canGenerateReport}
                          isLoading={uiState.isLoading}
                          connectionStatus={uiState.connectionStatus}
                          measure={reportState.measure}
                          filtersCount={reportState.filters.length}
                          organizer={reportState.organizer}
                        />
                      </div>
                      <GenerateReportButton
                        canGenerate={canGenerateReport}
                        isLoading={uiState.isLoading}
                        onGenerate={generateReport}
                        needsNewFetch={needsNewFetch}
                      />
                    </div>
                  </div>
                </div>

                <ReportResults
                  results={displayData}
                  rawApiResponse={dataCache.apiResponse}
                  measure={reportState.measure}
                  viewType={reportState.viewType}
                  sortConfig={reportState.sortConfig}
                  isLoading={uiState.isLoading}
                  filters={reportState.filters}
                  detectedViewType={detectedViewType}
                  needsNewFetch={needsNewFetch}
                  organizer={reportState.organizer}
                  onViewTypeChange={handleViewChange}
                  onSortChange={handleSortChange}
                  onFiltersChange={handleFiltersChange}
                  canSave={canSaveReport}
                  onSaveReport={() => setSaveState(prev => ({ ...prev, showSaveModal: true }))}
                />
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Save Report Modal */}
      {saveState.showSaveModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                {editState.isEditing ? 'Edit Report' : 'Save Report'}
              </h3>
              {editState.isEditing && (
                <button
                  onClick={handleCancelEdit}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                  title="Cancel editing"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            
            <div className="space-y-4">
              <div>
                <label htmlFor="reportName" className="block text-sm font-medium text-gray-700 mb-2">
                  Report Name *
                </label>
                <input
                  id="reportName"
                  type="text"
                  value={saveState.saveName}
                  onChange={(e) => setSaveState(prev => ({ ...prev, saveName: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  placeholder="Enter report name"
                  maxLength={255}
                />
              </div>

              <div>
                <label htmlFor="reportDescription" className="block text-sm font-medium text-gray-700 mb-2">
                  Description (optional)
                </label>
                <textarea
                  id="reportDescription"
                  value={saveState.saveDescription}
                  onChange={(e) => setSaveState(prev => ({ ...prev, saveDescription: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  placeholder="Enter description"
                  rows={3}
                />
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <p className="text-sm text-gray-600 mb-2">
                  {editState.isEditing ? 'Updated Report Summary:' : 'Report Summary:'}
                </p>
                <ul className="text-xs text-gray-500 space-y-1">
                  <li>• Measure: {reportState.measure}</li>
                  <li>• Filters: {reportState.filters.length}</li>
                  <li>• Organizer: {reportState.organizer?.type === 'all_games' ? 'All Games' : 
                    reportState.organizer?.type === 'last_games' ? `Last ${reportState.organizer.value} Games` :
                    reportState.organizer?.type === 'game_range' ? `Games ${reportState.organizer.from}-${reportState.organizer.to}` :
                    reportState.organizer?.type === 'home_away' ? `${reportState.organizer.gameType === 'home' ? 'Home' : 'Away'} Games` :
                    reportState.organizer?.type === 'last_period' ? `Last ${reportState.organizer.value || 0} ${reportState.organizer.value === 1 ? reportState.organizer.period?.slice(0, -1) : reportState.organizer.period || 'period'}` :
                    reportState.organizer?.type === 'date_range' ? `${reportState.organizer.fromDate || 'start'} to ${reportState.organizer.toDate || 'end'}` : 'All Games'}</li>
                  <li>• View: {reportState.viewType}</li>
                  <li>• Results: {displayData.length} rows</li>
                </ul>
              </div>

              {editState.isEditing && (
                <div className="bg-orange-50 border border-orange-200 p-3 rounded-lg">
                  <p className="text-sm text-orange-800">
                    <strong>Note:</strong> Changes will update the saved report configuration. 
                    Data will be refreshed when the report is next viewed.
                  </p>
                </div>
              )}
            </div>

            <div className="flex space-x-3 mt-6">
              <button
                onClick={() => {
                  if (editState.isEditing) {
                    handleCancelEdit();
                  }
                  setSaveState(prev => ({ 
                    ...prev, 
                    showSaveModal: false, 
                    saveName: '', 
                    saveDescription: '' 
                  }));
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                disabled={saveState.isSaving}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (editState.isEditing) {
                    handleSaveEditedReport();
                  } else {
                    handleSaveReport();
                  }
                }}
                disabled={!saveState.saveName.trim() || saveState.isSaving}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saveState.isSaving ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    {editState.isEditing ? 'Updating...' : 'Saving...'}
                  </div>
                ) : (
                  editState.isEditing ? 'Update Report' : 'Save Report'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {saveState.showDeleteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center space-x-3 mb-4">
              <div className="flex-shrink-0">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-red-600" />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Delete Report</h3>
                <p className="text-sm text-gray-600 mt-1">This action cannot be undone.</p>
              </div>
            </div>
            
            <div className="mb-6">
              <p className="text-sm text-gray-700">
                Are you sure you want to delete "<span className="font-medium">{saveState.deletingReportName}</span>"?
              </p>
              <p className="text-sm text-gray-500 mt-2">
                All cached data and configurations for this report will be permanently removed.
              </p>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={cancelDeleteReport}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                disabled={saveState.isDeleting}
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteReport}
                disabled={saveState.isDeleting}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saveState.isDeleting ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Deleting...
                  </div>
                ) : (
                  'Delete Report'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomReportsBuilder;