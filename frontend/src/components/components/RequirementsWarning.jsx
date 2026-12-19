import React from 'react';
import { AlertCircle } from 'lucide-react';

const RequirementsWarning = ({ 
  canGenerate, 
  isLoading, 
  connectionStatus, 
  measure, 
  filtersCount
}) => {
  if (canGenerate || isLoading) return null;

  const missing = [];
  if (connectionStatus === 'failed') {
    missing.push('Backend connection required');
  }
  if (!measure) {
    missing.push('Select a Measure');
  }
  if (filtersCount === 0) {
    missing.push('Add at least one filter');
  }

  if (missing.length === 0) return null;

  return (
    <div className="inline-flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
      <AlertCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
      <span>{missing.join(' · ')}</span>
    </div>
  );
};

export default RequirementsWarning;
