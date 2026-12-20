jest.mock('../../src/config/database', () => ({
  query: jest.fn()
}));

const { DEFAULT_STARTER_REPORTS, seedDefaultReportsForUser } = require('../../src/utils/defaultReports');
const { validateFilters } = require('../../src/utils/filterValidation');
const { validateOrganizer } = require('../../src/utils/organizerBuilder');
const { PLAYER_COLUMNS, TEAM_COLUMNS } = require('../../src/utils/metadata');

describe('defaultReports', () => {
  test('defines between 5 and 10 unique starter reports', () => {
    expect(DEFAULT_STARTER_REPORTS.length).toBeGreaterThanOrEqual(5);
    expect(DEFAULT_STARTER_REPORTS.length).toBeLessThanOrEqual(10);

    const names = DEFAULT_STARTER_REPORTS.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test('every starter report has valid measure, filters, organizer, sort column, and viewType', () => {
    DEFAULT_STARTER_REPORTS.forEach((report) => {
      expect(['Players', 'Teams']).toContain(report.measure);
      expect(['traditional', 'advanced', 'custom']).toContain(report.viewType);

      const filterErrors = validateFilters(report.filters, report.measure);
      expect(filterErrors).toEqual([]);

      const organizerErrors = validateOrganizer(report.organizer);
      expect(organizerErrors).toEqual([]);

      const columns = report.measure === 'Players' ? PLAYER_COLUMNS : TEAM_COLUMNS;
      expect(columns[report.sortConfig.column]).toBeDefined();
      expect(['asc', 'desc']).toContain(report.sortConfig.direction);
    });
  });

  test('includes both Players and Teams measures and multiple organizer types', () => {
    const measures = new Set(DEFAULT_STARTER_REPORTS.map((r) => r.measure));
    expect(measures.has('Players')).toBe(true);
    expect(measures.has('Teams')).toBe(true);

    const organizerTypes = new Set(DEFAULT_STARTER_REPORTS.map((r) => r.organizer.type));
    expect(organizerTypes.size).toBeGreaterThanOrEqual(3);
  });

  test('seedDefaultReportsForUser inserts all starter reports into saved_reports', async () => {
    const mockQuery = jest.fn().mockResolvedValue({ rows: [] });
    const count = await seedDefaultReportsForUser('user-123', 'dash-456', mockQuery);

    expect(count).toBe(DEFAULT_STARTER_REPORTS.length);
    expect(mockQuery).toHaveBeenCalledTimes(DEFAULT_STARTER_REPORTS.length);

    const [firstSql, firstParams] = mockQuery.mock.calls[0];
    expect(firstSql).toContain('INSERT INTO saved_reports');
    expect(firstParams[0]).toBe('dash-456');
    expect(firstParams[1]).toBe('user-123');
    expect(firstParams[2]).toBe(DEFAULT_STARTER_REPORTS[0].name);
  });

  test('seedDefaultReportsForUser continues if one insert fails', async () => {
    const mockQuery = jest.fn()
      .mockRejectedValueOnce(new Error('DB constraint error'))
      .mockResolvedValue({ rows: [] });

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const count = await seedDefaultReportsForUser('user-123', 'dash-456', mockQuery);
    consoleSpy.mockRestore();

    expect(count).toBe(DEFAULT_STARTER_REPORTS.length - 1);
  });
});
