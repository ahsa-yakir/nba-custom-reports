import React from 'react';
import { X, Pencil } from 'lucide-react';

const ActiveFilters = ({ filters, editingFilterIndex = null, onEditFilter, onRemoveFilter }) => {
  if (filters.length === 0) return null;

  const formatFilterDisplay = (filter) => {
    let valueDisplay = '';
    
    if (filter.values?.length > 0) {
      valueDisplay = filter.values.join(', ');
    } else if (filter.operator === 'between') {
      valueDisplay = `${filter.value}-${filter.value2}`;
    } else {
      valueDisplay = filter.value;
    }
    
    return `${filter.type} ${filter.operator} ${valueDisplay}`;
  };

  return (
    <div className="mt-3 text-left">
      <div className="text-xs font-medium text-gray-500 mb-2">
        Active Filters <span className="font-normal text-gray-400">(click to edit)</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {filters.map((filter, index) => {
          const isBeingEdited = editingFilterIndex === index;
          return (
            <div
              key={filter.id ?? index}
              className={`flex items-center px-3 py-1 rounded-full text-sm transition-colors ${
                isBeingEdited
                  ? 'bg-blue-100 text-blue-800 ring-2 ring-blue-400'
                  : 'bg-green-100 text-green-800 hover:bg-green-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onEditFilter && onEditFilter(filter, index)}
                title="Click to edit filter"
                className="flex items-center space-x-1.5 text-left cursor-pointer focus:outline-none"
              >
                <span>{formatFilterDisplay(filter)}</span>
                <Pencil className={`w-3 h-3 ${isBeingEdited ? 'text-blue-600' : 'text-green-600 opacity-70'}`} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFilter(index);
                }}
                title="Remove filter"
                aria-label={`Remove filter ${formatFilterDisplay(filter)}`}
                className={`ml-2 ${
                  isBeingEdited
                    ? 'text-blue-600 hover:text-blue-800'
                    : 'text-green-600 hover:text-green-800'
                }`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ActiveFilters;
