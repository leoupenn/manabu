/**
 * Parses LLM response text to extract drawing cues with timestamps
 * Format: [@timestamp:type:data] or similar structured format
 */

export interface ParsedCue {
  timestamp: number;
  type: 'stroke' | 'text' | 'diagram' | 'highlight';
  data: {
    path?: Array<{ x: number; y: number }>;
    text?: string;
    position?: { x: number; y: number };
    style?: 'hand-drawn' | 'precise';
    color?: string;
    lineWidth?: number;
    [key: string]: unknown; // Allow additional properties
  };
  originalText: string;
}

export function parseDrawingCues(text: string, audioDuration: number): ParsedCue[] {
  const cues: ParsedCue[] = [];
  
  // Pattern 1: [@time:type:data] format
  const cuePattern = /\[@(\d+(?:\.\d+)?):(\w+):([^\]]+)\]/g;
  let match;
  
  while ((match = cuePattern.exec(text)) !== null) {
    const timestamp = parseFloat(match[1]);
    const type = match[2] as ParsedCue['type'];
    const dataStr = match[3];
    
    try {
      const data = JSON.parse(dataStr);
      cues.push({
        timestamp: Math.min(timestamp, audioDuration),
        type,
        data,
        originalText: match[0]
      });
    } catch {
      // If JSON parse fails, try to extract data manually
      cues.push({
        timestamp: Math.min(timestamp, audioDuration),
        type,
        data: { text: dataStr },
        originalText: match[0]
      });
    }
  }
  
  // Pattern 2: Auto-generate cues from step markers if no explicit cues found
  if (cues.length === 0) {
    const stepPattern = /Step \d+:/gi;
    let stepMatch;
    let stepIndex = 0;
    
    while ((stepMatch = stepPattern.exec(text)) !== null) {
      const position = stepMatch.index;
      const relativeTime = (position / text.length) * audioDuration;
      
      cues.push({
        timestamp: relativeTime,
        type: 'highlight',
        data: {
          text: `Step ${stepIndex + 1}`,
          position: { x: 50, y: 50 + stepIndex * 30 }
        },
        originalText: stepMatch[0]
      });
      stepIndex++;
    }
  }
  
  // Sort by timestamp
  cues.sort((a, b) => a.timestamp - b.timestamp);
  
  return cues;
}

export function removeCueMarkers(text: string): string {
  // Remove cue markers from text for display
  return text.replace(/\[@\d+(?:\.\d+)?:\w+:[^\]]+\]/g, '').trim();
}

