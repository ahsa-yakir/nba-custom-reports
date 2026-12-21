import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import DataTable from '../DataTable';
import { getColumnMetadata } from '../../utils/columnManager';

vi.mock('../../PlayerCareerModal', () => ({ default: () => null }));

describe('DataTable', () => {
  const columns = [
    'Name',
    'AGE',
    'Games Played',
    'True Shooting %',
    'Deflections',
    '%UAST FGM',
    'PIE',
    'FTA Rate'
  ];

  const sampleData = [
    {
      player_id: 1630162,
      name: 'Anthony Edwards',
      age: 24,
      games_played: 30,
      true_shooting_percentage: 61.5,
      deflections: 3.4,
      pct_uast_fgm: 44.2,
      pie: 0.152,
      fta_rate: 0.338
    }
  ];

  test('renders single-line NBA header abbreviations and formats integer, 3-decimal, and percentage values', () => {
    const columnMetadata = getColumnMetadata(columns);

    render(
      <DataTable
        data={sampleData}
        columns={columns}
        columnMetadata={columnMetadata}
        sortConfig={{ column: 'PIE', direction: 'desc' }}
        viewType="custom"
        measure="Players"
        onSort={vi.fn()}
        isLoading={false}
      />
    );

    // Single-line NBA header abbreviations
    expect(screen.getByText('GP')).toBeInTheDocument();
    expect(screen.getByText('TS%')).toBeInTheDocument();
    expect(screen.getByText('DEFL')).toBeInTheDocument();
    expect(screen.getByText('%UAST FG')).toBeInTheDocument();
    expect(screen.getByText('FTr')).toBeInTheDocument();

    // Integer formatting
    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();

    // 3-decimal formatting
    expect(screen.getByText('0.152')).toBeInTheDocument();
    expect(screen.getByText('0.338')).toBeInTheDocument();

    // Percentage & 1-decimal formatting
    expect(screen.getByText('61.5%')).toBeInTheDocument();
    expect(screen.getByText('44.2%')).toBeInTheDocument();
    expect(screen.getByText('3.4')).toBeInTheDocument();
  });

  test('renders empty state when data is empty', () => {
    render(
      <DataTable
        data={[]}
        columns={columns}
        columnMetadata={getColumnMetadata(columns)}
        sortConfig={{ column: null, direction: 'desc' }}
        viewType="traditional"
        measure="Players"
        onSort={vi.fn()}
        isLoading={false}
      />
    );

    expect(screen.getByText('No data available')).toBeInTheDocument();
  });

  test('calls onSort with full column name when clicking a column header', () => {
    const onSort = vi.fn();

    render(
      <DataTable
        data={sampleData}
        columns={columns}
        columnMetadata={getColumnMetadata(columns)}
        sortConfig={{ column: 'Games Played', direction: 'desc' }}
        viewType="custom"
        measure="Players"
        onSort={onSort}
        isLoading={false}
      />
    );

    fireEvent.click(screen.getByText('TS%'));
    expect(onSort).toHaveBeenCalledWith('True Shooting %');

    fireEvent.click(screen.getByText('FTr'));
    expect(onSort).toHaveBeenCalledWith('FTA Rate');
  });
});
