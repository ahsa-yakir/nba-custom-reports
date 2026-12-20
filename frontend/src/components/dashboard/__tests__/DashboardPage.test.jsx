import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import DashboardPage from '../DashboardPage';

const mockNavigate = jest.fn();
const mockApiRequest = jest.fn();
const mockLogout = jest.fn();
const mockHealthCheck = jest.fn();

jest.mock(
  'react-router-dom',
  () => ({
    useNavigate: () => mockNavigate
  }),
  { virtual: true }
);

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { firstName: 'Demo', username: 'demo_user' },
    logout: mockLogout,
    authService: { apiRequest: mockApiRequest }
  })
}));

jest.mock('../../../services/api', () => ({
  apiService: {
    healthCheck: () => mockHealthCheck()
  }
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHealthCheck.mockResolvedValue({ status: 'healthy' });
    mockApiRequest.mockImplementation((url) => {
      if (url === '/dashboards') {
        return Promise.resolve({
          success: true,
          dashboards: [
            {
              id: 1,
              name: 'Main Dashboard',
              description: 'Primary NBA tracking',
              isDefault: true,
              stats: { reportCount: 4, favoriteCount: 2, lastActivity: new Date().toISOString() }
            },
            {
              id: 2,
              name: 'Playoffs Watch',
              description: 'Matchup scouting',
              isDefault: false,
              stats: { reportCount: 2, favoriteCount: 1, lastActivity: new Date().toISOString() }
            }
          ]
        });
      }
      if (url.startsWith('/saved-reports/recent')) {
        return Promise.resolve({
          success: true,
          recentReports: [
            {
              id: 42,
              name: 'Jokic vs SGA',
              reportType: 'player_comparison',
              measure: 'Players',
              dashboardId: 1,
              dashboardName: 'Main Dashboard',
              viewCount: 9,
              isFavorite: true,
              lastViewedAt: new Date().toISOString()
            },
            {
              id: 43,
              name: 'Top 3PT Teams',
              reportType: 'report_query',
              measure: 'Teams',
              dashboardId: 2,
              dashboardName: 'Playoffs Watch',
              viewCount: 3,
              isFavorite: false,
              lastViewedAt: new Date().toISOString()
            }
          ]
        });
      }
      return Promise.resolve({ success: true });
    });
  });

  test('removes guest clutter, renders KPI strip, and navigates with autoExpandReportId when clicking Recent Reports', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Your Dashboards')).toBeInTheDocument();
    });

    // Guest clutter removed
    expect(screen.queryByText(/Browse Without Login/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Browse Reports/i)).not.toBeInTheDocument();

    // KPI strip renders real metrics
    expect(screen.getByText('Saved Reports')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('Most Viewed')).toBeInTheDocument();
    expect(screen.getByText('2026–27 Season')).toBeInTheDocument();

    // Badges render for prompt & custom reports
    expect(screen.getByText('Comparison')).toBeInTheDocument();
    expect(screen.getByText('Teams')).toBeInTheDocument();

    // Clicking a Recent Report navigates with autoExpandReportId
    fireEvent.click(screen.getByRole('button', { name: /Jokic vs SGA/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard/1', {
      state: {
        dashboardName: 'Main Dashboard',
        autoExpandReportId: 42
      }
    });
  });
});
