/**
 * Dashboard Page - Main dashboard selection and management
 */
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Star,
  Clock,
  BarChart3,
  Folder,
  LogOut,
  ChevronRight,
  AlertCircle,
  Trash2,
  Edit2,
  Eye,
  Sparkles,
  Activity,
  FileText,
  ArrowUpRight,
  LayoutGrid
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';

const REPORT_TYPE_BADGES = {
  player_comparison: {
    label: 'Comparison',
    className: 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
  },
  team_comparison: {
    label: 'Team Matchup',
    className: 'bg-purple-50 text-purple-700 border border-purple-200/70'
  },
  player_spotlight: {
    label: 'Spotlight',
    className: 'bg-amber-50 text-amber-700 border border-amber-200/70'
  }
};

const getReportBadge = (report) => {
  if (report?.reportType && REPORT_TYPE_BADGES[report.reportType]) {
    return REPORT_TYPE_BADGES[report.reportType];
  }
  if (report?.measure === 'Teams') {
    return {
      label: 'Teams',
      className: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
    };
  }
  return {
    label: report?.measure || 'Players',
    className: 'bg-blue-50 text-blue-700 border border-blue-200/70'
  };
};

const formatRelativeTime = (dateValue) => {
  if (!dateValue) return 'No activity yet';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return 'No activity yet';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const DashboardPage = () => {
  const navigate = useNavigate();
  const { user, logout, authService } = useAuth();

  const [dashboards, setDashboards] = useState([]);
  const [recentReports, setRecentReports] = useState([]);
  const [apiHealthy, setApiHealthy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateDashboard, setShowCreateDashboard] = useState(false);
  const [editingDashboard, setEditingDashboard] = useState(null);
  const [newDashboardName, setNewDashboardName] = useState('');
  const [newDashboardDescription, setNewDashboardDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    loadDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError('');

      const [dashboardsResponse, recentReportsResponse, healthResponse] = await Promise.all([
        authService.apiRequest('/dashboards'),
        authService.apiRequest('/saved-reports/recent?limit=10'),
        apiService.healthCheck().catch(() => null)
      ]);

      if (dashboardsResponse.success) {
        setDashboards(dashboardsResponse.dashboards);
      }

      if (recentReportsResponse.success) {
        setRecentReports(recentReportsResponse.recentReports);
      }

      setApiHealthy(healthResponse?.status === 'healthy');
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setError('Failed to load dashboard data: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDashboard = async () => {
    if (!newDashboardName.trim()) return;

    try {
      setIsCreating(true);
      const response = await authService.apiRequest('/dashboards', {
        method: 'POST',
        body: JSON.stringify({
          name: newDashboardName.trim(),
          description: newDashboardDescription.trim() || null
        })
      });

      if (response.success) {
        const newDashboard = {
          ...response.dashboard,
          stats: {
            reportCount: 0,
            favoriteCount: 0,
            lastActivity: null
          }
        };

        setDashboards([...dashboards, newDashboard]);
        setNewDashboardName('');
        setNewDashboardDescription('');
        setShowCreateDashboard(false);
      }
    } catch (err) {
      console.error('Failed to create dashboard:', err);
      setError('Failed to create dashboard: ' + err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleEditDashboard = async (dashboardId, updates) => {
    try {
      setIsCreating(true);
      const response = await authService.apiRequest(`/dashboards/${dashboardId}`, {
        method: 'PUT',
        body: JSON.stringify(updates)
      });

      if (response.success) {
        setDashboards(dashboards.map(d =>
          d.id === dashboardId ? {
            ...d,
            ...response.dashboard,
            stats: d.stats || { reportCount: 0, favoriteCount: 0, lastActivity: null }
          } : d
        ));
        setEditingDashboard(null);
        setNewDashboardName('');
        setNewDashboardDescription('');
      }
    } catch (err) {
      console.error('Failed to update dashboard:', err);
      setError('Failed to update dashboard: ' + err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteDashboard = async (dashboardId) => {
    if (!window.confirm('Are you sure you want to delete this dashboard? All saved reports will be lost.')) {
      return;
    }

    try {
      const response = await authService.apiRequest(`/dashboards/${dashboardId}`, {
        method: 'DELETE'
      });

      if (response.success) {
        setDashboards(dashboards.filter(d => d.id !== dashboardId));
        setRecentReports(prev => prev.filter(r => r.dashboardId !== dashboardId));
      }
    } catch (err) {
      console.error('Failed to delete dashboard:', err);
      setError('Failed to delete dashboard: ' + err.message);
    }
  };

  const handleEnterDashboard = (dashboard) => {
    if (!dashboard) return;
    navigate(`/dashboard/${dashboard.id}`, {
      state: { dashboardName: dashboard.name }
    });
  };

  const handleOpenRecentReport = (report) => {
    if (!report?.dashboardId) return;
    navigate(`/dashboard/${report.dashboardId}`, {
      state: {
        dashboardName: report.dashboardName,
        autoExpandReportId: report.id
      }
    });
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const defaultDashboard = useMemo(() => {
    return dashboards.find(d => d.isDefault) || dashboards[0] || null;
  }, [dashboards]);

  const kpiStats = useMemo(() => {
    const totalReports = dashboards.reduce((sum, d) => sum + (d.stats?.reportCount || 0), 0);
    const totalFavorites = dashboards.reduce((sum, d) => sum + (d.stats?.favoriteCount || 0), 0);

    const promptReportsCount = recentReports.filter(
      r => r.reportType && r.reportType !== 'report_query'
    ).length;
    const builderReportsCount = recentReports.filter(
      r => !r.reportType || r.reportType === 'report_query'
    ).length;

    const mostViewedReport = recentReports.reduce((top, report) => {
      if (!top) return report;
      return (report.viewCount || 0) > (top.viewCount || 0) ? report : top;
    }, null);

    return {
      totalReports,
      totalFavorites,
      promptReportsCount,
      builderReportsCount,
      mostViewedReport: mostViewedReport && (mostViewedReport.viewCount || 0) > 0 ? mostViewedReport : null
    };
  }, [dashboards, recentReports]);

  const handleCloseModal = () => {
    setShowCreateDashboard(false);
    setEditingDashboard(null);
    setNewDashboardName('');
    setNewDashboardDescription('');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
          <p className="text-sm text-gray-600">Loading your dashboards...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-left">
      {/* Top Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center shadow-sm">
                <BarChart3 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-gray-900 leading-tight">NBA Analytics</h1>
                <p className="text-xs text-gray-500">
                  Welcome back, {user?.firstName || user?.username}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowCreateDashboard(true)}
                className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>New Dashboard</span>
              </button>
              <button
                onClick={handleLogout}
                className="inline-flex items-center space-x-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {error && (
          <div className="mb-5 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            <div className="flex items-center">
              <AlertCircle className="w-4 h-4 text-red-500 mr-2 flex-shrink-0" />
              <p className="text-sm text-red-700">{error}</p>
              <button
                onClick={() => setError('')}
                className="ml-auto text-red-400 hover:text-red-600 text-lg leading-none"
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {/* Compact 4-Card KPI Strip */}
        <section aria-label="Workspace overview" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {/* 1. Dashboards */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Dashboards
              </span>
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <LayoutGrid className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold text-gray-900">{dashboards.length}</div>
              <p className="text-xs text-gray-500 mt-0.5 truncate">
                {defaultDashboard ? `Default: ${defaultDashboard.name}` : 'Create your first workspace'}
              </p>
            </div>
          </div>

          {/* 2. Saved Reports */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Saved Reports
              </span>
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold text-gray-900">{kpiStats.totalReports}</div>
              <p className="text-xs text-gray-500 mt-0.5 truncate">
                {kpiStats.promptReportsCount > 0
                  ? `${kpiStats.builderReportsCount} custom · ${kpiStats.promptReportsCount} prompt`
                  : `${kpiStats.totalFavorites} ${kpiStats.totalFavorites === 1 ? 'favorite' : 'favorites'} saved`}
              </p>
            </div>
          </div>

          {/* 3. Most Viewed / Favorites */}
          <div
            onClick={kpiStats.mostViewedReport ? () => handleOpenRecentReport(kpiStats.mostViewedReport) : undefined}
            className={`bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between ${
              kpiStats.mostViewedReport
                ? 'cursor-pointer hover:border-amber-300 hover:shadow transition-all group'
                : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-gray-500">
                {kpiStats.mostViewedReport ? 'Most Viewed' : 'Favorites'}
              </span>
              <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Star className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              {kpiStats.mostViewedReport ? (
                <>
                  <div
                    className="text-base font-bold text-gray-900 truncate group-hover:text-blue-600 transition-colors"
                    title={kpiStats.mostViewedReport.name}
                  >
                    {kpiStats.mostViewedReport.name}
                  </div>
                  <p className="text-xs text-gray-500 mt-1 flex items-center space-x-2">
                    <span className="inline-flex items-center">
                      <Eye className="w-3 h-3 mr-1 text-gray-400" />
                      {kpiStats.mostViewedReport.viewCount}{' '}
                      {kpiStats.mostViewedReport.viewCount === 1 ? 'view' : 'views'}
                    </span>
                    <span>·</span>
                    <span>
                      {kpiStats.totalFavorites} {kpiStats.totalFavorites === 1 ? 'favorite' : 'favorites'}
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold text-gray-900">{kpiStats.totalFavorites}</div>
                  <p className="text-xs text-gray-500 mt-0.5">Star reports to pin them</p>
                </>
              )}
            </div>
          </div>

          {/* 4. 2026-27 Season Status & Prompt Engine Quick Link */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 min-w-0">
                <span className="text-xs font-medium uppercase tracking-wider text-gray-500 whitespace-nowrap">
                  2026–27 Season
                </span>
                <span className="inline-flex items-center space-x-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 rounded-full flex-shrink-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      apiHealthy === false ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span>{apiHealthy === false ? 'Connecting' : 'Live'}</span>
                </span>
              </div>
              <button
                onClick={() =>
                  defaultDashboard
                    ? handleEnterDashboard(defaultDashboard)
                    : setShowCreateDashboard(true)
                }
                className="inline-flex items-center space-x-1 px-2 py-1 rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-medium flex-shrink-0 transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>Open</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
            <div className="mt-2">
              <div className="text-sm font-semibold text-gray-900 flex items-center space-x-1.5">
                <Activity className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <span>Prompt Engine</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">Ask or build reports</p>
            </div>
          </div>
        </section>

        {/* Main 2-Column Content Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Your Dashboards */}
          <section className="lg:col-span-7 bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <Folder className="w-5 h-5 text-blue-600" />
                <h2 className="text-base font-semibold text-gray-900">Your Dashboards</h2>
                <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                  {dashboards.length}
                </span>
              </div>
            </div>

            <div className="p-5">
              {dashboards.length === 0 ? (
                <div className="text-center py-10">
                  <Folder className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                  <h3 className="text-base font-medium text-gray-900 mb-1">No Dashboards Yet</h3>
                  <p className="text-sm text-gray-500 mb-4">
                    Create your first dashboard to organize your NBA reports and comparisons.
                  </p>
                  <button
                    onClick={() => setShowCreateDashboard(true)}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Dashboard</span>
                  </button>
                </div>
              ) : (
                <div className={`grid gap-4 ${dashboards.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                  {dashboards.map((dashboard) => (
                    <div
                      key={dashboard.id}
                      onClick={() => handleEnterDashboard(dashboard)}
                      className="group relative flex flex-col justify-between p-4 border border-gray-200 rounded-xl hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-sm cursor-pointer transition-all"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center space-x-2">
                              <h3 className="text-base font-semibold text-gray-900 truncate group-hover:text-blue-700 transition-colors">
                                {dashboard.name}
                              </h3>
                              {dashboard.isDefault && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-100 text-blue-700 flex-shrink-0">
                                  <Star className="w-3 h-3 mr-0.5 fill-current" />
                                  Default
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center space-x-1 flex-shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingDashboard(dashboard);
                                setNewDashboardName(dashboard.name);
                                setNewDashboardDescription(dashboard.description || '');
                              }}
                              className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md hover:bg-blue-100/70 transition-colors"
                              title="Edit dashboard"
                              aria-label={`Edit ${dashboard.name}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {dashboards.length > 1 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteDashboard(dashboard.id);
                                }}
                                className="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-red-100/70 transition-colors"
                                title="Delete dashboard"
                                aria-label={`Delete ${dashboard.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-sm text-gray-600 mt-1.5 line-clamp-2 min-h-[2.5rem]">
                          {dashboard.description || 'Custom NBA analytics workspace'}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                        <div className="flex items-center space-x-3">
                          <span className="font-medium text-gray-700">
                            {dashboard.stats?.reportCount || 0}{' '}
                            {(dashboard.stats?.reportCount || 0) === 1 ? 'report' : 'reports'}
                          </span>
                          {(dashboard.stats?.favoriteCount || 0) > 0 && (
                            <span className="inline-flex items-center text-amber-600">
                              <Star className="w-3 h-3 mr-0.5 fill-current" />
                              {dashboard.stats.favoriteCount}
                            </span>
                          )}
                          <span>
                            {dashboard.stats?.lastActivity
                              ? formatRelativeTime(dashboard.stats.lastActivity)
                              : formatRelativeTime(dashboard.updatedAt || dashboard.createdAt)}
                          </span>
                        </div>
                        <span className="inline-flex items-center font-medium text-blue-600 group-hover:translate-x-0.5 transition-transform">
                          Open
                          <ChevronRight className="w-4 h-4 ml-0.5" />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Right: Clickable Recent Reports */}
          <section className="lg:col-span-5 bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <Clock className="w-5 h-5 text-indigo-600" />
                <h2 className="text-base font-semibold text-gray-900">Recent Reports</h2>
              </div>
              {recentReports.length > 0 && (
                <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                  {recentReports.length}
                </span>
              )}
            </div>

            <div className="p-3">
              {recentReports.length === 0 ? (
                <div className="text-center py-10 px-4">
                  <Clock className="w-8 h-8 text-gray-300 mx-auto mb-2.5" />
                  <p className="text-sm font-medium text-gray-700">No recent reports yet</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Open a dashboard and view or save a report to see it here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {recentReports.map((report) => {
                    const badge = getReportBadge(report);
                    return (
                      <button
                        key={report.id}
                        type="button"
                        onClick={() => handleOpenRecentReport(report)}
                        className="w-full text-left px-3 py-3 rounded-lg hover:bg-blue-50/60 transition-colors group flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center space-x-1.5">
                            <h3 className="text-sm font-semibold text-gray-900 truncate group-hover:text-blue-700 transition-colors">
                              {report.name}
                            </h3>
                            {report.isFavorite && (
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-current flex-shrink-0" />
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-xs text-gray-500 truncate max-w-[140px]">
                              {report.dashboardName}
                            </span>
                            <span className="text-gray-300">·</span>
                            <span className="inline-flex items-center text-xs text-gray-500">
                              <Eye className="w-3 h-3 mr-1 text-gray-400" />
                              {report.viewCount || 0}
                            </span>
                            <span className="text-gray-300">·</span>
                            <span className="text-xs text-gray-400">
                              {formatRelativeTime(report.lastViewedAt || report.createdAt)}
                            </span>
                          </div>
                        </div>

                        <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Create/Edit Dashboard Modal */}
        {(showCreateDashboard || editingDashboard) && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {editingDashboard ? 'Edit Dashboard' : 'Create New Dashboard'}
              </h3>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newDashboardName.trim() || isCreating) return;
                  if (editingDashboard) {
                    handleEditDashboard(editingDashboard.id, {
                      name: newDashboardName.trim(),
                      description: newDashboardDescription.trim() || null
                    });
                  } else {
                    handleCreateDashboard();
                  }
                }}
              >
                <div className="space-y-4">
                  <div>
                    <label htmlFor="dashboardName" className="block text-sm font-medium text-gray-700 mb-1.5">
                      Dashboard Name
                    </label>
                    <input
                      id="dashboardName"
                      type="text"
                      value={newDashboardName}
                      onChange={(e) => setNewDashboardName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      placeholder="e.g., Playoff Matchups"
                      maxLength={255}
                      autoFocus
                    />
                  </div>

                  <div>
                    <label htmlFor="dashboardDescription" className="block text-sm font-medium text-gray-700 mb-1.5">
                      Description (optional)
                    </label>
                    <textarea
                      id="dashboardDescription"
                      value={newDashboardDescription}
                      onChange={(e) => setNewDashboardDescription(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                      placeholder="What reports will live in this dashboard?"
                      rows={3}
                    />
                  </div>
                </div>

                <div className="flex space-x-3 mt-6">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                    disabled={isCreating}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newDashboardName.trim() || isCreating}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {isCreating ? (
                      <div className="flex items-center justify-center">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        {editingDashboard ? 'Updating...' : 'Creating...'}
                      </div>
                    ) : (
                      editingDashboard ? 'Update Dashboard' : 'Create Dashboard'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default DashboardPage;
