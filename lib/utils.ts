export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function extractLatex(text: string): string[] {
  // Extract LaTeX expressions from text (both $...$ and \[...\] formats)
  const patterns = [
    /\$([^$]+)\$/g,
    /\\\[([^\]]+)\\\]/g,
    /\\\(([^)]+)\\\)/g
  ];
  
  const matches: string[] = [];
  patterns.forEach(pattern => {
    const found = text.match(pattern);
    if (found) {
      found.forEach(match => {
        // Remove delimiters
        const cleaned = match.replace(/^\$|\$$|\\\[|\\\]|\\\(|\\\)/g, '');
        matches.push(cleaned);
      });
    }
  });
  
  return matches;
}

export function formatExplanation(text: string): { text: string; latex: string[] } {
  const latex = extractLatex(text);
  // Remove LaTeX delimiters from text for display
  const cleanText = text
    .replace(/\$([^$]+)\$/g, '[LaTeX]')
    .replace(/\\\[([^\]]+)\\\]/g, '[LaTeX]')
    .replace(/\\\(([^)]+)\\\)/g, '[LaTeX]');
  
  return { text: cleanText, latex };
}

