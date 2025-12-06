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
    console.log('[RoughJSRenderer] Rendering diagram, data:', {
      hasData: !!data,
      hasShapes: !!data?.shapes,
      shapesCount: data?.shapes?.length || 0,
      canvasWidth: data?.canvasWidth,
      canvasHeight: data?.canvasHeight
    });
    
    if (!canvasRef.current) {
      console.warn('[RoughJSRenderer] Canvas ref not available');
      return;
    }
    
    if (!data || !data.shapes || !Array.isArray(data.shapes) || data.shapes.length === 0) {
      console.warn('[RoughJSRenderer] No shapes to render');
      return;
    }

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
    data.shapes.forEach((shape: RoughJSShape) => {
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
            }
            break;

          case 'circle':
            if (shape.x !== undefined && shape.y !== undefined && shape.radius) {
              generator.circle(shape.x, shape.y, shape.radius * 2, options);
            }
            break;

          case 'rectangle':
            if (shape.x !== undefined && shape.y !== undefined && shape.width && shape.height) {
              generator.rectangle(shape.x, shape.y, shape.width, shape.height, options);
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
            }
            break;

          default:
            console.warn(`Unknown shape type: ${shape.type}`);
        }
      } catch (error) {
        console.error(`Error rendering ${shape.type}:`, error);
      }
    });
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

