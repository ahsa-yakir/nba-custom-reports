import React, { useState, useEffect } from 'react';
import { Filter, WifiOff } from 'lucide-react';
import FilterBuilder from './FilterBuilder';
import ActiveFilters from './ActiveFilters';
import { getFilterOptions } from '../utils/filterOptions';

const EMPTY_FILTER = { type: '', operator: '', value: '', value2: '', values: [] };

const FilterSection = ({ 
  measure, 
  filters, 
  teams, 
  connectionStatus, 
  onFiltersChange 
}) => {
  const [newFilter, setNewFilter] = useState(EMPTY_FILTER);
  const [editingFilterIndex, setEditingFilterIndex] = useState(null);

  // Reset form and edit mode if measure changes
  useEffect(() => {
    setEditingFilterIndex(null);
    setNewFilter(EMPTY_FILTER);
  }, [measure]);

  const saveFilter = () => {
    if (!newFilter.type || !newFilter.operator) return;

    if (editingFilterIndex !== null) {
      const updatedFilters = filters.map((filter, idx) =>
        idx === editingFilterIndex
          ? {
              ...filter,
              id: filter.id ?? Date.now(),
              type: newFilter.type,
              operator: newFilter.operator,
              value: newFilter.value,
              value2: newFilter.value2,
              values: newFilter.values
            }
          : filter
      );
      onFiltersChange(updatedFilters, { autoGenerate: true });
      setEditingFilterIndex(null);
      setNewFilter(EMPTY_FILTER);
      return;
    }

    const filter = {
      id: Date.now(),
      type: newFilter.type,
      operator: newFilter.operator,
      value: newFilter.value,
      value2: newFilter.value2,
      values: newFilter.values
    };
    
    onFiltersChange([...filters, filter]);
    setNewFilter(EMPTY_FILTER);
  };

  const startEditingFilter = (filter, index) => {
    setEditingFilterIndex(index);
    setNewFilter({
      type: filter.type || '',
      operator: filter.operator || '',
      value: filter.value !== undefined && filter.value !== null ? String(filter.value) : '',
      value2: filter.value2 !== undefined && filter.value2 !== null ? String(filter.value2) : '',
      values: Array.isArray(filter.values) ? [...filter.values] : []
    });
  };

  const cancelEditing = () => {
    setEditingFilterIndex(null);
    setNewFilter(EMPTY_FILTER);
  };

  const removeFilter = (index) => {
    onFiltersChange(filters.filter((_, idx) => idx !== index));
    if (editingFilterIndex === index) {
      cancelEditing();
    } else if (editingFilterIndex !== null && index < editingFilterIndex) {
      setEditingFilterIndex(editingFilterIndex - 1);
    }
  };

  const filterOptions = getFilterOptions(measure, teams);

  return (
    <div className="bg-white rounded-lg border-2 border-green-200 p-6 min-h-96">
      <div className="flex items-center space-x-2 mb-4">
        <Filter className="w-5 h-5 text-green-600" />
        <h3 className="text-lg font-semibold text-gray-800">Filters *</h3>
        <span className="text-sm text-gray-500">(At least one required)</span>
      </div>

      {measure && connectionStatus === 'connected' && (
        <FilterBuilder
          newFilter={newFilter}
          setNewFilter={setNewFilter}
          filterOptions={filterOptions}
          onAddFilter={saveFilter}
          isEditing={editingFilterIndex !== null}
          onCancelEdit={cancelEditing}
        />
      )}

      <ActiveFilters
        filters={filters}
        editingFilterIndex={editingFilterIndex}
        onEditFilter={startEditingFilter}
        onRemoveFilter={removeFilter}
      />

      {!measure && (
        <div className="text-center py-8 text-gray-500">
          <Filter className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Select a measure first to see available filters.</p>
        </div>
      )}

      {connectionStatus === 'failed' && (
        <div className="text-center py-8 text-gray-500">
          <WifiOff className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Connect to backend to use filters.</p>
        </div>
      )}
    </div>
  );
};

export default FilterSection;
