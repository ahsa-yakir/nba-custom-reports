-- Migration 009: Unify saved_reports to support all 4 Prompt Engine report types
-- Supports: report_query, player_comparison, team_comparison, player_spotlight

-- 1. Add report_type, prompt_text, and prompt_config columns
ALTER TABLE saved_reports
    ADD COLUMN IF NOT EXISTS report_type VARCHAR(30) NOT NULL DEFAULT 'report_query';

ALTER TABLE saved_reports
    ADD COLUMN IF NOT EXISTS prompt_text TEXT;

ALTER TABLE saved_reports
    ADD COLUMN IF NOT EXISTS prompt_config JSONB;

-- 2. Add idempotent CHECK constraint for report_type
ALTER TABLE saved_reports
    DROP CONSTRAINT IF EXISTS saved_reports_report_type_check;

ALTER TABLE saved_reports
    ADD CONSTRAINT saved_reports_report_type_check
    CHECK (report_type IN ('report_query', 'player_comparison', 'team_comparison', 'player_spotlight'));

-- 3. Update view_type CHECK constraint to include hustle and scoring
ALTER TABLE saved_reports
    DROP CONSTRAINT IF EXISTS saved_reports_view_type_check;

ALTER TABLE saved_reports
    ADD CONSTRAINT saved_reports_view_type_check
    CHECK (view_type IN ('traditional', 'advanced', 'hustle', 'scoring', 'custom', 'unified'));

-- 4. Index for filtering by report_type
CREATE INDEX IF NOT EXISTS idx_saved_reports_report_type ON saved_reports(report_type);
