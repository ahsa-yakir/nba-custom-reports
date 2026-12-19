-- 007_create_hustle_misc_tables.sql
-- Adds supplemental game-by-game Hustle, Misc, and Player Tracking stats
-- combined into one player table and one team table for single-join query efficiency.

BEGIN;

CREATE TABLE IF NOT EXISTS player_hustle_misc_stats (
    id SERIAL PRIMARY KEY,
    player_id VARCHAR(20) NOT NULL,
    game_id VARCHAR(20) NOT NULL,
    team_id VARCHAR(20) NOT NULL,

    -- Misc scoring breakdown (BoxScoreMiscV3)
    points_paint INTEGER DEFAULT 0,
    points_fast_break INTEGER DEFAULT 0,
    points_second_chance INTEGER DEFAULT 0,
    points_off_turnovers INTEGER DEFAULT 0,
    fouls_drawn INTEGER DEFAULT 0,

    -- Hustle metrics (BoxScoreHustleV2)
    contested_shots INTEGER DEFAULT 0,
    contested_shots_2pt INTEGER DEFAULT 0,
    contested_shots_3pt INTEGER DEFAULT 0,
    deflections INTEGER DEFAULT 0,
    charges_drawn INTEGER DEFAULT 0,
    screen_assists INTEGER DEFAULT 0,
    screen_assist_points INTEGER DEFAULT 0,
    loose_balls_recovered INTEGER DEFAULT 0,
    box_outs INTEGER DEFAULT 0,

    -- Player tracking metrics (BoxScorePlayerTrackV3)
    touches INTEGER DEFAULT 0,
    passes INTEGER DEFAULT 0,
    distance DECIMAL(5,2) DEFAULT 0,
    speed DECIMAL(5,2) DEFAULT 0,
    secondary_assists INTEGER DEFAULT 0,
    contested_fg_pct DECIMAL(5,3) DEFAULT 0,
    uncontested_fg_pct DECIMAL(5,3) DEFAULT 0,
    defended_at_rim_fg_pct DECIMAL(5,3) DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(player_id, game_id),

    CONSTRAINT player_hustle_misc_player_fkey
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
    CONSTRAINT player_hustle_misc_team_fkey
        FOREIGN KEY (team_id) REFERENCES teams(id),
    CONSTRAINT player_hustle_misc_game_fkey
        FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS team_hustle_misc_stats (
    id SERIAL PRIMARY KEY,
    team_id VARCHAR(20) NOT NULL,
    game_id VARCHAR(20) NOT NULL,

    -- Misc scoring breakdown (BoxScoreMiscV3)
    points_paint INTEGER DEFAULT 0,
    points_fast_break INTEGER DEFAULT 0,
    points_second_chance INTEGER DEFAULT 0,
    points_off_turnovers INTEGER DEFAULT 0,
    opp_points_paint INTEGER DEFAULT 0,
    opp_points_fast_break INTEGER DEFAULT 0,
    opp_points_second_chance INTEGER DEFAULT 0,
    opp_points_off_turnovers INTEGER DEFAULT 0,
    fouls_drawn INTEGER DEFAULT 0,

    -- Hustle metrics (BoxScoreHustleV2)
    contested_shots INTEGER DEFAULT 0,
    deflections INTEGER DEFAULT 0,
    charges_drawn INTEGER DEFAULT 0,
    screen_assists INTEGER DEFAULT 0,
    screen_assist_points INTEGER DEFAULT 0,
    loose_balls_recovered INTEGER DEFAULT 0,
    box_outs INTEGER DEFAULT 0,

    -- Team tracking metrics (BoxScorePlayerTrackV3)
    touches INTEGER DEFAULT 0,
    passes INTEGER DEFAULT 0,
    distance DECIMAL(6,2) DEFAULT 0,
    secondary_assists INTEGER DEFAULT 0,
    contested_fg_pct DECIMAL(5,3) DEFAULT 0,
    uncontested_fg_pct DECIMAL(5,3) DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(team_id, game_id),

    CONSTRAINT team_hustle_misc_team_fkey
        FOREIGN KEY (team_id) REFERENCES teams(id),
    CONSTRAINT team_hustle_misc_game_fkey
        FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

-- Indexes for fast joins and aggregations
CREATE INDEX IF NOT EXISTS idx_phms_player_game ON player_hustle_misc_stats(player_id, game_id);
CREATE INDEX IF NOT EXISTS idx_phms_game_id ON player_hustle_misc_stats(game_id);
CREATE INDEX IF NOT EXISTS idx_phms_team_game ON player_hustle_misc_stats(team_id, game_id);

CREATE INDEX IF NOT EXISTS idx_thms_team_game ON team_hustle_misc_stats(team_id, game_id);
CREATE INDEX IF NOT EXISTS idx_thms_game_id ON team_hustle_misc_stats(game_id);

COMMIT;
