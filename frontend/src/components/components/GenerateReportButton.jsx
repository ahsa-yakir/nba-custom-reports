import React from 'react';
import { Play, Loader2, RefreshCw } from 'lucide-react';

const GenerateReportButton = ({ canGenerate, isLoading, onGenerate, needsNewFetch }) => {
  const getButtonContent = () => {
    if (isLoading) {
      return (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Generating...</span>
        </>
      );
    }
    
    if (needsNewFetch) {
      return (
        <>
          <RefreshCw className="w-4 h-4" />
          <span>Generate Report</span>
        </>
      );
    }
    
    return (
      <>
        <Play className="w-4 h-4" />
        <span>Generate Report</span>
      </>
    );
  };

  const getButtonStyle = () => {
    if (canGenerate && !isLoading) {
      return needsNewFetch 
        ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm'
        : 'bg-green-600 text-white hover:bg-green-700 shadow-sm';
    }
    return 'bg-gray-200 text-gray-400 cursor-not-allowed';
  };

  return (
    <button
      type="button"
      onClick={onGenerate}
      disabled={!canGenerate || isLoading}
      className={`inline-flex items-center space-x-2 px-5 py-2 rounded-lg text-sm font-semibold transition-colors ${getButtonStyle()}`}
    >
      {getButtonContent()}
    </button>
  );
};

export default GenerateReportButton;
