import React, { useState, useEffect } from 'react';
import { Sparkles, ArrowRight, Loader2, X, CheckCircle2, Bookmark } from 'lucide-react';
import apiService from '../../services/api';
import PromptResultView from './PromptResultView';

const DEFAULT_EXAMPLES = [
  {
    category: 'Career Comparison',
    prompt: "Compare Mikal Bridges and Miles Bridges' first five seasons"
  },
  {
    category: '4-Category Report',
    prompt: 'Top scorers averaging over 20 PPG with > 58% TS, > 1.5 deflections, and > 40% unassisted FGM'
  },
  {
    category: 'Team Matchup',
    prompt: 'Compare SAS and OKC over their last 10 games'
  },
  {
    category: 'Team Defense',
    prompt: 'Best defensive teams holding opponents under 53% Opp eFG% with over 48 Paint PTS'
  },
  {
    category: 'Player Spotlight',
    prompt: "Show Victor Wembanyama's last 10 games"
  }
];

const PromptEngineBar = ({ onLoadReportConfig, onSavePromptReport = null, canSave = false }) => {
  const [prompt, setPrompt] = useState('');
  const [examples, setExamples] = useState(DEFAULT_EXAMPLES);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveDescription, setSaveDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    let mounted = true;
    apiService
      .getPromptExamples()
      .then((res) => {
        if (mounted && res?.examples?.length > 0) {
          setExamples(res.examples);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const runPrompt = async (promptToRun) => {
    const text = (promptToRun ?? prompt).trim();
    if (!text) return;

    setPrompt(text);
    setIsLoading(true);
    setError(null);
    setSavedSuccess(false);
    setShowSaveModal(false);

    try {
      const data = await apiService.executePrompt(text);
      if (data?.success) {
        setResult(data);
      } else {
        setError(data?.error || 'Could not generate report for this prompt.');
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err.message ||
          'Prompt execution failed'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runPrompt(prompt);
  };

  const handleOpenSaveModal = (resultToSave) => {
    setSaveName(resultToSave?.title || resultToSave?.prompt || 'Prompt Report');
    setSaveDescription('');
    setSaveError(null);
    setShowSaveModal(true);
  };

  const handleConfirmSave = async (e) => {
    e.preventDefault();
    if (!saveName.trim() || !onSavePromptReport || !result) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onSavePromptReport({
        name: saveName.trim(),
        description: saveDescription.trim() || null,
        result
      });
      setShowSaveModal(false);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      setSaveError(err?.message || 'Failed to save report to dashboard');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-purple-600 p-[1.5px] shadow-sm">
        <div className="bg-white rounded-[14.5px] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-gray-900">NBA Prompt Engine</h2>
                <p className="text-xs text-gray-500">
                  Ask in plain English to compare players, scout teams, or auto-build 4-category reports
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Compare Mikal Bridges and Miles Bridges' first five seasons..."
                className="w-full pl-4 pr-9 py-2.5 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-gray-50/50 focus:bg-white transition-colors"
                disabled={isLoading}
              />
              {prompt && !isLoading && (
                <button
                  type="button"
                  onClick={() => setPrompt('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label="Clear prompt"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || !prompt.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm shrink-0"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <span>Run Prompt</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Clickable Example Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mr-1">
              Try:
            </span>
            {examples.slice(0, 5).map((ex, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isLoading}
                onClick={() => runPrompt(ex.prompt)}
                className="text-xs px-2.5 py-1 rounded-full bg-gray-100 hover:bg-indigo-50 hover:text-indigo-700 text-gray-600 border border-transparent hover:border-indigo-200 transition-colors truncate max-w-xs"
                title={ex.prompt}
              >
                <span className="font-semibold text-indigo-600 mr-1">{ex.category}:</span>
                {ex.prompt}
              </button>
            ))}
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {savedSuccess && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Saved! Report added to your dashboard.</span>
            </div>
          )}
        </div>
      </div>

      {/* Rendered Prompt Result */}
      {result && (
        <PromptResultView
          key={`${result.prompt ?? ''}-${result.elapsedMs ?? ''}`}
          result={result}
          onClose={() => setResult(null)}
          onLoadReportConfig={onLoadReportConfig}
          canSave={canSave && !!onSavePromptReport}
          onSaveToDashboard={handleOpenSaveModal}
        />
      )}

      {/* Save Prompt Report Modal */}
      {showSaveModal && result && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bookmark className="w-5 h-5 text-emerald-600" />
                <h3 className="text-lg font-semibold text-gray-900">Save to Dashboard</h3>
              </div>
              <button
                type="button"
                onClick={() => !isSaving && setShowSaveModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSave} className="space-y-4">
              <div>
                <label htmlFor="promptReportName" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Report Name *
                </label>
                <input
                  id="promptReportName"
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  placeholder="Enter report name"
                  maxLength={255}
                  disabled={isSaving}
                  autoFocus
                />
              </div>

              <div>
                <label htmlFor="promptReportDescription" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Description (optional)
                </label>
                <textarea
                  id="promptReportDescription"
                  value={saveDescription}
                  onChange={(e) => setSaveDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  placeholder="Optional notes for this saved report"
                  rows={2}
                  disabled={isSaving}
                />
              </div>

              {saveError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {saveError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSaveModal(false)}
                  disabled={isSaving}
                  className="flex-1 px-4 py-2 text-sm font-medium border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!saveName.trim() || isSaving}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Report</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default PromptEngineBar;
