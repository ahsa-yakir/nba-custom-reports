import React from 'react';
import { Check, X } from 'lucide-react';

const FilterBuilder = ({
  newFilter,
  setNewFilter,
  filterOptions,
  onAddFilter,
  isEditing = false,
  onCancelEdit
}) => {
  const hasValue = (val) => val !== '' && val !== null && val !== undefined;

  const isValidFilter = () => {
    if (!newFilter.type || !newFilter.operator) return false;
    
    if (newFilter.operator === 'in') {
      return Array.isArray(newFilter.values) && newFilter.values.length > 0;
    }
    
    if (newFilter.operator === 'between') {
      return hasValue(newFilter.value) && hasValue(newFilter.value2);
    }
    
    return hasValue(newFilter.value);
  };

  const handleValueChange = (field, value) => {
    setNewFilter(prev => ({ ...prev, [field]: value }));
  };

  const handleTypeChange = (type) => {
    setNewFilter({ 
      type, 
      operator: '', 
      value: '', 
      value2: '', 
      values: [] 
    });
  };

  const handleOperatorChange = (operator) => {
    setNewFilter(prev => ({ 
      ...prev, 
      operator, 
      value: operator === 'in' ? '' : prev.value, 
      value2: operator === 'between' ? prev.value2 : '', 
      values: operator === 'in' ? prev.values : [] 
    }));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && isValidFilter()) {
      e.preventDefault();
      onAddFilter();
    } else if (e.key === 'Escape' && isEditing && onCancelEdit) {
      e.preventDefault();
      onCancelEdit();
    }
  };

  const getSelectedFilterOption = () => {
    return filterOptions.find(opt => opt.type === newFilter.type);
  };

  const renderValueInput = () => {
    const selectedOption = getSelectedFilterOption();
    
    if (newFilter.operator === 'in') {
      return (
        <select
          multiple
          value={newFilter.values}
          onChange={(e) => handleValueChange('values', Array.from(e.target.selectedOptions, option => option.value))}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg h-20"
        >
          {selectedOption?.options?.map(option => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      );
    }
    
    if (newFilter.operator === 'equals' && selectedOption?.options) {
      return (
        <select
          value={newFilter.value}
          onChange={(e) => handleValueChange('value', e.target.value)}
          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
        >
          <option value="">Select Value</option>
          {selectedOption.options.map(option => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      );
    }
    
    if (newFilter.operator === 'between') {
      return (
        <div className="flex space-x-2">
          <input
            type="number"
            placeholder="Min"
            value={newFilter.value}
            onChange={(e) => handleValueChange('value', e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
          />
          <input
            type="number"
            placeholder="Max"
            value={newFilter.value2}
            onChange={(e) => handleValueChange('value2', e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
          />
        </div>
      );
    }
    
    return (
      <input
        type="number"
        placeholder="Enter value"
        value={newFilter.value}
        onChange={(e) => handleValueChange('value', e.target.value)}
        onKeyDown={handleKeyDown}
        className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
        disabled={!newFilter.operator}
      />
    );
  };

  return (
    <div className={`p-3.5 rounded-lg border text-left transition-colors ${
      isEditing ? 'bg-blue-50 border-blue-300' : 'bg-gray-50/80 border-gray-200'
    }`}>
      <div className="flex items-center justify-between mb-2.5">
        <h4 className={`text-xs font-semibold uppercase tracking-wide ${isEditing ? 'text-blue-700' : 'text-gray-500'}`}>
          {isEditing ? 'Edit Filter' : 'Add Filter'}
        </h4>
        {isEditing && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="inline-flex items-center space-x-1 text-xs font-medium text-blue-700 hover:text-blue-900"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Filter Type</label>
          <select
            value={newFilter.type}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
          >
            <option value="">Select Type</option>
            {['Traditional', 'Advanced', 'Hustle & Tracking', 'Scoring & Four Factors'].map((group) => {
              const groupOptions = filterOptions.filter((opt) => (opt.category || 'Traditional') === group);
              if (groupOptions.length === 0) return null;
              return (
                <optgroup key={group} label={group}>
                  {groupOptions.map((option) => (
                    <option key={option.type} value={option.type}>{option.type}</option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Operator</label>
          <select
            value={newFilter.operator}
            onChange={(e) => handleOperatorChange(e.target.value)}
            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white"
            disabled={!newFilter.type}
          >
            <option value="">Select Operator</option>
            {getSelectedFilterOption()?.operators.map(operator => (
              <option key={operator} value={operator}>{operator}</option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-medium text-gray-600 mb-1">Value</label>
          {renderValueInput()}
        </div>

        <div className="md:col-span-2">
          <button
            type="button"
            onClick={onAddFilter}
            disabled={!isValidFilter()}
            className={`w-full flex items-center justify-center space-x-1.5 px-4 py-1.5 text-sm rounded-lg font-medium transition-colors ${
              isValidFilter()
                ? isEditing
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'bg-green-600 text-white hover:bg-green-700'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{isEditing ? 'Update' : 'Done'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default FilterBuilder;
