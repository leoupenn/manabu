declare module 'roughjs' {
  export interface RoughOptions {
    maxRandomnessOffset?: number;
    roughness?: number;
    bowing?: number;
    stroke?: string;
    strokeWidth?: number;
    fill?: string;
    fillStyle?: string;
    fillWeight?: number;
    hachureAngle?: number;
    hachureGap?: number;
    curveStepCount?: number;
    curveFitting?: number;
    lineDash?: number[];
    lineDashOffset?: number;
    fillLineDash?: number[];
    fillLineDashOffset?: number;
    disableMultiStroke?: boolean;
    disableMultiStrokeFill?: boolean;
    simplification?: number;
  }

  export interface RoughGenerator {
    line(x1: number, y1: number, x2: number, y2: number, options?: RoughOptions): any;
    rectangle(x: number, y: number, width: number, height: number, options?: RoughOptions): any;
    ellipse(x: number, y: number, width: number, height: number, options?: RoughOptions): any;
    circle(x: number, y: number, diameter: number, options?: RoughOptions): any;
    arc(x: number, y: number, width: number, height: number, start: number, stop: number, closed?: boolean, options?: RoughOptions): any;
    path(path: string, options?: RoughOptions): any;
  }

  export interface RoughCanvas {
    line(x1: number, y1: number, x2: number, y2: number, options?: RoughOptions): void;
    rectangle(x: number, y: number, width: number, height: number, options?: RoughOptions): void;
    ellipse(x: number, y: number, width: number, height: number, options?: RoughOptions): void;
    circle(x: number, y: number, diameter: number, options?: RoughOptions): void;
    arc(x: number, y: number, width: number, height: number, start: number, stop: number, closed?: boolean, options?: RoughOptions): void;
    path(path: string, options?: RoughOptions): void;
  }

  export function generator(svg?: SVGSVGElement, config?: RoughOptions): RoughGenerator;
  export function canvas(canvas: HTMLCanvasElement, config?: RoughOptions): RoughCanvas;
  
  const rough: {
    generator: typeof generator;
    canvas: typeof canvas;
  };
  
  export default rough;
}

