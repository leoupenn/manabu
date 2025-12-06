'use client';

import { BlockMath, InlineMath } from 'react-katex';
import 'katex/dist/katex.min.css';

interface LaTeXRendererProps {
  latex: string | string[] | undefined;
  displayMode?: boolean;
  className?: string;
}

export default function LaTeXRenderer({ latex, displayMode = true, className = '' }: LaTeXRendererProps) {
  if (!latex) return null;

  const latexArray = Array.isArray(latex) ? latex : [latex];

  return (
    <div className={`latex-container ${className}`}>
      {latexArray.map((expr, index) => {
        if (!expr || expr.trim() === '') return null;
        
        try {
          if (displayMode) {
            return (
              <div key={index} className="my-4 p-4 bg-gray-50 rounded-lg">
                <BlockMath math={expr} />
              </div>
            );
          } else {
            return <InlineMath key={index} math={expr} />;
          }
        } catch (error) {
          console.error('LaTeX rendering error:', error);
          return (
            <div key={index} className="text-red-500 text-sm">
              LaTeX Error: {expr}
            </div>
          );
        }
      })}
    </div>
  );
}

