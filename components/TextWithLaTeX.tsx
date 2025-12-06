'use client';

import { InlineMath, BlockMath } from 'react-katex';
import 'katex/dist/katex.min.css';

interface TextWithLaTeXProps {
  text: string;
  className?: string;
}

export default function TextWithLaTeX({ text, className = '' }: TextWithLaTeXProps) {
  if (!text) {
    return <span className={className}></span>;
  }

  // Split text by LaTeX expressions and render them inline
  const parts: Array<{ type: 'text' | 'latex' | 'incomplete-latex'; content: string; display: boolean }> = [];
  
  // Comprehensive LaTeX pattern that handles:
  // 1. $$...$$ (display mode, can span multiple lines) - match first
  // 2. \[...\] (display mode, can span multiple lines)
  // 3. $...$ (inline mode, single $ delimiters) - match after $$ to avoid conflicts
  // 4. \(...\) (inline mode, escaped parentheses)
  // Match display mode first, then inline, to avoid conflicts
  const displayPattern = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g;
  // For inline pattern: $...$ or \(...\)
  // Match \( followed by any characters (including newlines) until \)
  const inlinePattern = /(\$[^\$\n]+?\$|\\\([\s\S]*?\\\))/g;
  
  // Find all LaTeX matches - display mode first, then inline
  const latexMatches: Array<{ start: number; end: number; content: string; display: boolean }> = [];
  const usedRanges: Array<{ start: number; end: number }> = [];
  let match;
  
  // First, find all display mode LaTeX
  displayPattern.lastIndex = 0;
  while ((match = displayPattern.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    
    latexMatches.push({
      start,
      end,
      content: match[0],
      display: true
    });
    
    usedRanges.push({ start, end });
  }
  
  // Then find inline LaTeX, but skip if it overlaps with display mode
  inlinePattern.lastIndex = 0;
  while ((match = inlinePattern.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    
    // Check if this overlaps with any display mode match
    const overlaps = usedRanges.some(range => 
      (start >= range.start && start < range.end) || 
      (end > range.start && end <= range.end) ||
      (start <= range.start && end >= range.end)
    );
    
    if (!overlaps) {
      latexMatches.push({
        start,
        end,
        content: match[0],
        display: false
      });
      usedRanges.push({ start, end });
    }
  }
  
  // Sort matches by position
  latexMatches.sort((a, b) => a.start - b.start);
  
  // Remove overlapping matches (keep display mode over inline if they overlap)
  const filteredMatches: typeof latexMatches = [];
  for (let i = 0; i < latexMatches.length; i++) {
    const current = latexMatches[i];
    let overlaps = false;
    
    // Check if this overlaps with any already added match
    for (const added of filteredMatches) {
      if (current.start < added.end && current.end > added.start) {
        overlaps = true;
        // If current is display mode and added is not, replace it
        if (current.display && !added.display) {
          const index = filteredMatches.indexOf(added);
          filteredMatches[index] = current;
        }
        break;
      }
    }
    
    if (!overlaps) {
      filteredMatches.push(current);
    }
  }
  
  // Re-sort after filtering
  filteredMatches.sort((a, b) => a.start - b.start);
  
  // Check for incomplete LaTeX at the end (for progressive reveal)
  let lastIndex = 0;
  let hasIncomplete = false;
  let incompleteStart = -1;
  
  // Check if text ends with an opening LaTeX delimiter without closing
  const incompletePatterns = [
    { pattern: /\$\$[\s\S]*$/, isDisplay: true },
    { pattern: /\\\[[\s\S]*$/, isDisplay: true },
    { pattern: /\$[^\$]*$/, isDisplay: false },
    { pattern: /\\\([^)]*$/, isDisplay: false }
  ];
  
  for (const { pattern, isDisplay } of incompletePatterns) {
    const incompleteMatch = text.match(pattern);
    if (incompleteMatch && incompleteMatch.index !== undefined) {
      const lastMatch = filteredMatches[filteredMatches.length - 1];
      if (!lastMatch || incompleteMatch.index >= lastMatch.end) {
        hasIncomplete = true;
        incompleteStart = incompleteMatch.index;
        break;
      }
    }
  }
  
  // Build parts array
  for (const latexMatch of filteredMatches) {
    // Add text before LaTeX
    if (latexMatch.start > lastIndex) {
      parts.push({
        type: 'text',
        content: text.substring(lastIndex, latexMatch.start),
        display: false
      });
    }
    
    // Extract LaTeX content (remove delimiters)
    let latexContent = latexMatch.content;
    if (latexContent.startsWith('$$')) {
      latexContent = latexContent.slice(2, -2);
    } else if (latexContent.startsWith('\\[')) {
      latexContent = latexContent.slice(2, -2);
    } else if (latexContent.startsWith('$')) {
      latexContent = latexContent.slice(1, -1);
    } else if (latexContent.startsWith('\\(')) {
      latexContent = latexContent.slice(2, -2);
    }
    
    parts.push({
      type: 'latex',
      content: latexContent.trim(),
      display: latexMatch.display
    });
    
    lastIndex = latexMatch.end;
  }
  
  // Handle incomplete LaTeX at the end (for progressive text reveal)
  if (hasIncomplete && incompleteStart >= lastIndex) {
    // Add text before incomplete LaTeX
    if (incompleteStart > lastIndex) {
      parts.push({
        type: 'text',
        content: text.substring(lastIndex, incompleteStart),
        display: false
      });
    }
    
    // Add incomplete LaTeX as raw text (will be rendered when complete)
    parts.push({
      type: 'incomplete-latex',
      content: text.substring(incompleteStart),
      display: false
    });
  } else if (lastIndex < text.length) {
    // Add remaining text
    parts.push({
      type: 'text',
      content: text.substring(lastIndex),
      display: false
    });
  }
  
  // If no parts were created, just return the text
  if (parts.length === 0) {
    return <span className={className}>{text}</span>;
  }
  
  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (part.type === 'text') {
          return <span key={index}>{part.content}</span>;
        } else if (part.type === 'incomplete-latex') {
          // Show incomplete LaTeX as raw text until it's complete
          return <span key={index}>{part.content}</span>;
        } else {
          // Complete LaTeX - try to render it
          // Validate LaTeX content before rendering
          const latexContent = part.content.trim();
          
          if (!latexContent) {
            // Empty LaTeX, skip it
            return null;
          }
          
          try {
            if (part.display) {
              return (
                <span key={index} className="block my-2">
                  <BlockMath math={latexContent} />
                </span>
              );
            } else {
              return <InlineMath key={index} math={latexContent} />;
            }
          } catch (error) {
            console.error('LaTeX rendering error:', error);
            console.error('Failed LaTeX content:', latexContent);
            // If rendering fails, show the original delimited text
            const delimiter = part.display ? '$$' : '$';
            return (
              <span key={index} className="inline">
                {delimiter}{latexContent}{delimiter}
              </span>
            );
          }
        }
      })}
    </span>
  );
}

