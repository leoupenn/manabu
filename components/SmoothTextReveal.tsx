'use client'; // eslint-disable-line no-unused-vars

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { gsap } from 'gsap';
import TextWithLaTeX from './TextWithLaTeX';

interface SmoothTextRevealProps {
  text: string;
  isPaused?: boolean;
  audioDuration?: number;
  audioTime?: number; // Current audio playback time for sync
  onRevealProgress?: (progress: number) => void;
  className?: string;
  speedMultiplier?: number; // Speed multiplier for text reveal (0.5x to 2.0x)
}

export default function SmoothTextReveal({
  text,
  isPaused = false,
  audioDuration,
  audioTime,
  onRevealProgress,
  className = '',
  speedMultiplier = 1.0
}: SmoothTextRevealProps) {
  const [revealedLength, setRevealedLength] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const textContainerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const pausedTimeRef = useRef<number>(0);
  const isPausedRef = useRef(isPaused);
  const lastRevealedLengthRef = useRef(0);
  const gsapFadeAnimRef = useRef<ReturnType<typeof gsap.to> | null>(null);
  const previousSpeedMultiplierRef = useRef<number>(speedMultiplier);
  const revealSpeedRef = useRef<number>(0);
  const lastTextRef = useRef<string>('');

  // Calculate reveal speed (characters per second)
  // Use a smoother, more natural reading speed
  // Apply speed multiplier to adjust reveal speed
  // Note: When syncing with audioTime, we use exact progress, not this speed
  const revealSpeed = useMemo(() => {
    let baseSpeed: number;
    if (audioDuration && audioDuration > 0) {
      // When audio is available, calculate base speed from audio duration
      // Don't add multiplier here - we'll sync exactly with audioTime when available
      baseSpeed = text.length / audioDuration;
    } else {
      // Default: ~150 words per minute = ~2.5 words per second
      // Average word length ~5 chars, so ~12.5 chars per second
      // Use slightly faster for more engaging reveal
      baseSpeed = 15;
    }
    // Apply speed multiplier (0.5x to 2.0x) only when not syncing with audio
    return baseSpeed * speedMultiplier;
  }, [text.length, audioDuration, speedMultiplier]);

  // Update ref so animation function always uses current speed
  useEffect(() => {
    revealSpeedRef.current = revealSpeed;
  }, [revealSpeed]);

  // Define startAnimation before it's used in useEffect
  const startAnimation = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    if (startTimeRef.current === null) {
      startTimeRef.current = performance.now();
    }

    const animate = (currentTime: number) => {
      if (isPausedRef.current) {
        animationFrameRef.current = null;
        return;
      }

      if (startTimeRef.current === null) {
        startTimeRef.current = currentTime;
      }

      // Use elapsed time for time-based reveal
      // Use ref to get current speed (not captured closure value)
      const currentSpeed = revealSpeedRef.current;
      const elapsed = (currentTime - startTimeRef.current) / 1000 + pausedTimeRef.current;
      let targetLength = Math.min(
        Math.floor(elapsed * currentSpeed),
        text.length
      );
      
      // Ensure we don't cut in the middle of a word or LaTeX expression
      // Find the nearest safe boundary (word boundary or complete LaTeX expression)
      if (targetLength < text.length) {
        // Check if we're in the middle of a LaTeX expression
        const beforeChar = text[targetLength - 1];
        const afterChar = text[targetLength];
        
        // If we're inside a LaTeX expression, find the end of it
        if (beforeChar === '$' || beforeChar === '\\') {
          // We might be at the start of a LaTeX expression, check if it's complete
          const remainingText = text.substring(targetLength);
          const latexEndMatch = remainingText.match(/^\$\$|^\$|^\\\]|^\\\)/);
          if (!latexEndMatch) {
            // We're inside an incomplete LaTeX expression, find the end
            const latexEnd = remainingText.search(/\$\$|\$|\\\]|\\\)/);
            if (latexEnd !== -1) {
              const matchLength = remainingText.substring(latexEnd).match(/^\$\$/) ? 2 : 1;
              targetLength = targetLength + latexEnd + matchLength;
            }
          }
        } else if (afterChar && afterChar !== ' ' && afterChar !== '\n' && afterChar !== '\t') {
          // We're in the middle of a word, find the next word boundary
          const nextSpace = text.indexOf(' ', targetLength);
          const nextNewline = text.indexOf('\n', targetLength);
          const nextBoundary = Math.min(
            nextSpace !== -1 ? nextSpace : text.length,
            nextNewline !== -1 ? nextNewline : text.length
          );
          // Only extend if it's not too far (within 20 characters)
          if (nextBoundary - targetLength < 20) {
            targetLength = nextBoundary;
          }
        }
      }

      // Update more frequently for smoother animation (every frame if changed)
      if (targetLength !== lastRevealedLengthRef.current) {
        setRevealedLength(targetLength);
        lastRevealedLengthRef.current = targetLength;

        // Call progress callback
        if (onRevealProgress) {
          const progress = text.length > 0 ? targetLength / text.length : 0;
          onRevealProgress(progress);
        }
      }
      
      // Always continue animation frame for smooth updates

      if (targetLength < text.length) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        // Animation complete
        animationFrameRef.current = null;
        setRevealedLength(text.length);
        if (onRevealProgress) {
          onRevealProgress(1);
        }
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);
  }, [text, onRevealProgress]);

  // Update pause ref when prop changes
  useEffect(() => {
    const wasPaused = isPausedRef.current;
    isPausedRef.current = isPaused;

    if (isPaused && !wasPaused) {
      // Just paused - store current time
      if (startTimeRef.current !== null) {
        pausedTimeRef.current += (performance.now() - startTimeRef.current) / 1000;
        startTimeRef.current = null;
      }
      // Pause GSAP animation
      if (gsapFadeAnimRef.current) {
        gsapFadeAnimRef.current.pause();
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    } else if (!isPaused && wasPaused) {
      // Just resumed - restart animation
      startTimeRef.current = performance.now();
      // Resume GSAP animation
      if (gsapFadeAnimRef.current) {
        gsapFadeAnimRef.current.resume();
      }
      if (revealedLength < text.length) {
        startAnimation();
      }
    }
  }, [isPaused, revealedLength, text.length, startAnimation]);

  // Animate text container with smooth fade-in as text reveals
  useEffect(() => {
    if (!textContainerRef.current) return;

    // Kill previous animation
    if (gsapFadeAnimRef.current) {
      gsapFadeAnimRef.current.kill();
    }

    // Animate the text container with a subtle fade effect for smooth appearance
    if (revealedLength > 0 && textContainerRef.current) {
      // Use GSAP for smooth, performant animations
      gsapFadeAnimRef.current = gsap.to(textContainerRef.current, {
        opacity: 1,
        duration: 0.4,
        ease: 'power2.out',
        overwrite: true
      });
    }
  }, [revealedLength]);

  // Adjust animation speed dynamically when multiplier changes
  // Only applies when NOT using audio sync (when audioTime is not provided)
  useEffect(() => {
    // Skip if we're using audio sync - audioTime will handle sync automatically
    if (audioTime !== undefined && audioTime !== null && audioDuration && audioDuration > 0) {
      previousSpeedMultiplierRef.current = speedMultiplier;
      return;
    }
    
    // Only adjust if speed actually changed and we're in the middle of revealing
    if (previousSpeedMultiplierRef.current !== speedMultiplier) {
      if (revealedLength > 0 && 
          revealedLength < text.length && 
          !isPaused && 
          startTimeRef.current !== null) {
        
        // Calculate base speed (without multiplier)
        let baseSpeed: number;
        if (audioDuration && audioDuration > 0) {
          baseSpeed = (text.length / audioDuration) * 1.05;
        } else {
          baseSpeed = 15;
        }
        
        // Calculate new speed with multiplier
        const newSpeed = baseSpeed * speedMultiplier;
        
        // Adjust startTime so that when we calculate elapsed time with the NEW speed,
        // we maintain the same revealedLength (no jump)
        // We want: revealedLength = (now - newStartTime) / 1000 * newSpeed
        // So: newStartTime = now - (revealedLength / newSpeed) * 1000
        const now = performance.now();
        startTimeRef.current = now - (revealedLength / newSpeed) * 1000;
        pausedTimeRef.current = 0;
        
        // The animation function will automatically use the new speed from revealSpeedRef
        // No need to restart, just let it continue with the adjusted startTime
      }
      
      previousSpeedMultiplierRef.current = speedMultiplier;
    }
  }, [speedMultiplier, revealedLength, text.length, isPaused, audioDuration, audioTime]);

  // Reset state when text changes
  useEffect(() => {
    // Only reset if text actually changed
    if (lastTextRef.current !== text) {
      setRevealedLength(0);
      lastRevealedLengthRef.current = 0;
      startTimeRef.current = null;
      pausedTimeRef.current = 0;
      lastTextRef.current = text;

      // Clean up animations
      if (gsapFadeAnimRef.current) {
        gsapFadeAnimRef.current.kill();
        gsapFadeAnimRef.current = null;
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    }
  }, [text]);

  // Sync text reveal with audio time if audioTime is provided
  useEffect(() => {
    // If we have audio timing, sync directly with audio playback
    if (audioTime !== undefined && audioTime !== null && audioDuration && audioDuration > 0 && text.length > 0) {
      // Calculate revealed length based on audio playback position
      // The audioTime already accounts for playback speed (it's the actual position in the audio file)
      // When speed changes, audioTime updates naturally as the audio plays, keeping text in sync
      // Use exact progress without any multipliers to ensure perfect sync with audio
      const progress = Math.min(Math.max(audioTime, 0) / audioDuration, 1);
      let targetLength = Math.floor(progress * text.length);
      
      // Ensure we don't cut in the middle of a word or LaTeX expression
      // Find the nearest safe boundary (word boundary or complete LaTeX expression)
      if (targetLength < text.length) {
        // Check if we're in the middle of a LaTeX expression
        const beforeChar = text[targetLength - 1];
        const afterChar = text[targetLength];
        
        // If we're inside a LaTeX expression, find the end of it
        if (beforeChar === '$' || beforeChar === '\\') {
          // We might be at the start of a LaTeX expression, check if it's complete
          const remainingText = text.substring(targetLength);
          const latexEndMatch = remainingText.match(/^\$\$|^\$|^\\\]|^\\\)/);
          if (!latexEndMatch) {
            // We're inside an incomplete LaTeX expression, find the end
            const latexEnd = remainingText.search(/\$\$|\$|\\\]|\\\)/);
            if (latexEnd !== -1) {
              const matchLength = remainingText.substring(latexEnd).match(/^\$\$/) ? 2 : 1;
              targetLength = targetLength + latexEnd + matchLength;
            }
          }
        } else if (afterChar && afterChar !== ' ' && afterChar !== '\n' && afterChar !== '\t') {
          // We're in the middle of a word, find the next word boundary
          const nextSpace = text.indexOf(' ', targetLength);
          const nextNewline = text.indexOf('\n', targetLength);
          const nextBoundary = Math.min(
            nextSpace !== -1 ? nextSpace : text.length,
            nextNewline !== -1 ? nextNewline : text.length
          );
          // Only extend if it's not too far (within 20 characters)
          if (nextBoundary - targetLength < 20) {
            targetLength = nextBoundary;
          }
        }
      }
      
      // Always update to stay in sync with audio (allow going backwards if audio is paused/seeked)
      // This ensures immediate sync when playback speed changes or audio is seeked
      setRevealedLength(targetLength);
      lastRevealedLengthRef.current = targetLength;
      
      // Update startTime to match current position so if we switch to non-audio mode,
      // the animation continues from the right place at the current speed
      // This also helps maintain sync when speed multiplier changes
      const now = performance.now();
      const currentSpeed = revealSpeedRef.current;
      if (currentSpeed > 0 && targetLength > 0) {
        // Calculate the time offset needed to maintain current position
        startTimeRef.current = now - (targetLength / currentSpeed) * 1000;
        pausedTimeRef.current = 0;
      }
      
      if (onRevealProgress) {
        onRevealProgress(progress);
      }
      
      // Stop internal animation when syncing with audio
      // This ensures we only use audio-based sync, not time-based animation
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      
      return;
    }

    // If not syncing with audio, use internal animation
    if (!isPaused && text.length > 0) {
      // Only start if we don't have audio timing
      if (!animationFrameRef.current && startTimeRef.current === null) {
        startAnimation();
      }
    }
  }, [audioTime, audioDuration, text.length, isPaused, onRevealProgress, startAnimation]);

  // Helper function to check if we're in the middle of a LaTeX expression
  const isInMiddleOfLatex = (text: string, position: number): boolean => {
    if (position <= 0 || position >= text.length) return false;
    
    const before = text.substring(0, position);
    const after = text.substring(position);
    
    // Check for display mode LaTeX ($$...$$) - must check before inline $
    const lastDollarDollar = before.lastIndexOf('$$');
    if (lastDollarDollar !== -1) {
      // Check if there's a closing $$ after position
      const closingDollarDollar = after.indexOf('$$');
      if (closingDollarDollar === -1) {
        return true; // We're in the middle of $$...$$
      }
    }
    
    // Check for display mode LaTeX (\[...\])
    const lastBracket = before.lastIndexOf('\\[');
    if (lastBracket !== -1) {
      const closingBracket = after.indexOf('\\]');
      if (closingBracket === -1) {
        return true; // We're in the middle of \[...\]
      }
    }
    
    // Check for inline LaTeX ($...$) - but ignore if it's part of $$
    // We need to find unclosed single $ signs (not part of $$)
    let unclosedDollar = false;
    let i = before.length - 1;
    while (i >= 0) {
      if (before[i] === '$') {
        // Check if it's part of $$
        if (i > 0 && before[i - 1] === '$') {
          i -= 2; // Skip both $ signs
          continue;
        } else {
          // Found a single $, check if there's a closing one after
          const closingDollar = after.indexOf('$');
          if (closingDollar === -1 || (closingDollar < after.length - 1 && after[closingDollar + 1] === '$')) {
            // No closing $ or next $ is part of $$
            unclosedDollar = true;
          }
          break;
        }
      }
      i--;
    }
    
    if (unclosedDollar) {
      return true;
    }
    
    // Check for \(...\)
    const lastParen = before.lastIndexOf('\\(');
    if (lastParen !== -1) {
      const closingParen = after.indexOf('\\)');
      if (closingParen === -1) {
        return true; // We're in the middle of \(...\)
      }
    }
    
    return false;
  };

  // Render revealed text with LaTeX support and smooth visual effects
  const renderRevealedText = () => {
    if (revealedLength === 0) {
      return (
        <span className="opacity-0 inline-block" style={{ minHeight: '1.5em' }}>
          {text}
        </span>
      );
    }

    if (revealedLength >= text.length) {
      return (
        <TextWithLaTeX 
          text={text} 
          className="text-base opacity-100 transition-opacity duration-300" 
        />
      );
    }

    // Check if we're in the middle of a LaTeX expression
    const inMiddleOfLatex = isInMiddleOfLatex(text, revealedLength);
    
    if (inMiddleOfLatex) {
      // If we're in the middle of LaTeX, find where the LaTeX expression started
      // and show everything up to that point as LaTeX, then show the incomplete part as plain text
      const before = text.substring(0, revealedLength);
      
      // Find the start of the incomplete LaTeX expression (check display mode first)
      let latexStart = -1;
      const lastDollarDollar = before.lastIndexOf('$$');
      const lastBracket = before.lastIndexOf('\\[');
      
      if (lastDollarDollar > lastBracket) {
        latexStart = lastDollarDollar;
      } else if (lastBracket > lastDollarDollar) {
        latexStart = lastBracket;
      } else {
        // Check for inline LaTeX, but make sure it's not part of $$
        const lastParen = before.lastIndexOf('\\(');
        let lastDollar = -1;
        // Find last single $ (not part of $$)
        for (let i = before.length - 1; i >= 0; i--) {
          if (before[i] === '$') {
            if (i > 0 && before[i - 1] === '$') {
              i--; // Skip both $ signs
              continue;
            } else {
              lastDollar = i;
              break;
            }
          }
        }
        latexStart = Math.max(lastDollar, lastParen);
      }
      
      if (latexStart !== -1) {
        // Show everything up to the LaTeX start as LaTeX, then the incomplete part as plain text
        const safeText = text.substring(0, latexStart);
        const incompleteLatex = text.substring(latexStart, revealedLength);
        const remainingText = text.substring(revealedLength);
        
        return (
          <span className="inline">
            <TextWithLaTeX text={safeText} className="text-base inline" />
            <span className="text-base inline opacity-100">{incompleteLatex}</span>
            <span className="opacity-0 inline">{remainingText}</span>
          </span>
        );
      }
    }
    
    // Normal case: not in middle of LaTeX, render normally
    const revealedText = text.substring(0, revealedLength);
    const remainingText = text.substring(revealedLength);

    // Render revealed portion with LaTeX, remaining portion invisible
    // Use inline rendering for smoother updates
    return (
      <span className="inline">
        <TextWithLaTeX text={revealedText} className="text-base inline" />
        <span className="opacity-0 inline">{remainingText}</span>
      </span>
    );
  };

  return (
    <div ref={containerRef} className={className}>
      <div 
        ref={textContainerRef}
        className="whitespace-pre-wrap leading-relaxed"
        style={{
          opacity: revealedLength > 0 ? 1 : 0,
          willChange: 'opacity',
          transform: 'translateZ(0)' // GPU acceleration
        }}
      >
        {renderRevealedText()}
      </div>
    </div>
  );
}

