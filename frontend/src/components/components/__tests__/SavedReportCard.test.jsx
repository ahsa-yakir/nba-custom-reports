import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import SavedReportCard from '../SavedReportCard';

describe('SavedReportCard', () => {
  const baseHandlers = () => ({
    onToggleExpand: jest.fn(),
    onEdit: jest.fn(),
    onDelete: jest.fn()
  });

  test('renders report_query with compact top-3 summary, edit button, and expand click', () => {
    const handlers = baseHandlers();
    const report = {
      id: 1,
      name: 'Elite Scorers',
      reportType: 'report_query',
      measure: 'Players',
      organizerDescription: '2026-27 Season',
      filters: [{ type: 'PTS', operator: '>=', value: '25' }],
      sortConfig: { column: 'PTS', direction: 'desc' }
    };
    const preview = {
      data: [
        { player_id: 1, name: 'Shai Gilgeous-Alexander', team: 'OKC', pts: 31.4, true_shooting_percentage: 64.2 },
        { player_id: 2, name: 'Nikola Jokic', team: 'DEN', pts: 29.8, true_shooting_percentage: 66.1 },
        { player_id: 3, name: 'Luka Doncic', team: 'LAL', pts: 28.9, true_shooting_percentage: 61.0 },
        { player_id: 4, name: 'Jayson Tatum', team: 'BOS', pts: 27.5, true_shooting_percentage: 60.4 }
      ]
    };

    render(
      <SavedReportCard
        report={report}
        preview={preview}
        isExpanded={false}
        isLoading={false}
        isEditing={false}
        {...handlers}
      />
    );

    expect(screen.getByText('Elite Scorers')).toBeInTheDocument();
    expect(screen.getByText('Players')).toBeInTheDocument();
    expect(screen.getByText('Shai Gilgeous-Alexander')).toBeInTheDocument();
    expect(screen.getByText('31.4')).toBeInTheDocument();
    expect(screen.getByText('4 players (+1 more)')).toBeInTheDocument();

    // Edit pencil button is present for report_query
    const editBtn = screen.getByTitle('Edit report');
    expect(editBtn).toBeInTheDocument();

    // Clicking Edit stops propagation and does not toggle expand
    fireEvent.click(editBtn);
    expect(handlers.onEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleExpand).not.toHaveBeenCalled();

    // Clicking the card triggers onToggleExpand
    fireEvent.click(screen.getByText('Elite Scorers'));
    expect(handlers.onToggleExpand).toHaveBeenCalledTimes(1);
  });

  test('renders player_comparison badge, compact summary, and hides Edit button', () => {
    const handlers = baseHandlers();
    const report = {
      id: 2,
      name: 'LeBron vs KD',
      reportType: 'player_comparison',
      measure: 'Players',
      promptConfig: { scope: { mode: 'first_n', count: 5 } }
    };
    const preview = {
      reportType: 'player_comparison',
      promptData: {
        scope: { mode: 'first_n', count: 5 },
        players: [
          { id: 2544, name: 'LeBron James', team: 'LAL', summary: { ppg: 27.3, rpg: 6.9, apg: 6.6 } },
          { id: 201142, name: 'Kevin Durant', team: 'PHX', summary: { ppg: 26.3, rpg: 6.6, apg: 2.8 } }
        ]
      }
    };

    render(
      <SavedReportCard
        report={report}
        preview={preview}
        isExpanded={false}
        isLoading={false}
        isEditing={false}
        {...handlers}
      />
    );

    expect(screen.getByText('Comparison')).toBeInTheDocument();
    expect(screen.getByText('LeBron James')).toBeInTheDocument();
    expect(screen.getByText('Kevin Durant')).toBeInTheDocument();
    expect(screen.getByText('27.3')).toBeInTheDocument();
    expect(screen.getByText('2 players · First 5 Seasons')).toBeInTheDocument();
    expect(screen.queryByTitle('Edit report')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('LeBron vs KD'));
    expect(handlers.onToggleExpand).toHaveBeenCalledTimes(1);
  });

  test('renders team_comparison badge, compact summary, and hides Edit button', () => {
    const handlers = baseHandlers();
    const report = {
      id: 3,
      name: 'BOS vs OKC',
      reportType: 'team_comparison',
      measure: 'Teams',
      organizerDescription: '2026-27 Season'
    };
    const preview = {
      reportType: 'team_comparison',
      promptData: {
        teams: [
          { team_code: 'BOS', team_name: 'Boston Celtics', stats: { wins: 58, losses: 24, net_rating: 9.4, pts: 120.1 } },
          { team_code: 'OKC', team_name: 'Oklahoma City Thunder', stats: { wins: 62, losses: 20, net_rating: 11.2, pts: 118.8 } }
        ]
      }
    };

    render(
      <SavedReportCard
        report={report}
        preview={preview}
        isExpanded={false}
        isLoading={false}
        isEditing={false}
        {...handlers}
      />
    );

    expect(screen.getByText('Team Matchup')).toBeInTheDocument();
    expect(screen.getByText('BOS')).toBeInTheDocument();
    expect(screen.getByText('58-24')).toBeInTheDocument();
    expect(screen.getByText('+9.4')).toBeInTheDocument();
    expect(screen.getByText('2 teams compared')).toBeInTheDocument();
    expect(screen.queryByTitle('Edit report')).not.toBeInTheDocument();
  });

  test('renders player_spotlight badge, compact summary, and hides Edit button', () => {
    const handlers = baseHandlers();
    const report = {
      id: 4,
      name: 'Wemby Spotlight',
      reportType: 'player_spotlight',
      measure: 'Players',
      organizerDescription: '2026-27 Season'
    };
    const preview = {
      reportType: 'player_spotlight',
      promptData: {
        player: { id: 1641705, name: 'Victor Wembanyama', team: 'SAS' },
        currentSeason: { ppg: 25.4, rpg: 11.2, apg: 4.1, ts_pct: 61.8 },
        recentGames: [{ pts: 30 }, { pts: 28 }, { pts: 22 }]
      }
    };

    render(
      <SavedReportCard
        report={report}
        preview={preview}
        isExpanded={false}
        isLoading={false}
        isEditing={false}
        {...handlers}
      />
    );

    expect(screen.getByText('Spotlight')).toBeInTheDocument();
    expect(screen.getByText('Victor Wembanyama')).toBeInTheDocument();
    expect(screen.getByText('25.4')).toBeInTheDocument();
    expect(screen.getByText('61.8%')).toBeInTheDocument();
    expect(screen.getByText('3 recent games')).toBeInTheDocument();
    expect(screen.queryByTitle('Edit report')).not.toBeInTheDocument();
  });
});
