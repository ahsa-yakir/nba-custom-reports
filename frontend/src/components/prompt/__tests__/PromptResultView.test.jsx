import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import PromptResultView from '../PromptResultView';

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
  LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null
}));

vi.mock('../../PlayerCareerModal', () => ({ default: () => null }));

describe('PromptResultView', () => {
  test('renders player_comparison with player names, span PPG, proper lowerBetter null handling, and no null%/NaN', () => {
    const result = {
      type: 'player_comparison',
      mode: 'career',
      title: 'LeBron James vs Kevin Durant',
      elapsedMs: 42,
      interpretation: [
        { label: 'Mode', value: 'First 5 Seasons' }
      ],
      players: [
        {
          id: 2544,
          name: 'LeBron James',
          team: 'LAL',
          position: 'F',
          summary: {
            season_range: '2003-04 to 2007-08',
            ppg: 27.3,
            rpg: 6.9,
            apg: 6.6,
            fg_pct: null,
            tov: null
          },
          seasons: [
            {
              yearNumber: 1,
              season_id: '2003-04',
              team: 'CLE',
              gp: 79,
              ppg: 20.9,
              rpg: 5.5,
              apg: 5.9,
              fg_pct: 41.7,
              tp_pct: null
            }
          ]
        },
        {
          id: 201142,
          name: 'Kevin Durant',
          team: 'PHX',
          position: 'F',
          summary: {
            season_range: '2007-08 to 2011-12',
            ppg: 26.3,
            rpg: 6.6,
            apg: 2.8,
            fg_pct: 47.2,
            tov: 3.1
          },
          seasons: [
            {
              yearNumber: 1,
              season_id: '2007-08',
              team: 'SEA',
              gp: 80,
              ppg: 20.3,
              rpg: 4.4,
              apg: 2.4,
              fg_pct: 43.0,
              tp_pct: 28.8
            }
          ]
        }
      ],
      chartData: [
        { year: 'Y1', '2544_ppg': 20.9, '201142_ppg': 20.3 }
      ],
      comparisonMetrics: [
        { key: 'ppg', label: 'PPG', format: 'dec1' },
        { key: 'fg_pct', label: 'FG%', format: 'pct' },
        { key: 'tov', label: 'Turnovers', format: 'dec1', lowerBetter: true }
      ]
    };

    render(<PromptResultView result={result} />);

    // Player names and span PPG appear
    expect(screen.getAllByText('LeBron James').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kevin Durant').length).toBeGreaterThan(0);
    expect(screen.getAllByText('27.3').length).toBeGreaterThan(0);
    expect(screen.getAllByText('26.3').length).toBeGreaterThan(0);

    // On lowerBetter metric (Turnovers): null renders "—" and MUST NOT get winner highlight
    const tovRow = screen.getByText('Turnovers').closest('tr');
    const tovCells = within(tovRow).getAllByRole('cell');
    // cells: [label, player1 (null), player2 (3.1), diff]
    expect(tovCells[1]).toHaveTextContent('—');
    expect(tovCells[1].className).not.toContain('text-emerald-700');
    expect(tovCells[1].className).not.toContain('bg-emerald-50');
    expect(tovCells[2]).toHaveTextContent('3.1');
    expect(tovCells[2].className).toContain('text-emerald-700');

    // No broken formatting strings anywhere in rendered text
    const fullText = document.body.textContent;
    expect(fullText).not.toContain('null%');
    expect(fullText).not.toContain('NaN');
  });

  test('renders team_comparison with team codes, W-L records, and grouped categories', () => {
    const result = {
      type: 'team_comparison',
      title: 'BOS vs OKC',
      teams: [
        {
          team_code: 'BOS',
          team_name: 'Boston Celtics',
          stats: {
            wins: 58,
            losses: 24,
            win_pct: 70.7,
            net_rating: 9.4,
            off_rating: 121.2,
            def_rating: 111.8
          }
        },
        {
          team_code: 'OKC',
          team_name: 'Oklahoma City Thunder',
          stats: {
            wins: 62,
            losses: 20,
            win_pct: 75.6,
            net_rating: 11.2,
            off_rating: 119.5,
            def_rating: 108.3
          }
        }
      ],
      categories: [
        {
          name: 'Offense',
          metrics: [{ key: 'off_rating', label: 'ORTG', format: 'dec1' }]
        },
        {
          name: 'Defense',
          metrics: [{ key: 'def_rating', label: 'DRTG', format: 'dec1', lowerBetter: true }]
        }
      ]
    };

    render(<PromptResultView result={result} />);

    expect(screen.getAllByText('BOS').length).toBeGreaterThan(0);
    expect(screen.getAllByText('OKC').length).toBeGreaterThan(0);
    expect(screen.getByText('58–24')).toBeInTheDocument();
    expect(screen.getByText('62–20')).toBeInTheDocument();
    expect(screen.getByText('Offense')).toBeInTheDocument();
    expect(screen.getByText('Defense')).toBeInTheDocument();
    expect(screen.getByText('121.2')).toBeInTheDocument();
    expect(screen.getByText('108.3')).toBeInTheDocument();
  });

  test('renders player_spotlight with null stats as em-dash and shows empty state when no season/game data', () => {
    const spotlightWithNulls = {
      type: 'player_spotlight',
      title: 'Shai Gilgeous-Alexander Spotlight',
      organizerDescription: '2026-27 Season',
      player: {
        id: 1628983,
        name: 'Shai Gilgeous-Alexander',
        team: 'OKC',
        position: 'G',
        age: 27
      },
      currentSeason: {
        ppg: 31.4,
        rpg: 5.5,
        apg: 6.4,
        ts_pct: null,
        usg_pct: null,
        paint_pts: 14.2,
        deflections: null,
        pct_uast_fgm: null
      },
      recentGames: [
        {
          game_date: '2026-12-18',
          opponent: 'BOS',
          mins: 36,
          pts: 34,
          reb: 6,
          ast: 7,
          stl: 2,
          blk: 1,
          fgm: 12,
          fga: 22,
          tpm: 2,
          tpa: 5,
          ts_pct: null,
          paint_pts: 16,
          deflections: null
        }
      ]
    };

    const { rerender } = render(<PromptResultView result={spotlightWithNulls} />);

    expect(screen.getByText('Shai Gilgeous-Alexander')).toBeInTheDocument();
    expect(screen.getByText('31.4')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4);
    expect(document.body.textContent).not.toContain('null%');
    expect(document.body.textContent).not.toContain('NaN');

    const emptySpotlight = {
      type: 'player_spotlight',
      title: 'Rookie Player Spotlight',
      organizerDescription: '2026-27 Season',
      player: {
        id: 999999,
        name: 'Rookie Player',
        team: 'UTA',
        position: 'G',
        age: 19
      },
      currentSeason: null,
      recentGames: [],
      seasons: []
    };

    rerender(<PromptResultView result={emptySpotlight} />);
    expect(
      screen.getByText('No current-season or career game data available for this player.')
    ).toBeInTheDocument();
  });

  test('renders report_query with Save/Open callbacks and hides outer header when embedded', () => {
    const onSaveToDashboard = vi.fn();
    const onLoadReportConfig = vi.fn();
    const onClose = vi.fn();

    const reportResult = {
      type: 'report_query',
      title: 'Top Scorers 25+ PPG',
      elapsedMs: 18,
      reportConfig: {
        measure: 'Players',
        filters: [{ type: 'PTS', operator: '>=', value: '25' }]
      },
      reportResponse: {
        measure: 'Players',
        viewType: 'traditional',
        filters: [{ type: 'PTS', operator: '>=', value: '25' }],
        sortConfig: { column: 'PTS', direction: 'desc' },
        results: [
          {
            player_id: 203999,
            name: 'Nikola Jokic',
            team: 'DEN',
            age: 30,
            games_played: 25,
            pts: 29.8,
            reb: 12.4,
            ast: 10.2
          }
        ]
      }
    };

    const { rerender } = render(
      <PromptResultView
        result={reportResult}
        canSave={true}
        onSaveToDashboard={onSaveToDashboard}
        onLoadReportConfig={onLoadReportConfig}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Top Scorers 25+ PPG')).toBeInTheDocument();
    expect(screen.getByText('Nikola Jokic')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /save to dashboard/i }));
    expect(onSaveToDashboard).toHaveBeenCalledTimes(1);
    expect(onSaveToDashboard).toHaveBeenCalledWith(reportResult);

    fireEvent.click(screen.getByRole('button', { name: /open in report builder/i }));
    expect(onLoadReportConfig).toHaveBeenCalledTimes(1);
    expect(onLoadReportConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        measure: 'Players',
        viewType: 'traditional',
        sortConfig: { column: 'PTS', direction: 'desc' }
      }),
      reportResult.reportResponse
    );

    // When embedded={true}, outer header bar and its action buttons are hidden
    rerender(
      <PromptResultView
        result={reportResult}
        embedded={true}
        canSave={true}
        onSaveToDashboard={onSaveToDashboard}
        onLoadReportConfig={onLoadReportConfig}
        onClose={onClose}
      />
    );

    expect(screen.queryByText('Top Scorers 25+ PPG')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save to dashboard/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /open in report builder/i })).not.toBeInTheDocument();
    expect(screen.getByText('Nikola Jokic')).toBeInTheDocument();
  });
});
