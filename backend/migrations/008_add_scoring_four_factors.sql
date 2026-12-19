-- Migration 008: Add BoxScoreScoringV3 + BoxScoreFourFactorsV3 columns
-- Extends player_hustle_misc_stats and team_hustle_misc_stats in-place
-- to preserve single-LEFT-JOIN efficiency in the unified query engine.

ALTER TABLE player_hustle_misc_stats
  -- Scoring breakdown (BoxScoreScoringV3, stored as 0..1 decimals like other NBA pcts)
  ADD COLUMN IF NOT EXISTS pct_fga_3pt DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_midrange DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_3pt DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_paint DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_fast_break DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_ft DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_off_tov DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_ast_fgm DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_uast_fgm DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_ast_3pm DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_uast_2pm DECIMAL(5,4),
  -- Four Factors (BoxScoreFourFactorsV3, 0..1 decimals; offensive eFG%/TOV%/OREB% already in player_advanced_stats)
  ADD COLUMN IF NOT EXISTS fta_rate DECIMAL(6,4),
  ADD COLUMN IF NOT EXISTS opp_efg_pct DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS opp_fta_rate DECIMAL(6,4),
  ADD COLUMN IF NOT EXISTS opp_tov_pct DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS opp_oreb_pct DECIMAL(5,4);

ALTER TABLE team_hustle_misc_stats
  -- Scoring breakdown (BoxScoreScoringV3)
  ADD COLUMN IF NOT EXISTS pct_fga_3pt DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_midrange DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_3pt DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_paint DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_fast_break DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_ft DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_pts_off_tov DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_ast_fgm DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_uast_fgm DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_ast_3pm DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS pct_uast_2pm DECIMAL(5,4),
  -- Four Factors (BoxScoreFourFactorsV3)
  ADD COLUMN IF NOT EXISTS fta_rate DECIMAL(6,4),
  ADD COLUMN IF NOT EXISTS opp_efg_pct DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS opp_fta_rate DECIMAL(6,4),
  ADD COLUMN IF NOT EXISTS opp_tov_pct DECIMAL(5,4),
  ADD COLUMN IF NOT EXISTS opp_oreb_pct DECIMAL(5,4);
