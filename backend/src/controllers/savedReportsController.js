/**
 * Saved Reports controller for managing user's saved NBA reports - updated with organizer support
 */
const { query } = require('../config/database');
const { getOrganizerDescription } = require('../utils/organizerBuilder');
const { resolveEntities } = require('../utils/promptEngine/entityResolver');
const { parsePrompt } = require('../utils/promptEngine/promptParser');
const { executePromptPlan } = require('../utils/promptEngine/promptExecutor');

const VALID_REPORT_TYPES = [
  'report_query',
  'player_comparison',
  'team_comparison',
  'player_spotlight'
];

/**
 * Execute a prompt-based report using promptText (via resolveEntities + parsePrompt + executePromptPlan)
 * with fallback to promptConfig if promptConfig is a full executable plan.
 */
const executePromptReport = async (promptText, promptConfig) => {
  if (promptText && typeof promptText === 'string' && promptText.trim().length > 0) {
    const cleanedPrompt = promptText.trim();
    const resolved = await resolveEntities(cleanedPrompt);
    const plan = parsePrompt(cleanedPrompt, resolved);

    if (plan.intent === 'unrecognized') {
      if (promptConfig && typeof promptConfig === 'object' && promptConfig.intent) {
        return executePromptPlan(promptConfig);
      }
      throw new Error(plan.error || 'Could not understand saved prompt');
    }

    return executePromptPlan(plan);
  }

  if (promptConfig && typeof promptConfig === 'object' && promptConfig.intent) {
    return executePromptPlan(promptConfig);
  }

  throw new Error('Either promptText or a valid promptConfig plan is required to execute this report');
};

/**
 * Get saved reports for a dashboard
 */
const getReportsForDashboard = async (req, res) => {
  try {
    const { dashboardId } = req.params;
    const userId = req.user.id;

    // Verify dashboard ownership
    const dashboardCheck = await query(
      'SELECT id, name FROM dashboards WHERE id = $1 AND user_id = $2',
      [dashboardId, userId]
    );

    if (dashboardCheck.rows.length === 0) {
      return res.status(404).json({
        error: 'Dashboard not found',
        message: 'Dashboard not found or you do not have access'
      });
    }

    // Get reports (updated to include organizer and unified prompt report fields)
    const reports = await query(`
      SELECT 
        id, name, description, measure, filters, organizer, sort_config, view_type,
        report_type, prompt_text, prompt_config,
        is_favorite, view_count, last_viewed_at, created_at, updated_at,
        (cache_expires_at IS NOT NULL AND cache_expires_at > NOW()) as has_cached_data,
        (cached_results IS NOT NULL) as has_results_cached
      FROM saved_reports
      WHERE dashboard_id = $1
      ORDER BY is_favorite DESC, last_viewed_at DESC NULLS LAST, created_at DESC
    `, [dashboardId]);

    res.json({
      success: true,
      dashboardId,
      dashboardName: dashboardCheck.rows[0].name,
      reports: reports.rows.map(report => ({
        id: report.id,
        name: report.name,
        description: report.description,
        measure: report.measure,
        filters: report.filters,
        organizer: report.organizer || { type: 'all_games' }, // Default for legacy reports
        organizerDescription: getOrganizerDescription(report.organizer || { type: 'all_games' }),
        sortConfig: report.sort_config,
        viewType: report.view_type,
        reportType: report.report_type || 'report_query',
        promptText: report.prompt_text,
        promptConfig: report.prompt_config,
        isFavorite: report.is_favorite,
        viewCount: report.view_count,
        lastViewedAt: report.last_viewed_at,
        createdAt: report.created_at,
        updatedAt: report.updated_at,
        hasCachedData: report.has_cached_data,
        hasResultsCached: report.has_results_cached
      }))
    });

  } catch (error) {
    console.error('Get reports for dashboard error:', error);
    res.status(500).json({
      error: 'Failed to get reports',
      message: 'Internal server error while fetching reports'
    });
  }
};

/**
 * Save a new report to dashboard
 */
const saveReport = async (req, res) => {
  try {
    const { dashboardId } = req.params;
    const userId = req.user.id;
    const { 
      name, 
      description, 
      measure, 
      filters, 
      organizer, // New field
      sortConfig, 
      viewType = 'traditional',
      cacheResults = true,
      reportType = 'report_query',
      promptText = null,
      promptConfig = null,
      cachedPayload = null
    } = req.body;

    // Validation
    if (!name || name.trim().length === 0) {
      return res.status(400).json({
        error: 'Report name required',
        message: 'Report name cannot be empty'
      });
    }

    if (!VALID_REPORT_TYPES.includes(reportType)) {
      return res.status(400).json({
        error: 'Invalid report type',
        message: `Report type must be one of: ${VALID_REPORT_TYPES.join(', ')}`
      });
    }

    let resolvedMeasure = measure;
    let resolvedFilters = filters;
    const normalizedPromptText = typeof promptText === 'string' && promptText.trim().length > 0
      ? promptText.trim()
      : null;

    if (reportType === 'report_query') {
      if (!measure || !['Players', 'Teams'].includes(measure)) {
        return res.status(400).json({
          error: 'Invalid measure',
          message: 'Measure must be either "Players" or "Teams"'
        });
      }

      if (!filters || !Array.isArray(filters) || filters.length === 0) {
        return res.status(400).json({
          error: 'Filters required',
          message: 'At least one filter is required'
        });
      }
    } else {
      resolvedMeasure = ['Players', 'Teams'].includes(measure)
        ? measure
        : (reportType === 'team_comparison' ? 'Teams' : 'Players');
      resolvedFilters = Array.isArray(filters) ? filters : [];

      const hasPromptConfig = promptConfig !== null && promptConfig !== undefined && typeof promptConfig === 'object';
      if (!normalizedPromptText && !hasPromptConfig) {
        return res.status(400).json({
          error: 'Prompt required',
          message: 'Either promptText or promptConfig is required for prompt-based reports'
        });
      }
    }

    // Default organizer if not provided
    const normalizedOrganizer = organizer || { type: 'all_games' };

    // Verify dashboard ownership
    const dashboardCheck = await query(
      'SELECT id, name FROM dashboards WHERE id = $1 AND user_id = $2',
      [dashboardId, userId]
    );

    if (dashboardCheck.rows.length === 0) {
      return res.status(404).json({
        error: 'Dashboard not found',
        message: 'Dashboard not found or you do not have access'
      });
    }

    // Check for duplicate report name in dashboard
    const existingReport = await query(
      'SELECT id FROM saved_reports WHERE dashboard_id = $1 AND name = $2',
      [dashboardId, name.trim()]
    );

    if (existingReport.rows.length > 0) {
      return res.status(409).json({
        error: 'Report name exists',
        message: 'A report with this name already exists in this dashboard'
      });
    }

    let cachedResults = null;
    let cachedMetadata = null;
    let cacheExpiresAt = null;

    // Generate and cache results if requested
    if (cacheResults) {
      try {
        if (reportType === 'report_query') {
          console.log(`Generating report data for caching: ${name}`);
          
          // Use the existing report generation logic
          const reportConfig = {
            measure: resolvedMeasure,
            filters: resolvedFilters.map(filter => ({
              type: filter.type,
              operator: filter.operator,
              value: filter.value,
              value2: filter.value2,
              values: filter.values
            })),
            organizer: normalizedOrganizer, // Include organizer
            sortConfig: sortConfig || { column: null, direction: 'desc' },
            viewType: 'unified' // Always use unified for caching
          };

          // Import the report generation logic
          const reportController = require('./reportController');
          
          // Create a mock request/response for internal use
          const mockReq = { body: reportConfig };
          const mockRes = {
            json: (data) => data,
            status: (code) => ({ json: (data) => ({ ...data, statusCode: code }) })
          };

          // Generate the report data
          const reportResult = await new Promise((resolve, reject) => {
            mockRes.json = (data) => resolve(data);
            
            reportController.generateReport(mockReq, mockRes).catch(reject);
          });

          if (reportResult.success && reportResult.results) {
            cachedResults = reportResult.results;
            cachedMetadata = {
              count: reportResult.count,
              queryMetadata: reportResult.queryMetadata,
              organizerDescription: reportResult.organizerDescription,
              generatedAt: new Date().toISOString()
            };
            
            // Cache expires in 1 hour
            cacheExpiresAt = new Date();
            cacheExpiresAt.setHours(cacheExpiresAt.getHours() + 1);
            
            console.log(`Report data cached: ${reportResult.count} results with organizer: ${reportResult.organizerDescription}`);
          }
        } else {
          console.log(`Caching prompt report (${reportType}): ${name}`);
          const payload = cachedPayload !== null && cachedPayload !== undefined
            ? cachedPayload
            : await executePromptReport(normalizedPromptText, promptConfig);

          if (payload) {
            cachedResults = payload;
            cachedMetadata = {
              reportType,
              promptText: normalizedPromptText,
              generatedAt: new Date().toISOString()
            };
            cacheExpiresAt = new Date();
            cacheExpiresAt.setHours(cacheExpiresAt.getHours() + 1);
            console.log(`Prompt report data cached for: ${name} (${reportType})`);
          }
        }
      } catch (cacheError) {
        console.warn('Failed to cache report results:', cacheError.message);
        // Continue without caching - it's not critical
      }
    }

    // Save the report (updated to include organizer and unified prompt report fields)
    const savedReport = await query(`
      INSERT INTO saved_reports (
        dashboard_id, user_id, name, description, measure, filters, organizer,
        sort_config, view_type, report_type, prompt_text, prompt_config,
        cached_results, cached_metadata, cache_expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING id, name, description, measure, view_type, report_type, prompt_text, prompt_config, created_at
    `, [
      dashboardId,
      userId,
      name.trim(),
      description?.trim(),
      resolvedMeasure,
      JSON.stringify(resolvedFilters),
      JSON.stringify(normalizedOrganizer), // Store organizer as JSON
      JSON.stringify(sortConfig || { column: null, direction: 'desc' }),
      viewType,
      reportType,
      normalizedPromptText,
      promptConfig ? JSON.stringify(promptConfig) : null,
      cachedResults ? JSON.stringify(cachedResults) : null,
      cachedMetadata ? JSON.stringify(cachedMetadata) : null,
      cacheExpiresAt
    ]);

    const report = savedReport.rows[0];

    console.log(`Report saved: ${report.name} (${report.report_type}) with organizer ${getOrganizerDescription(normalizedOrganizer)} to dashboard ${dashboardCheck.rows[0].name} by user ${req.user.username}`);

    res.status(201).json({
      success: true,
      message: 'Report saved successfully',
      report: {
        id: report.id,
        name: report.name,
        description: report.description,
        measure: report.measure,
        viewType: report.view_type,
        reportType: report.report_type || 'report_query',
        promptText: report.prompt_text,
        promptConfig: report.prompt_config,
        organizer: normalizedOrganizer,
        organizerDescription: getOrganizerDescription(normalizedOrganizer),
        createdAt: report.created_at,
        hasCachedData: cachedResults !== null
      }
    });

  } catch (error) {
    console.error('Save report error:', error);
    res.status(500).json({
      error: 'Failed to save report',
      message: 'Internal server error while saving report'
    });
  }
};

/**
 * Get specific saved report with data
 */
const getSavedReport = async (req, res) => {
  try {
    const { reportId } = req.params;
    const userId = req.user.id;
    const shouldRegenerate = req.query.regenerate === true || req.query.regenerate === 'true' || req.query.regenerate === '1';
    const isPreview = req.query.preview === true || req.query.preview === 'true' || req.query.preview === '1';

    // Get report details (updated to include organizer and unified prompt report fields)
    const reportResult = await query(`
      SELECT 
        sr.id, sr.name, sr.description, sr.measure, sr.filters, sr.organizer, sr.sort_config, 
        sr.view_type, sr.report_type, sr.prompt_text, sr.prompt_config,
        sr.is_favorite, sr.view_count, sr.cached_results, 
        sr.cached_metadata, sr.cache_expires_at, sr.created_at, sr.updated_at,
        d.name as dashboard_name, d.id as dashboard_id
      FROM saved_reports sr
      JOIN dashboards d ON sr.dashboard_id = d.id
      WHERE sr.id = $1 AND sr.user_id = $2
    `, [reportId, userId]);

    if (reportResult.rows.length === 0) {
      return res.status(404).json({
        error: 'Report not found',
        message: 'Report not found or you do not have access'
      });
    }

    const report = reportResult.rows[0];
    const reportType = report.report_type || 'report_query';
    const hasValidCache = report.cached_results && 
                          report.cache_expires_at && 
                          new Date(report.cache_expires_at) > new Date();

    // Default organizer for legacy reports
    const reportOrganizer = report.organizer || { type: 'all_games' };

    let reportData = null;
    let metadata = null;
    let effectiveCacheExpiresAt = hasValidCache ? report.cache_expires_at : null;

    // Use cached data if available and valid, unless regeneration is requested
    if (!shouldRegenerate && hasValidCache) {
      console.log(`Using cached data for report: ${report.name} (${reportType}) with organizer: ${getOrganizerDescription(reportOrganizer)}`);
      reportData = report.cached_results;
      metadata = report.cached_metadata;
    } else {
      // Generate fresh data
      console.log(`Generating fresh data for report: ${report.name} (${reportType}) with organizer: ${getOrganizerDescription(reportOrganizer)}`);
      
      try {
        if (reportType !== 'report_query') {
          const payload = await executePromptReport(report.prompt_text, report.prompt_config);
          reportData = payload;
          metadata = {
            reportType,
            promptText: report.prompt_text,
            generatedAt: new Date().toISOString()
          };

          const newCacheExpiresAt = new Date();
          newCacheExpiresAt.setHours(newCacheExpiresAt.getHours() + 1);
          effectiveCacheExpiresAt = newCacheExpiresAt;

          await query(`
            UPDATE saved_reports 
            SET 
              cached_results = $1, 
              cached_metadata = $2, 
              cache_expires_at = $3
            WHERE id = $4
          `, [
            JSON.stringify(reportData),
            JSON.stringify(metadata),
            newCacheExpiresAt,
            reportId
          ]);
        } else {
          const reportConfig = {
            measure: report.measure,
            filters: report.filters,
            organizer: reportOrganizer, // Include organizer in regeneration
            sortConfig: report.sort_config,
            viewType: 'unified' // Use unified to get comprehensive data
          };

          // Generate report using existing logic
          const reportController = require('./reportController');
          
          const mockReq = { body: reportConfig };
          const mockRes = {
            json: (data) => data,
            status: (code) => ({ json: (data) => ({ ...data, statusCode: code }) })
          };

          const generatedResult = await new Promise((resolve, reject) => {
            mockRes.json = (data) => resolve(data);
            
            reportController.generateReport(mockReq, mockRes).catch(reject);
          });

          if (generatedResult.success && generatedResult.results) {
            reportData = generatedResult.results;
            metadata = {
              count: generatedResult.count,
              queryMetadata: generatedResult.queryMetadata,
              organizerDescription: generatedResult.organizerDescription,
              generatedAt: new Date().toISOString()
            };

            // Update cache
            const newCacheExpiresAt = new Date();
            newCacheExpiresAt.setHours(newCacheExpiresAt.getHours() + 1);
            effectiveCacheExpiresAt = newCacheExpiresAt;
            
            await query(`
              UPDATE saved_reports 
              SET 
                cached_results = $1, 
                cached_metadata = $2, 
                cache_expires_at = $3
              WHERE id = $4
            `, [
              JSON.stringify(reportData),
              JSON.stringify(metadata),
              newCacheExpiresAt,
              reportId
            ]);
          }
        }
      } catch (generationError) {
        console.error('Failed to generate fresh report data:', generationError);
        
        // Fall back to cached data if available
        if (report.cached_results) {
          console.log('Falling back to expired cached data');
          reportData = report.cached_results;
          metadata = report.cached_metadata;
        } else {
          throw generationError;
        }
      }
    }

    // Update view count and last viewed only when actually opened/expanded (not collapsed card previews)
    if (!isPreview) {
      await query(`
        UPDATE saved_reports 
        SET 
          view_count = view_count + 1,
          last_viewed_at = NOW()
        WHERE id = $1
      `, [reportId]);
    }

    res.json({
      success: true,
      report: {
        id: report.id,
        name: report.name,
        description: report.description,
        measure: report.measure,
        filters: report.filters,
        organizer: reportOrganizer,
        organizerDescription: getOrganizerDescription(reportOrganizer),
        sortConfig: report.sort_config,
        viewType: report.view_type,
        reportType,
        promptText: report.prompt_text,
        promptConfig: report.prompt_config,
        isFavorite: report.is_favorite,
        viewCount: isPreview ? report.view_count : report.view_count + 1,
        createdAt: report.created_at,
        updatedAt: report.updated_at,
        dashboardName: report.dashboard_name,
        dashboardId: report.dashboard_id
      },
      data: reportData,
      metadata: {
        ...metadata,
        cached: !shouldRegenerate && hasValidCache,
        cacheExpiresAt: effectiveCacheExpiresAt
      }
    });

  } catch (error) {
    console.error('Get saved report error:', error);
    res.status(500).json({
      error: 'Failed to get report',
      message: 'Internal server error while fetching report'
    });
  }
};

/**
 * Update saved report
 */
const updateSavedReport = async (req, res) => {
  try {
    const { reportId } = req.params;
    const userId = req.user.id;
    const { name, description, filters, organizer, sortConfig, viewType, promptText, promptConfig } = req.body;

    // Check if report exists and user owns it
    const existingReport = await query(`
      SELECT sr.id, sr.name, sr.dashboard_id
      FROM saved_reports sr
      JOIN dashboards d ON sr.dashboard_id = d.id
      WHERE sr.id = $1 AND sr.user_id = $2
    `, [reportId, userId]);

    if (existingReport.rows.length === 0) {
      return res.status(404).json({
        error: 'Report not found',
        message: 'Report not found or you do not have access'
      });
    }

    // Check for duplicate name if name is being updated
    if (name && name !== existingReport.rows[0].name) {
      const duplicateName = await query(
        'SELECT id FROM saved_reports WHERE dashboard_id = $1 AND name = $2 AND id != $3',
        [existingReport.rows[0].dashboard_id, name.trim(), reportId]
      );

      if (duplicateName.rows.length > 0) {
        return res.status(409).json({
          error: 'Report name exists',
          message: 'A report with this name already exists in this dashboard'
        });
      }
    }

    // Clear cache if filters, organizer, config, or prompt changed
    const hasPromptTextUpdate = promptText !== undefined;
    const hasPromptConfigUpdate = promptConfig !== undefined;
    const clearCache = !!(filters || organizer || sortConfig || viewType || hasPromptTextUpdate || hasPromptConfigUpdate);

    // Update report (now includes organizer and prompt fields)
    const updatedReport = await query(`
      UPDATE saved_reports 
      SET 
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        filters = COALESCE($3, filters),
        organizer = COALESCE($4, organizer),
        sort_config = COALESCE($5, sort_config),
        view_type = COALESCE($6, view_type),
        prompt_text = COALESCE($7, prompt_text),
        prompt_config = COALESCE($8, prompt_config),
        cached_results = CASE WHEN $9 THEN NULL ELSE cached_results END,
        cached_metadata = CASE WHEN $9 THEN NULL ELSE cached_metadata END,
        cache_expires_at = CASE WHEN $9 THEN NULL ELSE cache_expires_at END,
        updated_at = NOW()
      WHERE id = $10 AND user_id = $11
      RETURNING id, name, description, measure, organizer, view_type, report_type, prompt_text, prompt_config, updated_at
    `, [
      name?.trim(),
      description?.trim(),
      filters ? JSON.stringify(filters) : null,
      organizer ? JSON.stringify(organizer) : null,
      sortConfig ? JSON.stringify(sortConfig) : null,
      viewType,
      typeof promptText === 'string' ? promptText.trim() : null,
      promptConfig ? JSON.stringify(promptConfig) : null,
      clearCache,
      reportId,
      userId
    ]);

    const report = updatedReport.rows[0];
    const reportOrganizer = report.organizer || { type: 'all_games' };

    console.log(`Report updated: ${report.name} with organizer: ${getOrganizerDescription(reportOrganizer)} by user ${req.user.username}`);

    res.json({
      success: true,
      message: 'Report updated successfully',
      report: {
        id: report.id,
        name: report.name,
        description: report.description,
        measure: report.measure,
        organizer: reportOrganizer,
        organizerDescription: getOrganizerDescription(reportOrganizer),
        viewType: report.view_type,
        reportType: report.report_type || 'report_query',
        promptText: report.prompt_text,
        promptConfig: report.prompt_config,
        updatedAt: report.updated_at
      }
    });

  } catch (error) {
    console.error('Update saved report error:', error);
    res.status(500).json({
      error: 'Failed to update report',
      message: 'Internal server error while updating report'
    });
  }
};

/**
 * Delete saved report
 */
const deleteSavedReport = async (req, res) => {
  try {
    const { reportId } = req.params;
    const userId = req.user.id;

    // Check if report exists and user owns it
    const existingReport = await query(`
      SELECT sr.id, sr.name, sr.organizer, sr.dashboard_id
      FROM saved_reports sr
      JOIN dashboards d ON sr.dashboard_id = d.id
      WHERE sr.id = $1 AND sr.user_id = $2
    `, [reportId, userId]);

    if (existingReport.rows.length === 0) {
      return res.status(404).json({
        error: 'Report not found',
        message: 'Report not found or you do not have access'
      });
    }

    const reportOrganizer = existingReport.rows[0].organizer || { type: 'all_games' };

    // Delete the report
    await query('DELETE FROM saved_reports WHERE id = $1 AND user_id = $2', [reportId, userId]);

    console.log(`Report deleted: ${existingReport.rows[0].name} with organizer: ${getOrganizerDescription(reportOrganizer)} by user ${req.user.username}`);

    res.json({
      success: true,
      message: 'Report deleted successfully'
    });

  } catch (error) {
    console.error('Delete saved report error:', error);
    res.status(500).json({
      error: 'Failed to delete report',
      message: 'Internal server error while deleting report'
    });
  }
};

/**
 * Toggle report favorite status
 */
const toggleFavorite = async (req, res) => {
  try {
    const { reportId } = req.params;
    const userId = req.user.id;

    // Check if report exists and user owns it
    const existingReport = await query(`
      SELECT sr.id, sr.name, sr.is_favorite, sr.organizer
      FROM saved_reports sr
      JOIN dashboards d ON sr.dashboard_id = d.id
      WHERE sr.id = $1 AND sr.user_id = $2
    `, [reportId, userId]);

    if (existingReport.rows.length === 0) {
      return res.status(404).json({
        error: 'Report not found',
        message: 'Report not found or you do not have access'
      });
    }

    const currentFavorite = existingReport.rows[0].is_favorite;
    const newFavorite = !currentFavorite;
    const reportOrganizer = existingReport.rows[0].organizer || { type: 'all_games' };

    // Toggle favorite
    await query(
      'UPDATE saved_reports SET is_favorite = $1 WHERE id = $2',
      [newFavorite, reportId]
    );

    console.log(`Report ${newFavorite ? 'favorited' : 'unfavorited'}: ${existingReport.rows[0].name} with organizer: ${getOrganizerDescription(reportOrganizer)} by user ${req.user.username}`);

    res.json({
      success: true,
      message: `Report ${newFavorite ? 'added to' : 'removed from'} favorites`,
      isFavorite: newFavorite
    });

  } catch (error) {
    console.error('Toggle favorite error:', error);
    res.status(500).json({
      error: 'Failed to update favorite status',
      message: 'Internal server error while updating favorite status'
    });
  }
};

/**
 * Get user's recent reports across all dashboards
 */
const getRecentReports = async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 10 } = req.query;

    const recentReports = await query(`
      SELECT 
        sr.id, sr.name, sr.description, sr.measure, sr.organizer, sr.view_type,
        sr.report_type, sr.prompt_text, sr.prompt_config,
        sr.is_favorite, sr.view_count, sr.last_viewed_at, sr.created_at,
        d.name as dashboard_name, d.id as dashboard_id,
        (sr.cache_expires_at IS NOT NULL AND sr.cache_expires_at > NOW()) as has_cached_data
      FROM saved_reports sr
      JOIN dashboards d ON sr.dashboard_id = d.id
      WHERE sr.user_id = $1 AND sr.last_viewed_at IS NOT NULL
      ORDER BY sr.last_viewed_at DESC
      LIMIT $2
    `, [userId, Math.min(parseInt(limit), 50)]);

    res.json({
      success: true,
      recentReports: recentReports.rows.map(report => {
        const reportOrganizer = report.organizer || { type: 'all_games' };
        return {
          id: report.id,
          name: report.name,
          description: report.description,
          measure: report.measure,
          organizer: reportOrganizer,
          organizerDescription: getOrganizerDescription(reportOrganizer),
          viewType: report.view_type,
          reportType: report.report_type || 'report_query',
          promptText: report.prompt_text,
          promptConfig: report.prompt_config,
          isFavorite: report.is_favorite,
          viewCount: report.view_count,
          lastViewedAt: report.last_viewed_at,
          createdAt: report.created_at,
          dashboardName: report.dashboard_name,
          dashboardId: report.dashboard_id,
          hasCachedData: report.has_cached_data
        };
      })
    });

  } catch (error) {
    console.error('Get recent reports error:', error);
    res.status(500).json({
      error: 'Failed to get recent reports',
      message: 'Internal server error while fetching recent reports'
    });
  }
};

module.exports = {
  getReportsForDashboard,
  saveReport,
  getSavedReport,
  updateSavedReport,
  deleteSavedReport,
  toggleFavorite,
  getRecentReports
};