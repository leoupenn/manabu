'use client';

import { useState, useEffect, useRef } from 'react';
import LaTeXRenderer from './LaTeXRenderer';
import SmoothTextReveal from './SmoothTextReveal';

interface ExplanationViewerProps {
  explanation: string;
  latex?: string | string[];
  step?: number;
  onAnnotation?: (regions: Array<{ path: Array<{ x: number; y: number }>, imageData: string }>) => void;
  isPaused?: boolean;
  onPauseToggle?: () => void;
  onResumeWithoutSubmit?: () => void;
  onRevealAll?: () => void;
  audioDuration?: number;
  audioTime?: number;
  speedMultiplier?: number;
}

interface DrawingPath {
  points: Array<{ x: number; y: number }>;
  id: string;
}

export default function ExplanationViewer({ 
  explanation, 
  latex, 
  step,
  onAnnotation,
  isPaused: externalIsPaused,
  onPauseToggle: externalOnPauseToggle,
  onResumeWithoutSubmit: externalOnResumeWithoutSubmit,
  onRevealAll,
  audioDuration,
  audioTime,
  speedMultiplier = 1.0
}: ExplanationViewerProps) {
  const [internalIsPaused, setInternalIsPaused] = useState(false);
  const isPaused = externalIsPaused !== undefined ? externalIsPaused : internalIsPaused;
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawings, setDrawings] = useState<DrawingPath[]>([]);
  const [currentPath, setCurrentPath] = useState<Array<{ x: number; y: number }>>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Hotkey handler for pause (Space) and reveal all (Left Shift + Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Left Shift + Enter to reveal all
      if (e.key === 'Enter' && e.shiftKey &&
          ((e.target as HTMLElement)?.tagName !== 'INPUT' && (e.target as HTMLElement)?.tagName !== 'TEXTAREA')) {
        // Check if it's left shift using code property (most reliable) or location
        const isLeftShift = (e as any).code === 'ShiftLeft' || 
                           e.location === KeyboardEvent.DOM_KEY_LOCATION_LEFT;
        
        if (isLeftShift) {
          e.preventDefault();
          if (onRevealAll) {
            onRevealAll();
          }
        }
      }
      // Space key to toggle pause
      if (e.key === ' ' && 
          ((e.target as HTMLElement)?.tagName !== 'INPUT' && (e.target as HTMLElement)?.tagName !== 'TEXTAREA')) {
        e.preventDefault();
        if (externalOnPauseToggle) {
          externalOnPauseToggle();
        } else {
          setInternalIsPaused(prev => !prev);
        }
      }
      // Escape to cancel/resume without submitting
      if (e.key === 'Escape' && isPaused) {
        if (externalOnResumeWithoutSubmit) {
          externalOnResumeWithoutSubmit();
        } else {
          setInternalIsPaused(false);
        }
        setDrawings([]);
        setCurrentPath([]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPaused, externalOnPauseToggle, externalOnResumeWithoutSubmit, onRevealAll]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size to match container
    if (containerRef.current) {
      canvas.width = containerRef.current.offsetWidth;
      canvas.height = containerRef.current.offsetHeight;
    }

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (isPaused) {
      // Draw all freeform paths
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      drawings.forEach(drawing => {
        if (drawing.points.length < 2) return;
        
        ctx.beginPath();
        ctx.moveTo(drawing.points[0].x, drawing.points[0].y);
        for (let i = 1; i < drawing.points.length; i++) {
          ctx.lineTo(drawing.points[i].x, drawing.points[i].y);
        }
        ctx.stroke();
      });

      // Draw current path being drawn
      if (currentPath.length > 0) {
        ctx.strokeStyle = '#f87171';
        ctx.beginPath();
        ctx.moveTo(currentPath[0].x, currentPath[0].y);
        for (let i = 1; i < currentPath.length; i++) {
          ctx.lineTo(currentPath[i].x, currentPath[i].y);
        }
        ctx.stroke();
      }
    }
  }, [drawings, currentPath, isPaused]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isPaused || !containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setCurrentPath([{ x, y }]);
    setIsDrawing(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPaused || !isDrawing || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setCurrentPath(prev => [...prev, { x, y }]);
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!isPaused || !isDrawing) return;

    if (currentPath.length > 5) { // Minimum points for a valid drawing
      const newDrawing: DrawingPath = {
        points: [...currentPath],
        id: Date.now().toString()
      };
      setDrawings(prev => [...prev, newDrawing]);
    }

    setCurrentPath([]);
    setIsDrawing(false);
  };

  const handleConfirm = async () => {
    if (drawings.length === 0) {
      alert('Please draw at least one region to highlight what you don\'t understand.');
      return;
    }

    if (!contentRef.current || !containerRef.current) return;

    try {
      // Capture the content area as an image
      const html2canvas = (await import('html2canvas')).default;
      const contentElement = contentRef.current;
      
      // Get the bounding box of all drawings to crop the image
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      drawings.forEach(drawing => {
        drawing.points.forEach(point => {
          minX = Math.min(minX, point.x);
          minY = Math.min(minY, point.y);
          maxX = Math.max(maxX, point.x);
          maxY = Math.max(maxY, point.y);
        });
      });

      // Add padding
      const padding = 20;
      minX = Math.max(0, minX - padding);
      minY = Math.max(0, minY - padding);
      maxX = Math.min(contentElement.offsetWidth, maxX + padding);
      maxY = Math.min(contentElement.offsetHeight, maxY + padding);

      // Capture the full content
      const canvas = await html2canvas(contentElement, {
        backgroundColor: '#ffffff',
        scale: 2
      });

      // Extract regions for each drawing
      const regions = drawings.map(drawing => {
        // Get bounding box of this drawing
        let dMinX = Infinity, dMinY = Infinity, dMaxX = -Infinity, dMaxY = -Infinity;
        drawing.points.forEach(point => {
          dMinX = Math.min(dMinX, point.x);
          dMinY = Math.min(dMinY, point.y);
          dMaxX = Math.max(dMaxX, point.x);
          dMaxY = Math.max(dMaxY, point.y);
        });

        // Crop the canvas to this region
        const regionCanvas = document.createElement('canvas');
        regionCanvas.width = dMaxX - dMinX + padding * 2;
        regionCanvas.height = dMaxY - dMinY + padding * 2;
        const regionCtx = regionCanvas.getContext('2d');
        
        if (regionCtx) {
          regionCtx.drawImage(
            canvas,
            dMinX - padding, dMinY - padding, regionCanvas.width, regionCanvas.height,
            0, 0, regionCanvas.width, regionCanvas.height
          );
        }

        return {
          path: drawing.points,
          imageData: regionCanvas.toDataURL('image/png')
        };
      });

      if (regions.length === 0) {
        alert('Please draw at least one region to clarify.');
        return;
      }

      if (onAnnotation) {
        onAnnotation(regions);
      }

      // Reset after sending
      if (externalIsPaused === undefined) {
        // Only reset internal pause state if we're managing it internally
        setInternalIsPaused(false);
      } else if (externalOnResumeWithoutSubmit) {
        // If external pause control, use the resume callback
        externalOnResumeWithoutSubmit();
      }
      setDrawings([]);
      setCurrentPath([]);
    } catch (error) {
      console.error('Error capturing annotation:', error);
      alert('Failed to capture annotation. Please try again.');
    }
  };

  const handlePause = () => {
    if (externalOnPauseToggle) {
      externalOnPauseToggle();
    } else {
      setInternalIsPaused(prev => !prev);
    }
    if (!isPaused) {
      // Starting pause mode - clear any existing drawings
      setDrawings([]);
      setCurrentPath([]);
    }
  };

  return (
    <div className="relative w-full">
      {/* Pause/Confirm Controls */}
      <div className="mb-2 flex items-center gap-2 justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={handlePause}
            className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
              isPaused
                ? 'bg-yellow-500 hover:bg-yellow-600 text-white'
                : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
            }`}
          >
            {isPaused ? '⏸ Paused' : '▶ Resume'}
          </button>
          {isPaused && (
            <>
              <button
                onClick={handleConfirm}
                className="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg font-semibold transition-colors"
              >
                ✓ Confirm Selection
              </button>
              <button
                onClick={() => {
                  setDrawings([]);
                  setCurrentPath([]);
                }}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold transition-colors"
              >
                ✕ Clear
              </button>
              <span className="text-sm text-gray-600 ml-2">
                Press Space to pause • Draw to highlight • Press Escape to cancel
              </span>
            </>
          )}
        </div>
        {onRevealAll && (
          <button
            onClick={onRevealAll}
            className="px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-lg font-semibold transition-colors"
            title="Reveal entire solution (Left Shift + Enter)"
          >
            ⚡ Reveal All
          </button>
        )}
      </div>

      <div
        ref={containerRef}
        className={`relative p-6 bg-white rounded-lg shadow-lg min-h-[300px] ${
          isPaused ? 'cursor-crosshair' : ''
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          if (isDrawing) {
            setIsDrawing(false);
            if (currentPath.length > 5) {
              const newDrawing: DrawingPath = {
                points: [...currentPath],
                id: Date.now().toString()
              };
              setDrawings(prev => [...prev, newDrawing]);
            }
            setCurrentPath([]);
          }
        }}
      >
        {isPaused && (
          <div className="absolute top-2 right-2 bg-yellow-100 border-2 border-yellow-400 rounded px-3 py-1 text-sm font-semibold text-yellow-800 z-20">
            Drawing Mode Active
          </div>
        )}

        {step && (
          <div className="mb-4 text-sm font-semibold text-blue-600 animate-pulse">
            Writing step {step}...
          </div>
        )}
        
        <div ref={contentRef} className="prose max-w-none">
          <div className="text-black leading-relaxed">
            <SmoothTextReveal
              text={explanation}
              isPaused={isPaused}
              audioDuration={audioDuration}
              audioTime={audioTime}
              speedMultiplier={speedMultiplier}
              className="text-base"
            />
          </div>
        </div>

        {/* Additional LaTeX from props (for separate diagrams) */}
        {/* Only render if latex is provided and it's NOT already in the explanation text */}
        {latex && latex.length > 0 && (() => {
          // Check if the LaTeX is already in the explanation text
          const latexArray = Array.isArray(latex) ? latex : [latex];
          const latexInExplanation = latexArray.some(l => {
            if (!l) return false;
            // Check if this LaTeX string appears in the explanation
            // Remove delimiters for comparison
            const latexContent = l.replace(/^\$\$?|^\\(\[|\(|\)|\])|\$\$?$|\\(\[|\(|\)|\])$/g, '').trim();
            return explanation.includes(latexContent) || explanation.includes(l);
          });
          
          // Only render if it's truly additional LaTeX (not already in explanation)
          if (!latexInExplanation) {
            return (
              <div className="mt-4">
                <LaTeXRenderer latex={latex} />
              </div>
            );
          }
          return null;
        })()}

        <canvas
          ref={canvasRef}
          className={`absolute top-0 left-0 ${isPaused ? 'pointer-events-auto' : 'pointer-events-none'}`}
          style={{ zIndex: 10 }}
        />
      </div>

      {!isPaused && (
        <div className="mt-2 text-xs text-gray-500">
          Tip: Press Space to pause and draw regions you want clarified
        </div>
      )}
    </div>
  );
}
