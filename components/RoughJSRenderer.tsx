'use client';

import { useEffect, useRef } from 'react';
import rough from 'roughjs';
import { RoughJSOutput, RoughJSShape } from '@/services/claudeService';

interface RoughJSRendererProps {
  data: RoughJSOutput;
  className?: string;
}

export default function RoughJSRenderer({ data, className = '' }: RoughJSRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    console.log('[RoughJSRenderer] ===== RENDERING DIAGRAM =====');
    console.log('[RoughJSRenderer] Data validation:', {
      hasData: !!data,
      hasShapes: !!data?.shapes,
      shapesIsArray: Array.isArray(data?.shapes),
      shapesCount: data?.shapes?.length || 0,
      canvasWidth: data?.canvasWidth,
      canvasHeight: data?.canvasHeight
    });
    
    if (!canvasRef.current) {
      console.error('[RoughJSRenderer] ❌ Canvas ref not available');
      return;
    }
    
    if (!data) {
      console.error('[RoughJSRenderer] ❌ No data provided');
      return;
    }
    
    if (!data.shapes) {
      console.error('[RoughJSRenderer] ❌ Data missing shapes property');
      return;
    }
    
    if (!Array.isArray(data.shapes)) {
      console.error('[RoughJSRenderer] ❌ Shapes is not an array:', typeof data.shapes);
      return;
    }
    
    if (data.shapes.length === 0) {
      console.warn('[RoughJSRenderer] ⚠️ Shapes array is empty');
      return;
    }
    
    console.log('[RoughJSRenderer] ✅ Data validated, proceeding with render');

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const width = data.canvasWidth || 800;
    const height = data.canvasHeight || 600;
    canvas.width = width;
    canvas.height = height;

    // Initialize Rough.js
    const generator = rough.canvas(canvas);

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Render each shape
    let renderedCount = 0;
    let errorCount = 0;
    
    data.shapes.forEach((shape: RoughJSShape, index: number) => {
      const options = {
        stroke: shape.options?.stroke || '#3b82f6',
        strokeWidth: shape.options?.strokeWidth || 2,
        fill: shape.options?.fill,
        roughness: shape.options?.roughness || 1.5,
        bowing: shape.options?.bowing || 2,
        ...shape.options
      };

      try {
        switch (shape.type) {
          case 'line':
            if (shape.path && shape.path.length >= 2) {
              const start = shape.path[0];
              const end = shape.path[shape.path.length - 1];
              generator.line(start.x, start.y, end.x, end.y, options);
              renderedCount++;
            } else {
              console.warn(`[RoughJSRenderer] Line shape ${index} invalid: path needs at least 2 points`);
              errorCount++;
            }
            break;

          case 'circle':
            if (shape.x !== undefined && shape.y !== undefined && shape.radius) {
              generator.circle(shape.x, shape.y, shape.radius * 2, options);
              renderedCount++;
            } else {
              console.warn(`[RoughJSRenderer] Circle shape ${index} invalid: missing x, y, or radius`);
              errorCount++;
            }
            break;

          case 'rectangle':
            if (shape.x !== undefined && shape.y !== undefined && shape.width && shape.height) {
              generator.rectangle(shape.x, shape.y, shape.width, shape.height, options);
              renderedCount++;
            } else {
              console.warn(`[RoughJSRenderer] Rectangle shape ${index} invalid: missing dimensions`);
              errorCount++;
            }
            break;

          case 'ellipse':
            if (shape.x !== undefined && shape.y !== undefined && shape.width && shape.height) {
              generator.ellipse(
                shape.x + shape.width / 2,
                shape.y + shape.height / 2,
                shape.width,
                shape.height,
                options
              );
              renderedCount++;
            } else {
              console.warn(`[RoughJSRenderer] Ellipse shape ${index} invalid: missing dimensions`);
              errorCount++;
            }
            break;

          case 'path':
            if (shape.path && shape.path.length > 0) {
              // Convert path points to SVG path string
              let pathString = `M ${shape.path[0].x} ${shape.path[0].y}`;
              for (let i = 1; i < shape.path.length; i++) {
                pathString += ` L ${shape.path[i].x} ${shape.path[i].y}`;
              }
              generator.path(pathString, options);
              renderedCount++;
            } else {
              console.warn(`[RoughJSRenderer] Path shape ${index} invalid: path is empty`);
              errorCount++;
            }
            break;

          case 'arc':
            if (shape.x !== undefined && shape.y !== undefined && shape.radius && 
                shape.startAngle !== undefined && shape.endAngle !== undefined) {
              generator.arc(
                shape.x,
                shape.y,
                shape.radius * 2,
                shape.radius * 2,
                shape.startAngle,
                shape.endAngle,
                false,
                options
              );
              renderedCount++;
            } else {
              console.warn(`[RoughJSRenderer] Arc shape ${index} invalid: missing required fields`);
              errorCount++;
            }
            break;

          default:
            console.warn(`[RoughJSRenderer] Unknown shape type "${shape.type}" at index ${index}`);
            errorCount++;
        }
      } catch (error) {
        console.error(`[RoughJSRenderer] Error rendering ${shape.type} at index ${index}:`, error);
        errorCount++;
      }
    });
    
    console.log('[RoughJSRenderer] ===== RENDER COMPLETE =====');
    console.log(`[RoughJSRenderer] ✅ Successfully rendered: ${renderedCount} shapes`);
    if (errorCount > 0) {
      console.warn(`[RoughJSRenderer] ⚠️ Failed to render: ${errorCount} shapes`);
    }
  }, [data]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <canvas
        ref={canvasRef}
        className="w-full h-auto border border-gray-200 rounded-lg"
        style={{ maxWidth: '100%' }}
      />
    </div>
  );
}

