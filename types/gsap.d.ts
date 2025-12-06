declare module 'gsap' {
  export interface TweenVars {
    opacity?: number;
    duration?: number;
    ease?: string;
    overwrite?: boolean | string;
    [key: string]: any;
  }

  export interface Tween {
    pause(): this;
    resume(): this;
    kill(): void;
  }

  export namespace core {
    export class Tween implements Tween {
      pause(): this;
      resume(): this;
      kill(): void;
    }
  }

  export function to(
    target: any,
    vars: TweenVars
  ): Tween;

  export const gsap: {
    to: typeof to;
  };

  export default gsap;
}

