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
    <div className="text-left">
      <div className="flex items-center gap-2 mb-3">
        <Filter className="w-4 h-4 text-green-600" />
        <h3 className="text-sm font-semibold text-gray-800">Filters *</h3>
        <span className="text-xs text-gray-400">(At least one required)</span>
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
        <div className="py-4 text-sm text-gray-400">
          Select a measure above to add filters.
        </div>
      )}

      {connectionStatus === 'failed' && (
        <div className="py-4 text-sm text-gray-400 flex items-center gap-2">
          <WifiOff className="w-4 h-4 text-gray-300" />
          <span>Connect to backend to use filters.</span>
        </div>
      )}
    </div>
  );
};

export default FilterSection;
