'use client';

import { useEffect, useRef, useState } from 'react';
import rough from 'roughjs';
import { gsap } from 'gsap';

export interface DrawingCue {
  timestamp: number; // Time in seconds from start of explanation
  type: 'stroke' | 'text' | 'diagram' | 'highlight';
  data: {
    path?: Array<{ x: number; y: number }>;
    text?: string;
    position?: { x: number; y: number };
    style?: 'hand-drawn' | 'precise';
    color?: string;
    lineWidth?: number;
  };
}

interface AnimatedDrawingProps {
  cues: DrawingCue[];
  containerRef: React.RefObject<HTMLDivElement>;
  isPlaying: boolean;
  currentTime: number; // Current playback time in seconds
  onCueComplete?: (cue: DrawingCue) => void;
}

export default function AnimatedDrawing({
  cues,
  containerRef,
  isPlaying,
  currentTime,
  onCueComplete
}: AnimatedDrawingProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roughGeneratorRef = useRef<ReturnType<typeof rough.canvas> | null>(null);
  const drawnCuesRef = useRef<Set<number>>(new Set());
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Initialize Rough.js
    roughGeneratorRef.current = rough.canvas(canvas);
    setIsInitialized(true);

    // Set canvas size
    const updateCanvasSize = () => {
      if (containerRef.current) {
        canvas.width = containerRef.current.offsetWidth;
        canvas.height = containerRef.current.offsetHeight;
      }
    };

    updateCanvasSize();
    window.addEventListener('resize', updateCanvasSize);
    return () => window.removeEventListener('resize', updateCanvasSize);
  }, [containerRef]);

  useEffect(() => {
    if (!isInitialized || !canvasRef.current || !roughGeneratorRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear and redraw all cues that should be visible at currentTime
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Store generator reference to satisfy TypeScript (we already checked it's not null)
    const generator = roughGeneratorRef.current;
    if (!generator) return;

    cues.forEach((cue, index) => {
      if (currentTime >= cue.timestamp && !drawnCuesRef.current.has(index)) {
        // Draw this cue
        drawCue(cue, ctx, generator);
        drawnCuesRef.current.add(index);
        
        if (onCueComplete) {
          onCueComplete(cue);
        }
      } else if (currentTime >= cue.timestamp) {
        // Already drawn, just redraw it
        drawCue(cue, ctx, generator);
      }
    });
  }, [currentTime, cues, isInitialized, onCueComplete]);

  const drawCue = (cue: DrawingCue, ctx: CanvasRenderingContext2D, generator: ReturnType<typeof rough.canvas>) => {
    const style = cue.data.style || 'hand-drawn';
    const color = cue.data.color || '#3b82f6';
    const lineWidth = cue.data.lineWidth || 2;

    if (cue.type === 'stroke' && cue.data.path && cue.data.path.length > 0) {
      const strokePath = cue.data.path;
      if (style === 'hand-drawn') {
        // Use Rough.js for hand-drawn style
        for (let i = 0; i < strokePath.length - 1; i++) {
          const start = strokePath[i];
          const end = strokePath[i + 1];
          
          generator.line(
            start.x, start.y,
            end.x, end.y,
            {
              stroke: color,
              strokeWidth: lineWidth,
              roughness: 1.5,
              bowing: 2
            }
          );
        }
      } else {
        // Precise drawing
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(strokePath[0].x, strokePath[0].y);
        for (let i = 1; i < strokePath.length; i++) {
          ctx.lineTo(strokePath[i].x, strokePath[i].y);
        }
        ctx.stroke();
      }
    } else if (cue.type === 'text' && cue.data.text && cue.data.position) {
      ctx.fillStyle = color;
      ctx.font = '16px Arial';
      ctx.fillText(cue.data.text, cue.data.position.x, cue.data.position.y);
    } else if (cue.type === 'highlight' && cue.data.path) {
      // Draw highlight effect
      ctx.fillStyle = 'rgba(251, 191, 36, 0.3)';
      ctx.beginPath();
      const highlightPath = cue.data.path;
      ctx.moveTo(highlightPath[0].x, highlightPath[0].y);
      for (let i = 1; i < highlightPath.length; i++) {
        ctx.lineTo(highlightPath[i].x, highlightPath[i].y);
      }
      ctx.closePath();
      ctx.fill();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      className="absolute top-0 left-0 pointer-events-none"
      style={{ zIndex: 10 }}
    />
  );
}

