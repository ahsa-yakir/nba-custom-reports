import React from 'react';
import { Target } from 'lucide-react';

const MeasureSection = ({ measure, onMeasureChange, disabled }) => {
  return (
    <div className="text-left flex flex-col justify-between h-full">
      <div className="flex items-center gap-2 mb-3">
        <Target className="w-4 h-4 text-blue-600" />
        <h3 className="text-sm font-semibold text-gray-800">Measure *</h3>
        <span className="text-xs text-gray-400">(Required)</span>
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">Entity</label>
        <div className="inline-flex w-44 rounded-lg border border-gray-200 bg-gray-50 p-1">
          {['Players', 'Teams'].map((option) => {
            const isSelected = measure === option;
            return (
              <button
                key={option}
                type="button"
                disabled={disabled}
                onClick={() => onMeasureChange(option)}
                className={`flex-1 py-1.5 px-3 rounded-md text-sm font-medium transition-all ${
                  isSelected
                    ? 'bg-white text-blue-700 shadow-sm ring-1 ring-gray-200'
                    : 'text-gray-600 hover:text-gray-900'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MeasureSection;
