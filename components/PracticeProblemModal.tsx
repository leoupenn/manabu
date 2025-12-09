'use client';

import { useState } from 'react';
import { PracticeProblem } from '@/lib/history';
import RoughJSRenderer from './RoughJSRenderer';
import TextWithLaTeX from './TextWithLaTeX';
import { useRouter } from 'next/navigation';

interface PracticeProblemModalProps {
  problems: PracticeProblem[];
  onClose: () => void;
  onGenerateMore?: () => void;
  generating?: boolean;
  problemCount?: number;
  onProblemCountChange?: (count: number) => void;
}

export default function PracticeProblemModal({
  problems,
  onClose,
  onGenerateMore,
  generating = false,
  problemCount = 3,
  onProblemCountChange
}: PracticeProblemModalProps) {
  const router = useRouter();
  const [selectedProblem, setSelectedProblem] = useState<string | null>(null);

  const handleTryProblem = (problem: string) => {
    // Store the problem in sessionStorage to pass to explain page
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('practiceProblem', problem);
    }
    // Navigate to explain page
    router.push('/explain');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-soft p-6 max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto hover:shadow-soft-lg transition-shadow duration-300 animate-scale-in">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-semibold text-gray-900">Similar Practice Problems</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-2 hover:bg-gray-100 rounded-lg"
            aria-label="Close"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {generating ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mb-4"></div>
            <p className="text-gray-600">Generating practice problems...</p>
          </div>
        ) : problems.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-600 mb-4">No problems generated.</p>
            {onGenerateMore && (
              <button
                onClick={onGenerateMore}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Try Again
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-4 mb-6">
              {problems.map((problem, index) => (
                <div
                  key={index}
                  className={`border-2 rounded-xl p-4 transition-all duration-200 ${
                    selectedProblem === problem.problem
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-sm font-semibold text-blue-600 bg-blue-100 px-2 py-1 rounded">
                          Problem {index + 1}
                        </span>
                        {problem.difficulty && (
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                            {problem.difficulty}
                          </span>
                        )}
                        {problem.topic && (
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                            {problem.topic}
                          </span>
                        )}
                      </div>
                    <div className="text-gray-900 font-medium">
                      <TextWithLaTeX text={problem.problem} />
                    </div>
                    {problem.roughJSData && problem.roughJSData.shapes && problem.roughJSData.shapes.length > 0 && (
                      <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
                        <h4 className="text-sm font-semibold text-gray-700 mb-2">Diagram</h4>
                        <RoughJSRenderer data={problem.roughJSData} />
                      </div>
                    )}
                    {(!problem.roughJSData || !problem.roughJSData.shapes?.length) && (
                      <div className="mt-3 text-xs text-gray-500">
                        No diagram provided for this problem.
                      </div>
                    )}
                    </div>
                    <button
                      onClick={() => handleTryProblem(problem.problem)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 transition-colors font-medium whitespace-nowrap flex-shrink-0"
                    >
                      Try This Problem
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-gray-200">
              <div className="flex items-center gap-4">
                <p className="text-sm text-gray-600">
                  {problems.length} problem{problems.length !== 1 ? 's' : ''} generated
                </p>
                {onGenerateMore && onProblemCountChange && (
                  <div className="flex items-center gap-2">
                    <label className="text-sm text-gray-600">Count:</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={problemCount}
                      onChange={(e) => {
                        const count = Math.min(Math.max(parseInt(e.target.value) || 3, 1), 10);
                        onProblemCountChange(count);
                      }}
                      className="w-16 px-2 py-1 border border-gray-300 rounded-lg text-sm"
                      disabled={generating}
                    />
                  </div>
                )}
              </div>
              <div className="flex gap-3">
                {onGenerateMore && (
                  <button
                    onClick={onGenerateMore}
                    disabled={generating}
                    className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {generating ? 'Generating...' : 'Generate More'}
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

