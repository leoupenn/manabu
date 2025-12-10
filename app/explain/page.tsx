  'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import VoiceControls from '@/components/VoiceControls';
import ExplanationViewer from '@/components/ExplanationViewer';
import AnimatedDrawing, { DrawingCue } from '@/components/AnimatedDrawing';
import RoughJSRenderer from '@/components/RoughJSRenderer';
import SmoothTextReveal from '@/components/SmoothTextReveal';
import { RoughJSOutput } from '@/services/claudeService';
import { WebSocketClient } from '@/lib/websocket-client';
import { getCurrentUser, User } from '@/lib/auth';
import { createHistorySession, saveHistoryPage, updateHistorySessionTitle } from '@/lib/history';
import { getUserPreferences, UserPreferences } from '@/lib/preferences';
import QRCodeGenerator from '@/components/QRCodeGenerator';

interface NotebookPage {
  id: string;
  explanation: string;
  latex?: string | string[];
  step?: number;
  roughJSData?: RoughJSOutput;
  diagramImageUrl?: string;  // For DALL-E generated images
  drawingCues?: DrawingCue[];
  question?: string; // The question that led to this page
  timestamp: number;
  audioDuration?: number; // Store audio duration for smooth reveal
}

export default function ExplainPage() {
  const router = useRouter();
  const [isConnected, setIsConnected] = useState(false);
  const [pages, setPages] = useState<NotebookPage[]>([]);
  const [currentPageIndex, setCurrentPageIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [drawingCues, setDrawingCues] = useState<DrawingCue[]>([]);
  const [audioTime, setAudioTime] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0); // 0.5x to 2.0x
  const playbackSpeedRef = useRef<number>(1.0); // Ref to track playback speed for useEffect
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null); // Ref to track user for history saving
  const pagesRef = useRef<NotebookPage[]>([]); // Ref to track pages for useEffect
  const [preferences, setPreferences] = useState<UserPreferences>({ audioEnabled: true });
  const preferencesRef = useRef<UserPreferences>({ audioEnabled: true });
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const currentSessionIdRef = useRef<number | null>(null);
  const [websocketSessionId, setWebsocketSessionId] = useState<string | null>(null);
  const websocketSessionIdRef = useRef<string | null>(null);
  const [uploadToken, setUploadToken] = useState<string | null>(null);
  const uploadTokenRef = useRef<string | null>(null);
  const currentExplanationRef = useRef<string>('');
  const explanationContainerRef = useRef<HTMLDivElement>(null);
  const [showNewExplanationToast, setShowNewExplanationToast] = useState(false);
  const wsClientRef = useRef<WebSocketClient | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioQueueRef = useRef<Array<{ chunk: ArrayBuffer; timestamp?: number }>>([]);
  const isPlayingRef = useRef(false);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioStartTimeRef = useRef<number>(0);
  const pendingQuestionRef = useRef<string | null>(null);
  const wasPausedBeforeConfirmRef = useRef(false);
  const isPausedRef = useRef(false);
  const initialProblemRef = useRef<string | null>(null);

  const currentPage = currentPageIndex >= 0 ? pages[currentPageIndex] : null;

  // Keep pagesRef in sync with pages state
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  // Request upload token when we have a session ID but no token
  useEffect(() => {
    if (websocketSessionId && !uploadToken && wsClientRef.current?.isConnected()) {
      console.log('[Explain Page] Session ID available but no token, requesting token');
      wsClientRef.current.emit('generate-upload-token');
    }
  }, [websocketSessionId, uploadToken]);

  // Check authentication on mount and listen for login events
  useEffect(() => {
    const refreshUser = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          console.log('[Explain Page] No auth token found, redirecting to login');
          router.push('/login');
          return;
        }

        console.log('[Explain Page] Token found, checking authentication...');
        const currentUser = await getCurrentUser();
        if (!currentUser) {
          console.log('[Explain Page] User not authenticated (token may be invalid), redirecting to login');
          // Clear invalid token
          if (typeof window !== 'undefined') {
            localStorage.removeItem('auth_token');
          }
          router.push('/login');
        } else {
          console.log('[Explain Page] User authenticated:', currentUser.email);
          setUser(currentUser);
          userRef.current = currentUser; // Update ref as well
          
          // Load preferences (don't block on failure)
          try {
            const prefs = await getUserPreferences();
            setPreferences(prefs);
            preferencesRef.current = prefs;
            console.log('[Explain Page] Preferences loaded:', prefs);
          } catch (prefError) {
            console.warn('[Explain Page] Failed to load preferences, using defaults:', prefError);
            // Continue with default preferences
          }
        }
      } catch (error) {
        console.error('[Explain Page] Error checking authentication:', error);
        // Don't redirect on error - might be a network issue
        // Only redirect if we're sure there's no token
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          router.push('/login');
        }
      }
    };

    refreshUser();

    // Listen for login events
    const handleLogin = () => {
      console.log('[Explain Page] Login event detected, refreshing user');
      refreshUser();
    };

    // Listen for preferences updates
    const handlePreferencesUpdate = (e: CustomEvent) => {
      console.log('[Explain Page] Preferences updated:', e.detail);
      setPreferences(e.detail);
      preferencesRef.current = e.detail;
    };

    window.addEventListener('auth-login', handleLogin);
    window.addEventListener('preferences-updated', handlePreferencesUpdate as EventListener);
    
    return () => {
      window.removeEventListener('auth-login', handleLogin);
      window.removeEventListener('preferences-updated', handlePreferencesUpdate as EventListener);
    };
  }, [router]);

  // Update audio playback speed when it changes
  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (audioElementRef.current) {
      audioElementRef.current.playbackRate = playbackSpeed;
      console.log('Audio playback speed updated to:', playbackSpeed);
    }
    if (audioSourceRef.current) {
      audioSourceRef.current.playbackRate.value = playbackSpeed;
      console.log('Web Audio playback speed updated to:', playbackSpeed);
    }
  }, [playbackSpeed]);

  useEffect(() => {
    // Request notification permission on mount (optional, for background notifications)
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {
        // User denied or error, ignore
      });
    }

    // Check if we're on the explain page, if not, we might need to handle cross-page navigation
    // But since WebSocket only works when page is open, we'll focus on ensuring visibility
    
    // Initialize WebSocket client
    const client = new WebSocketClient();
    wsClientRef.current = client;

    client.connect();

    client.on('connect', () => {
      setIsConnected(true);
      console.log('[Explain Page] WebSocket connected');
      
      // Request socket ID from server
      // The server will automatically send session-id, but we can also request it explicitly
      client.emit('get-session-id');
      
      // Check for any pending explanations that might have arrived while disconnected
      // This is a fallback in case the WebSocket was temporarily disconnected or we navigated
      const pendingExplanation = sessionStorage.getItem('pendingExplanation');
      if (pendingExplanation) {
        try {
          console.log('[Explain Page] Found pending explanation, processing...');
          const explanationData = JSON.parse(pendingExplanation);
          // Trigger the explanation handler manually
          // We'll emit a custom event that the explanation handler can listen to
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('pending-explanation', { detail: explanationData }));
          }
          sessionStorage.removeItem('pendingExplanation');
        } catch (error) {
          console.error('[Explain Page] Error parsing pending explanation:', error);
          sessionStorage.removeItem('pendingExplanation');
        }
      }
    });

    // Listen for session ID from server
    // Wait for session-id before processing uploaded images - this ensures the session is registered on the server
    client.on('session-id', (data: unknown) => {
      const sessionData = data as { sessionId: string };
      console.log('[Explain Page] Received session ID:', sessionData.sessionId);
      websocketSessionIdRef.current = sessionData.sessionId;
      setWebsocketSessionId(sessionData.sessionId);
      // Store in sessionStorage so upload page can access it
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('websocketSessionId', sessionData.sessionId);
      }
      
      // NOW check if there's an uploaded image from the upload page
      // We wait for session-id to ensure the session is registered on the server
      const uploadedImageStr = sessionStorage.getItem('uploadedImage');
      if (uploadedImageStr) {
        try {
          const uploadedImage = JSON.parse(uploadedImageStr);
          // Store the image URL so we can display it in history
          initialProblemRef.current = uploadedImage.url;
          console.log('[History] Storing image URL as initial problem:', uploadedImage.url);
          console.log('[Explain Page] Emitting image-upload event for sessionStorage image');
          // Send image to WebSocket server - now that session is registered
          client.emit('image-upload', {
            url: uploadedImage.url,
            filename: uploadedImage.filename
          });
          // Clear from sessionStorage after sending
          sessionStorage.removeItem('uploadedImage');
        } catch (error) {
          console.error('[Explain Page] Error parsing uploaded image:', error);
        }
      }

      // Check for practice problem from history page
      const practiceProblem = sessionStorage.getItem('practiceProblem');
      if (practiceProblem) {
        console.log('[Explain Page] Found practice problem in sessionStorage, sending via text-input');
        // Store as initial problem for history
        initialProblemRef.current = practiceProblem;
        // Send the practice problem as a text input
        if (client.isConnected()) {
          client.emit('text-input', practiceProblem);
        } else {
          console.warn('[Explain Page] WebSocket not connected, cannot send practice problem');
        }
        // Clear from sessionStorage after sending
        sessionStorage.removeItem('practiceProblem');
      }
      
      // Now that we have the session ID, request upload token
      console.log('[Explain Page] Requesting upload token after receiving session ID');
      if (client.isConnected()) {
        client.emit('generate-upload-token');
      } else {
        console.error('[Explain Page] Cannot request token - WebSocket not connected');
      }
    });

    // Listen for upload token from server
    // Set up this handler BEFORE requesting the token to avoid race conditions
    client.on('upload-token-generated', (data: unknown) => {
      const tokenData = data as { token: string };
      if (!tokenData || !tokenData.token) {
        console.error('[Explain Page] Received invalid token data:', tokenData);
        return;
      }
      console.log('[Explain Page] Received upload token:', tokenData.token.substring(0, 8) + '...');
      console.log('[Explain Page] Full token length:', tokenData.token.length);
      uploadTokenRef.current = tokenData.token;
      setUploadToken(tokenData.token);
      console.log('[Explain Page] Token stored in state and ref');
    });

    client.on('disconnect', () => {
      setIsConnected(false);
    });

    // Shared function to process explanations
    // NOTE: Explanation handler is registered later (after this function is defined)
    const processExplanation = (data: unknown) => {
      console.log('[Explain Page] ===== EXPLANATION RECEIVED =====');
      console.log('[Explain Page] Processing explanation...');
      console.log('[Explain Page] Raw data:', data);
      console.log('[Explain Page] Data type:', typeof data);
      console.log('[Explain Page] Is object:', typeof data === 'object' && data !== null);
      
      // Ensure we're on the explain page - if not, navigate to it immediately
      if (typeof window !== 'undefined' && window.location.pathname !== '/explain') {
        console.log('[Explain Page] Not on explain page, navigating to /explain');
        router.push('/explain');
        // Store the explanation data temporarily so it can be processed after navigation
        sessionStorage.setItem('pendingExplanation', JSON.stringify(data));
        return; // Exit early, will be processed after navigation
      }
      
      // Bring window to front and focus immediately when explanation arrives
      if (typeof window !== 'undefined') {
        // Focus the window to bring it to front
        window.focus();
        
        // If the page is hidden (in background tab), try to bring it forward
        if (document.hidden) {
          console.log('[Explain Page] Page is hidden, attempting to bring to front');
          // Some browsers allow this, others don't for security
          window.focus();
        }
        
        // Scroll to top immediately to show the new explanation
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      const explanationData = data as { 
        text: string; 
        latex?: string; 
        step?: number; 
        isComplete?: boolean; 
        drawingCues?: DrawingCue[];
        roughJSData?: RoughJSOutput;
        diagramImageUrl?: string;  // For DALL-E generated images
        audioDuration?: number;
        problem?: string; // For image uploads, this contains the problem text
        imageUrl?: string; // For image uploads, this contains the image URL
      };
      console.log('[Explain Page] Parsed explanation data:', {
        hasText: !!explanationData.text,
        textLength: explanationData.text?.length,
        hasLatex: !!explanationData.latex,
        hasRoughJS: !!explanationData.roughJSData,
        hasDiagramImage: !!explanationData.diagramImageUrl,
        step: explanationData.step,
        hasImageUrl: !!explanationData.imageUrl,
        imageUrl: explanationData.imageUrl,
        hasProblem: !!explanationData.problem,
        audioDuration: explanationData.audioDuration
      });
      console.log('Diagram data (roughJSData):', explanationData.roughJSData ? {
        hasData: true,
        shapesCount: explanationData.roughJSData.shapes?.length || 0,
        canvasWidth: explanationData.roughJSData.canvasWidth,
        canvasHeight: explanationData.roughJSData.canvasHeight
      } : 'No diagram data');
      
      // If this is an image upload response, store the image URL for history
      // Priority: imageUrl from server > existing image URL > problem text
      if (explanationData.imageUrl) {
        // Server provided image URL (from phone upload via token)
        initialProblemRef.current = explanationData.imageUrl;
        console.log('[History] Storing image URL from server:', explanationData.imageUrl);
      } else if (explanationData.problem && initialProblemRef.current && initialProblemRef.current.startsWith('http')) {
        // We already have an image URL stored, keep it
        console.log('[History] Keeping existing image URL, problem text available:', explanationData.problem.substring(0, 100));
      } else if (explanationData.problem && !initialProblemRef.current) {
        // No image URL, store the problem text as fallback
        initialProblemRef.current = explanationData.problem;
        console.log('[History] No image URL, storing problem text:', explanationData.problem.substring(0, 100));
      }
      
      // Reset audioTime when new explanation arrives to prevent text jumping
      setAudioTime(0);
      
      // If this is an image upload explanation, regenerate upload token for another upload
      // (tokens are single-use, so we need a new one for the next upload)
      if (explanationData.problem || explanationData.step === 1) {
        // Likely an image upload - regenerate token
        const client = wsClientRef.current;
        if (client && client.isConnected()) {
          console.log('[Explain Page] Regenerating upload token after image upload');
          client.emit('generate-upload-token');
        }
      }
      
      // SmoothTextReveal component handles animation automatically
      
      // If we have a pending question, this is a new page
      const isNewPage = pendingQuestionRef.current !== null;
      const question = pendingQuestionRef.current;
      pendingQuestionRef.current = null;

      // Validate that we have explanation text
      if (!explanationData.text || explanationData.text.trim().length === 0) {
        console.error('[Explain Page] ===== ERROR: Explanation text is empty! =====');
        console.error('[Explain Page] Explanation data received:', {
          hasText: !!explanationData.text,
          textValue: explanationData.text,
          textType: typeof explanationData.text,
          textLength: explanationData.text?.length,
          hasProblem: !!explanationData.problem,
          problemValue: explanationData.problem?.substring(0, 100),
          allKeys: Object.keys(explanationData)
        });
        // Don't create a page if there's no explanation text
        console.error('[Explain Page] Skipping page creation due to empty explanation text');
        return;
      }
      
      const newPage: NotebookPage = {
        id: `page-${Date.now()}`,
        explanation: explanationData.text,
        latex: explanationData.latex,
        step: explanationData.step,
        roughJSData: explanationData.roughJSData,
        diagramImageUrl: explanationData.diagramImageUrl,
        drawingCues: explanationData.drawingCues,
        question: question || undefined,
        timestamp: Date.now(),
        audioDuration: explanationData.audioDuration
      };
      
      console.log('[Explain Page] ===== CREATED NEW PAGE =====');
      console.log('[Explain Page] Page details:', {
        id: newPage.id,
        hasDiagram: !!newPage.roughJSData,
        hasExplanation: !!newPage.explanation,
        explanationLength: newPage.explanation.length,
        explanationPreview: newPage.explanation.substring(0, 100) + '...',
        audioDuration: newPage.audioDuration,
        hasDrawingCues: !!newPage.drawingCues && newPage.drawingCues.length > 0,
        hasLatex: !!newPage.latex,
        step: newPage.step
      });

      // Calculate the new page index before updating state
      const newPageIndex = pagesRef.current.length;

      // Add the new page to the pages array and update current page index
      console.log('[Explain Page] ===== ADDING PAGE TO STATE =====');
      console.log('[Explain Page] Current pages count (ref):', pagesRef.current.length);
      console.log('[Explain Page] Current pages count (state):', pages.length);
      console.log('[Explain Page] Current page index:', currentPageIndex);
      
      setPages(prevPages => {
        const updatedPages = [...prevPages, newPage];
        pagesRef.current = updatedPages; // Update ref
        const newIndex = updatedPages.length - 1;
        console.log('[Explain Page] Inside setPages callback:');
        console.log('[Explain Page] - Previous pages count:', prevPages.length);
        console.log('[Explain Page] - Updated pages count:', updatedPages.length);
        console.log('[Explain Page] - New page index:', newIndex);
        console.log('[Explain Page] - Setting currentPageIndex to:', newIndex);
        setCurrentPageIndex(newIndex);
        console.log('[Explain Page] - State updates called');
        return updatedPages;
      });
      
      // Verify state update after a delay
      setTimeout(() => {
        console.log('[Explain Page] ===== STATE UPDATE VERIFICATION =====');
        console.log('[Explain Page] Pages count (ref):', pagesRef.current.length);
        console.log('[Explain Page] Current page index should be:', pagesRef.current.length - 1);
        if (pagesRef.current.length > 0) {
          const lastPage = pagesRef.current[pagesRef.current.length - 1];
          console.log('[Explain Page] Last page:', {
            id: lastPage.id,
            explanationLength: lastPage.explanation.length,
            explanationPreview: lastPage.explanation.substring(0, 100)
          });
        }
      }, 300);
      
      // Log after state update (use setTimeout to check after React has processed it)
      setTimeout(() => {
        console.log('[Explain Page] State update complete - pages count:', pages.length + 1);
        console.log('[Explain Page] Current page index should be:', pages.length);
        console.log('[Explain Page] Current page index actual:', currentPageIndex);
      }, 100);

      // Show visual toast notification
      setShowNewExplanationToast(true);
      setTimeout(() => {
        setShowNewExplanationToast(false);
      }, 5000); // Hide after 5 seconds

      // Bring window to front and focus if it's in the background
      if (typeof window !== 'undefined') {
        // Check if window is in background (document.hidden)
        if (document.hidden) {
          console.log('[Explain Page] Window is in background, bringing to front');
          // Try to focus the window
          window.focus();
        }
        
        // Scroll to top of page to ensure explanation is visible
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      // Scroll to top of explanation area when new explanation arrives
      // Use setTimeout to ensure DOM has updated
      setTimeout(() => {
        if (explanationContainerRef.current) {
          explanationContainerRef.current.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'start' 
          });
        }
        // Also try scrolling the window to the explanation area
        const explanationElement = document.querySelector('[data-explanation-container]');
        if (explanationElement) {
          explanationElement.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'start' 
          });
        }
      }, 200);

      // Show browser notification if page is in background (optional, requires permission)
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          try {
            const notification = new Notification('New Explanation Ready', {
              body: 'Your problem explanation is ready! Click to view.',
              icon: '/favicon.ico',
              tag: 'explanation-ready',
              requireInteraction: false
            });
            
            // When notification is clicked, focus the window
            notification.onclick = () => {
              window.focus();
              notification.close();
            };
          } catch (notifError) {
            // Notification failed, ignore
            console.log('[Explain Page] Notification not available:', notifError);
          }
        } else if (Notification.permission === 'default' && document.hidden) {
          // Request permission if window is hidden
          Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
              try {
                const notification = new Notification('New Explanation Ready', {
                  body: 'Your problem explanation is ready! Click to view.',
                  icon: '/favicon.ico',
                  tag: 'explanation-ready'
                });
                notification.onclick = () => {
                  window.focus();
                  notification.close();
                };
              } catch (notifError) {
                console.log('[Explain Page] Notification not available:', notifError);
              }
            }
          });
        }
      }

      // Save to history if user is logged in (do this outside state setter)
      // Check both state and ref, and also check token directly as fallback
      const currentUser = userRef.current || user;
      const hasToken = typeof window !== 'undefined' && !!localStorage.getItem('auth_token');
      
      console.log('[History] Checking user state:', {
        user: !!user,
        userRef: !!userRef.current,
        hasToken: hasToken,
        currentUser: !!currentUser
      });
      
      if (currentUser || hasToken) {
        // If we have token but no user object, try to fetch user in background (don't block saving)
        if (!currentUser && hasToken) {
          console.log('[History] Token found but no user object, fetching user in background...');
          getCurrentUser().then((fetchedUser) => {
            if (fetchedUser) {
              console.log('[History] User fetched successfully:', fetchedUser.email);
              setUser(fetchedUser);
              userRef.current = fetchedUser;
            }
          }).catch((error) => {
            console.error('[History] Error fetching user:', error);
          });
          // Continue with saving even if we don't have user object - API will verify token
        }
        const pageData = {
          explanation: newPage.explanation,
          latex: newPage.latex,
          step: newPage.step,
          roughJSData: newPage.roughJSData,
          drawingCues: newPage.drawingCues,
          question: newPage.question,
          audioDuration: newPage.audioDuration
        };

        // Create session on first page
        if (newPageIndex === 0 && !currentSessionIdRef.current) {
          console.log('[History] Creating new session for first page');
          const initialProblem = initialProblemRef.current || question || undefined;
          createHistorySession(question || undefined, undefined, initialProblem)
            .then((sessionId) => {
              if (sessionId) {
                console.log('[History] Session created:', sessionId);
                currentSessionIdRef.current = sessionId;
                setCurrentSessionId(sessionId);
                // Save the first page
                saveHistoryPage(sessionId, 0, pageData)
                  .then((success) => {
                    if (success) {
                      console.log('[History] First page saved successfully');
                      
                      // Now that we have the explanation, update the session title with better context
                      // This creates a more accurate and descriptive name
                      const sessionQuestion = question || undefined;
                      const explanation = pageData.explanation;
                      updateHistorySessionTitle(sessionId, sessionQuestion, explanation, undefined)
                        .then((titleUpdated) => {
                          if (titleUpdated) {
                            console.log('[History] Session title updated with explanation context');
                          } else {
                            console.warn('[History] Failed to update session title (non-critical)');
                          }
                        })
                        .catch((error) => {
                          console.warn('[History] Error updating session title (non-critical):', error);
                        });
                    } else {
                      console.error('[History] Failed to save first page');
                    }
                  })
                  .catch((error) => {
                    console.error('[History] Error saving first page:', error);
                  });
              } else {
                console.error('[History] Failed to create session');
              }
            })
            .catch((error) => {
              console.error('[History] Error creating session:', error);
            });
        } else if (currentSessionIdRef.current !== null) {
          // Save subsequent pages
          console.log('[History] Saving page', newPageIndex, 'to session', currentSessionIdRef.current);
          saveHistoryPage(currentSessionIdRef.current, newPageIndex, pageData)
            .then((success) => {
              if (success) {
                console.log('[History] Page', newPageIndex, 'saved successfully');
              } else {
                console.error('[History] Failed to save page', newPageIndex);
              }
            })
            .catch((error) => {
              console.error('[History] Error saving page', newPageIndex, ':', error);
            });
        } else {
          console.warn('[History] Cannot save page', newPageIndex, '- no session ID available');
        }
      } else {
        console.log('[History] User not logged in, skipping history save');
        console.log('[History] Debug info:', {
          user: !!user,
          userRef: !!userRef.current,
          hasToken: !!hasToken,
          token: hasToken ? 'present' : 'missing'
        });
      }
      
      // Update the current explanation ref for audio sync
      currentExplanationRef.current = explanationData.text;
      
      // Update drawing cues for the new page
      if (explanationData.drawingCues) {
        setDrawingCues(explanationData.drawingCues);
      }

      // SmoothTextReveal component will handle the animation automatically
      console.log('Explanation received, audioDuration:', explanationData.audioDuration, 'text length:', explanationData.text.length);
    };
    
    client.on('warning', (data: unknown) => {
      const warningData = data as { message: string; details?: string };
      console.warn('Warning:', warningData.message, warningData.details);
      // You could show a toast notification here
    });

    client.on('audio-output', (data: unknown) => {
      const audioData = data as { chunk: ArrayBuffer; timestamp?: number; index?: number } | ArrayBuffer;
      try {
        let chunk: ArrayBuffer;
        let timestamp: number | undefined;
        
        if (audioData instanceof ArrayBuffer) {
          chunk = audioData;
        } else if (audioData && typeof audioData === 'object' && 'chunk' in audioData) {
          const audioObj = audioData as { chunk: ArrayBuffer; timestamp?: number; index?: number };
          chunk = audioObj.chunk;
          timestamp = audioObj.timestamp;
        } else {
          console.error('Invalid audio data format received:', typeof audioData, audioData);
          return;
        }
        
        if (!chunk || chunk.byteLength === 0) {
          console.warn('Received empty audio chunk, skipping');
          return;
        }
        
        console.log('Audio chunk received:', chunk.byteLength, 'bytes', timestamp ? `at ${timestamp}s` : '');
        audioQueueRef.current.push({ chunk, timestamp });
        console.log('Audio queue now has', audioQueueRef.current.length, 'chunks, isPlaying:', isPlayingRef.current);
        
        // Start processing if not already playing
        if (!isPlayingRef.current) {
          console.log('Starting audio playback, queue length:', audioQueueRef.current.length);
          // Use setTimeout to ensure processAudioQueue is defined
          setTimeout(() => {
            processAudioQueue().catch(err => {
              console.error('Error in processAudioQueue:', err);
              setIsPlaying(false);
              isPlayingRef.current = false;
            });
          }, 0);
        }
      } catch (error) {
        console.error('Error processing audio-output event:', error);
      }
    });

    client.on('interrupt', (data: unknown) => {
      const interruptData = data as { reason: string };
      console.log('Interrupted:', interruptData.reason);
      if (audioSourceRef.current) {
        try {
          audioSourceRef.current.stop();
        } catch (e) {
          // Source may already be stopped
        }
        audioSourceRef.current = null;
      }
      audioQueueRef.current = [];
      isPlayingRef.current = false;
      setIsPlaying(false);
    });

    client.on('error', (error: unknown) => {
      const errorData = error as { message: string; details?: string };
      console.error('WebSocket error:', errorData);
      const errorMsg = errorData.details 
        ? `${errorData.message}\n\nDetails: ${errorData.details}`
        : errorData.message;
      alert(`Error: ${errorMsg}`);
    });

    // Define processAudioQueue inside useEffect to have access to current scope
    const processAudioQueue = async () => {
      if (isPlayingRef.current) {
        console.log('Audio already playing, skipping');
        return;
      }
      
      if (audioQueueRef.current.length === 0) {
        console.log('Audio queue is empty');
        return;
      }
      
      console.log('Processing audio queue, chunks:', audioQueueRef.current.length);

      try {
        if (!audioContextRef.current) {
          const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioContextClass) {
            audioContextRef.current = new AudioContextClass();
          } else {
            throw new Error('AudioContext is not supported in this browser');
          }
        }

        const audioContext = audioContextRef.current;
        
        if (audioContext.state === 'suspended') {
          await audioContext.resume();
        }

        isPlayingRef.current = true;
        setIsPlaying(true);

        const chunkData = audioQueueRef.current.splice(0);
        console.log('Extracting chunks from queue, items:', chunkData.length);
        
        const chunks: ArrayBuffer[] = chunkData.map((c, index) => {
          if (c instanceof ArrayBuffer) {
            return c;
          }
          if (c && typeof c === 'object' && 'chunk' in c) {
            const chunkObj = c as { chunk: unknown };
            if (chunkObj.chunk instanceof ArrayBuffer) {
              return chunkObj.chunk;
            }
            console.warn(`Chunk ${index} has invalid format:`, typeof chunkObj.chunk);
          }
          console.warn(`Chunk ${index} has unexpected format:`, typeof c, c);
          return null;
        }).filter((c): c is ArrayBuffer => c !== null && c !== undefined);
        
        if (chunks.length === 0) {
          console.error('No valid audio chunks found in queue');
          throw new Error('No valid audio chunks to play');
        }
        
        console.log('Valid chunks extracted:', chunks.length, 'total bytes:', chunks.reduce((sum, c) => sum + c.byteLength, 0));
        
        const audioTypes = ['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/wav', 'audio/webm', 'audio/ogg'];
        let blob: Blob | null = null;
        let audioElement: HTMLAudioElement | null = null;
        
        for (const audioType of audioTypes) {
          try {
            blob = new Blob(chunks, { type: audioType });
            const audioUrl = URL.createObjectURL(blob);
            const audioElementInstance = new Audio(audioUrl); // Use const to ensure type safety
            audioElement = audioElementInstance;
            
            if (!audioStartTimeRef.current) {
              audioStartTimeRef.current = Date.now();
            }
            
            // Store audio element reference for pause/resume
            audioElementRef.current = audioElementInstance;
            
            // Set playback speed
            audioElementInstance.playbackRate = playbackSpeedRef.current;
            
            console.log('Audio element created, will sync text with audio playback, speed:', playbackSpeedRef.current);
            
            audioElementInstance.addEventListener('timeupdate', () => {
              // Only update if audio is playing and not paused
              if (audioElementInstance && !audioElementInstance.paused && !isPausedRef.current && audioElementInstance.duration > 0) {
                const currentTime = audioElementInstance.currentTime;
                setAudioTime(currentTime);
                
                // Audio sync is now handled by SmoothTextReveal component
                // The currentTime already accounts for playback speed (it's the actual position in the audio file)
                // So when speed changes, currentTime updates naturally and text reveal stays in sync
              }
            });
            
            // Audio play event - SmoothTextReveal handles the reveal
            audioElementInstance.addEventListener('play', () => {
              console.log('Audio started playing');
            });
            
            audioElementInstance.onended = () => {
              URL.revokeObjectURL(audioUrl);
              isPlayingRef.current = false;
              setIsPlaying(false);
              audioElementRef.current = null;
              audioElement = null;
              audioStartTimeRef.current = 0;
              
              // Don't reset audioTime to 0 - keep it at the end to maintain text reveal
              // Set it to the duration to ensure text stays fully revealed
              if (audioElementInstance.duration && audioElementInstance.duration > 0) {
                setAudioTime(audioElementInstance.duration);
              }
              
              if (audioQueueRef.current.length > 0) {
                setTimeout(() => processAudioQueue(), 100);
              }
            };
            
            audioElementInstance.onerror = (e) => {
              console.error('Audio playback error:', e);
              console.error('Audio element error details:', {
                error: audioElementInstance.error,
                code: audioElementInstance.error?.code,
                message: audioElementInstance.error?.message,
                networkState: audioElementInstance.networkState,
                readyState: audioElementInstance.readyState
              });
              isPlayingRef.current = false;
              setIsPlaying(false);
              audioElementRef.current = null;
              
              // Try to continue with next audio type
              if (audioTypes.indexOf(audioType) < audioTypes.length - 1) {
                console.log('Trying next audio format...');
              }
            };
            
            await audioElementInstance.play();
            break;
          } catch (err) {
            console.error('Error trying audio type', audioType, err);
            if (audioElement) {
              audioElement = null;
            }
            continue;
          }
        }
        
        if (!audioElement && blob) {
          try {
            const arrayBuffer = await blob.arrayBuffer();
            const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
            const source = audioContext.createBufferSource();
            audioSourceRef.current = source;
            
            source.buffer = audioBuffer;
            source.connect(audioContext.destination);
            
            // Set playback speed for Web Audio API
            source.playbackRate.value = playbackSpeedRef.current;

            source.onended = () => {
              isPlayingRef.current = false;
              setIsPlaying(false);
              audioSourceRef.current = null;
              
              // Don't reset audioTime - keep it at the end to maintain text reveal
              // The audioTime will be set by the timeupdate event, but if it's not,
              // we should set it to the duration to ensure text stays fully revealed
              if (audioBuffer.duration && audioBuffer.duration > 0) {
                setAudioTime(audioBuffer.duration);
              }
              
              if (audioQueueRef.current.length > 0) {
                setTimeout(() => processAudioQueue(), 100);
              }
            };

            source.start(0);
          } catch (decodeError) {
            console.error('Web Audio API decode error:', decodeError);
            isPlayingRef.current = false;
            setIsPlaying(false);
          }
        }
      } catch (error) {
        console.error('Error playing audio:', error);
        isPlayingRef.current = false;
        setIsPlaying(false);
      }
    };
    
    // Set up the explanation handler (MUST be after processExplanation is defined)
    client.on('explanation', (data: unknown) => {
      console.log('[Explain Page] ===== EXPLANATION EVENT RECEIVED =====');
      console.log('[Explain Page] Timestamp:', new Date().toISOString());
      console.log('[Explain Page] WebSocket client connected:', client.isConnected());
      console.log('[Explain Page] Current session ID:', websocketSessionIdRef.current);
      console.log('[Explain Page] Current pages count:', pagesRef.current.length);
      console.log('[Explain Page] Current page index:', currentPageIndex);
      console.log('[Explain Page] Explanation data received:', {
        type: typeof data,
        isObject: typeof data === 'object' && data !== null,
        keys: typeof data === 'object' && data !== null ? Object.keys(data as object) : [],
        hasText: typeof data === 'object' && data !== null ? !!(data as any).text : false,
        textLength: typeof data === 'object' && data !== null ? (data as any).text?.length : 0
      });
      console.log('[Explain Page] Calling processExplanation...');
      try {
        processExplanation(data);
        console.log('[Explain Page] processExplanation completed successfully');
      } catch (error) {
        console.error('[Explain Page] ===== ERROR IN processExplanation =====');
        console.error('[Explain Page] Error:', error);
        console.error('[Explain Page] Error stack:', error instanceof Error ? error.stack : 'N/A');
      }
    });
    console.log('[Explain Page] Explanation handler registered successfully');
    
    // Also listen for custom events (for pending explanations after navigation)
    let pendingExplanationHandler: ((event: Event) => void) | null = null;
    if (typeof window !== 'undefined') {
      pendingExplanationHandler = (event: Event) => {
        console.log('[Explain Page] Received pending-explanation custom event');
        const customEvent = event as CustomEvent;
        processExplanation(customEvent.detail);
      };
      window.addEventListener('pending-explanation', pendingExplanationHandler);
      console.log('[Explain Page] Registered listener for pending-explanation custom event');
    }

    return () => {
      if (pendingExplanationHandler && typeof window !== 'undefined') {
        window.removeEventListener('pending-explanation', pendingExplanationHandler);
        console.log('[Explain Page] Removed listener for pending-explanation custom event');
      }
      client.disconnect();
    };
  }, [router, user]); // Add router and user as dependencies


  const handleAudioInput = async (audioData: ArrayBuffer) => {
    if (wsClientRef.current?.isConnected()) {
      wsClientRef.current.emit('audio-input', audioData);
    }
  };

  const handleListeningChange = (isListening: boolean) => {
    if (wsClientRef.current?.isConnected()) {
      wsClientRef.current.emit('listening-state', { isListening });
    }
  };

  // Handle pause/resume
  const handlePauseToggle = () => {
    const newPausedState = !isPaused;
    setIsPaused(newPausedState);
    isPausedRef.current = newPausedState; // Update ref for interval check
    
    if (newPausedState) {
      // Pausing: stop audio and text reveal
      console.log('Pausing audio and text reveal');
      
      // Pause audio if playing
      if (audioElementRef.current && !audioElementRef.current.paused) {
        audioElementRef.current.pause();
        wasPausedBeforeConfirmRef.current = true;
      }
      
      // Text reveal will stop automatically because isPausedRef check in interval
    } else {
      // Resuming: resume audio and text reveal
      console.log('Resuming audio and text reveal');
      
      // Resume audio if it was paused
      if (audioElementRef.current && audioElementRef.current.paused && wasPausedBeforeConfirmRef.current) {
        audioElementRef.current.play().catch(err => {
          console.error('Error resuming audio:', err);
        });
      }
      
      wasPausedBeforeConfirmRef.current = false;
    }
  };

  const handleResumeWithoutSubmit = () => {
    // Resume without submitting clarification
    setIsPaused(false);
    isPausedRef.current = false; // Update ref for interval check
    wasPausedBeforeConfirmRef.current = false;
    
    // Resume audio if it was paused
    if (audioElementRef.current && audioElementRef.current.paused) {
      audioElementRef.current.play().catch(err => {
        console.error('Error resuming audio:', err);
      });
    }
  };

  // Handle reveal all - stop audio and reveal entire solution immediately
  const handleRevealAll = () => {
    console.log('Revealing entire solution and stopping audio');
    
    // Stop audio if playing
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.currentTime = 0;
      wasPausedBeforeConfirmRef.current = false;
    }
    
    // Stop Web Audio API source if playing
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch (e) {
        // Source may already be stopped
        console.log('Audio source already stopped');
      }
      audioSourceRef.current = null;
    }
    
    // Set audioTime to duration to reveal all text immediately
    if (currentPage && currentPage.audioDuration) {
      setAudioTime(currentPage.audioDuration);
    } else {
      // If no audio duration, set a large value to ensure all text is revealed
      setAudioTime(999999);
    }
    
    // Set playing state to false
    setIsPlaying(false);
    isPlayingRef.current = false;
    
    // Pause state doesn't matter when revealing all, but set it to false
    setIsPaused(false);
    isPausedRef.current = false;
  };

  const handleAnnotation = (regions: Array<{ path: Array<{ x: number; y: number }>, imageData: string }>) => {
    if (wsClientRef.current?.isConnected()) {
      console.log('Sending annotation regions:', regions.length);
      
      // Store the question for the new page (we'll extract it from the current explanation context)
      const questionText = currentPage?.explanation 
        ? `Clarification request about: ${currentPage.explanation.substring(0, 100)}...`
        : 'Clarification request';
      pendingQuestionRef.current = questionText;
      
      // Resume after submitting
      setIsPaused(false);
      isPausedRef.current = false; // Update ref for interval check
      wasPausedBeforeConfirmRef.current = false;
      
      wsClientRef.current.emit('annotation', {
        regions: regions,
        explanation: currentPage?.explanation || ''
      });
    }
  };

  const handleTextInput = (text: string) => {
    console.log('[Explain Page] ===== handleTextInput CALLED =====');
    console.log('[Explain Page] Text:', text);
    
    if (!text || !text.trim()) {
      console.warn('[Explain Page] ⚠️ Empty text input, ignoring');
      return;
    }
    
    if (!wsClientRef.current) {
      console.error('[Explain Page] ❌ WebSocket client not initialized');
      alert('Not connected to server. Please wait for connection.');
      return;
    }
    
    if (!wsClientRef.current.isConnected()) {
      console.error('[Explain Page] ❌ WebSocket not connected');
      alert('Not connected to server. Please wait for connection.');
      return;
    }
    
    const trimmedText = text.trim();
    console.log('[Explain Page] ✅ WebSocket is connected, sending text input');
    console.log('[Explain Page] Text to send:', trimmedText);
    console.log('[Explain Page] Current pages count:', pages.length);
    
    // Mark this as a new page question
    pendingQuestionRef.current = trimmedText;
    // If this is the first question (no pages yet), store it as initial problem
    if (pages.length === 0 && !initialProblemRef.current) {
      initialProblemRef.current = trimmedText;
      console.log('[History] Captured initial problem from text input:', trimmedText);
    }
    
    console.log('[Explain Page] Emitting text-input event to WebSocket...');
    wsClientRef.current.emit('text-input', trimmedText);
    console.log('[Explain Page] ✅ text-input event emitted');
  };

  const goToPage = (index: number) => {
    if (index >= 0 && index < pages.length) {
      setCurrentPageIndex(index);
      const page = pages[index];
      
      // Update drawing cues for this page
      if (page.drawingCues) {
        setDrawingCues(page.drawingCues);
      } else {
        setDrawingCues([]);
      }
      
      // Update current explanation ref for audio sync
      currentExplanationRef.current = page.explanation;
      
      // SmoothTextReveal will handle the reveal animation automatically
    }
  };

  const goToPreviousPage = () => {
    if (currentPageIndex > 0) {
      goToPage(currentPageIndex - 1);
    }
  };

  const goToNextPage = () => {
    if (currentPageIndex < pages.length - 1) {
      goToPage(currentPageIndex + 1);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4 md:p-8">
      {/* Toast notification for new explanations */}
      {showNewExplanationToast && (
        <div className="fixed top-4 right-4 z-50 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg animate-slide-in-right flex items-center gap-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="font-semibold">New Explanation Ready!</p>
            <p className="text-sm">Your problem explanation has arrived</p>
          </div>
          <button
            onClick={() => setShowNewExplanationToast(false)}
            className="ml-2 text-white hover:text-gray-200"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
      
      <div className="max-w-6xl mx-auto">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold text-gray-800 mb-2">AI Supertutor</h1>
            <p className="text-gray-600">Interactive notebook with live drawing</p>
          </div>
          <button
            onClick={() => router.push('/upload')}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
          >
            Upload New Image
          </button>
        </header>

        {/* Notebook Navigation */}
        {pages.length > 0 && (
          <div className="mb-6 bg-white rounded-lg shadow-lg p-4 flex items-center justify-between">
            <button
              onClick={goToPreviousPage}
              disabled={currentPageIndex === 0}
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Previous
            </button>
            
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                Page {currentPageIndex + 1} of {pages.length}
              </span>
              <div className="flex gap-1">
                {pages.map((_, index) => (
                  <button
                    key={pages[index].id}
                    onClick={() => goToPage(index)}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      index === currentPageIndex 
                        ? 'bg-blue-500 w-8' 
                        : 'bg-gray-300 hover:bg-gray-400'
                    }`}
                    title={`Go to page ${index + 1}`}
                  />
                ))}
              </div>
              
              {/* Playback Speed Control */}
              <div className="flex items-center gap-2 ml-4 pl-4 border-l border-gray-300">
                <label className="text-sm text-gray-600 whitespace-nowrap">
                  Speed:
                </label>
                <div className="flex items-center gap-2 min-w-[120px]">
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.1"
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                    className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                  <span className="text-sm font-medium text-gray-700 min-w-[3rem] text-right">
                    {playbackSpeed.toFixed(1)}x
                  </span>
                </div>
              </div>
            </div>
            
            <button
              onClick={goToNextPage}
              disabled={currentPageIndex === pages.length - 1}
              className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
            >
              Next
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content Area */}
          <div className="lg:col-span-2 space-y-6">
            {/* Explanation Viewer */}
            <div className="bg-white rounded-lg shadow-lg p-6 min-h-[500px]">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">
                  {currentPage?.question ? `Q: ${currentPage.question}` : 'Explanation'}
                </h2>
                {currentPage && (
                  <span className="text-sm text-gray-500">
                    Page {currentPageIndex + 1}
                  </span>
                )}
              </div>
              
              {currentPage ? (
                <div ref={explanationContainerRef} data-explanation-container className="relative">
                  {/* Show diagrams FIRST, before explanation text */}
                  {currentPage.roughJSData ? (
                    currentPage.roughJSData.shapes && currentPage.roughJSData.shapes.length > 0 ? (
                      <div className="mb-6 p-4 bg-blue-50 border-2 border-blue-200 rounded-lg">
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-lg font-semibold text-blue-900 flex items-center gap-2">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            Diagram ({currentPage.roughJSData.shapes.length} shapes)
                          </h3>
                          <span className="text-xs text-blue-600 bg-blue-100 px-2 py-1 rounded">
                            ✓ Claude Generated
                          </span>
                        </div>
                        <RoughJSRenderer data={currentPage.roughJSData} />
                        <div className="mt-2 text-xs text-blue-700">
                          Canvas: {currentPage.roughJSData.canvasWidth || 800} × {currentPage.roughJSData.canvasHeight || 600}px
                        </div>
                      </div>
                    ) : (
                      <div className="mb-6 p-4 bg-yellow-50 border-2 border-yellow-200 rounded-lg">
                        <div className="flex items-center gap-2 mb-2">
                          <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <h3 className="text-lg font-semibold text-yellow-900">Diagram Validation Failed</h3>
                        </div>
                        <p className="text-yellow-800 text-sm mb-2">
                          Diagram data was received but contains no valid shapes to render.
                        </p>
                        <details className="mt-2">
                          <summary className="text-xs text-yellow-700 cursor-pointer hover:text-yellow-900">
                            View diagram data (for debugging)
                          </summary>
                          <pre className="mt-2 text-xs bg-yellow-100 p-2 rounded overflow-auto max-h-40">
                            {JSON.stringify(currentPage.roughJSData, null, 2)}
                          </pre>
                        </details>
                      </div>
                    )
                  ) : currentPage.diagramImageUrl ? (
                    <div className="mb-6 p-4 bg-purple-50 border-2 border-purple-200 rounded-lg">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-lg font-semibold text-purple-900 flex items-center gap-2">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          Diagram
                        </h3>
                        <span className="text-xs text-purple-600 bg-purple-100 px-2 py-1 rounded">
                          ✓ DALL-E Generated
                        </span>
                      </div>
                      <img 
                        src={currentPage.diagramImageUrl} 
                        alt="Generated diagram" 
                        className="w-full h-auto rounded-lg border border-purple-200"
                        onError={(e) => {
                          console.error('[Explain Page] Failed to load DALL-E image:', currentPage.diagramImageUrl);
                          const target = e.target as HTMLImageElement;
                          target.style.display = 'none';
                        }}
                      />
                    </div>
                  ) : null}
                  
                  {/* Explanation text comes after diagram */}
                  <ExplanationViewer
                    explanation={currentPage.explanation}
                    latex={currentPage.latex}
                    step={currentPage.step}
                    onAnnotation={handleAnnotation}
                    isPaused={isPaused}
                    onPauseToggle={handlePauseToggle}
                    onResumeWithoutSubmit={handleResumeWithoutSubmit}
                    onRevealAll={handleRevealAll}
                    audioDuration={currentPage.audioDuration}
                    audioTime={audioTime}
                    speedMultiplier={playbackSpeed}
                  />
                  {currentPage.drawingCues && currentPage.drawingCues.length > 0 && explanationContainerRef.current && (
                    <AnimatedDrawing
                      cues={currentPage.drawingCues}
                      containerRef={explanationContainerRef}
                      isPlaying={isPlaying}
                      currentTime={audioTime}
                    />
                  )}
                </div>
              ) : (
                <div className="text-center text-gray-500 py-12">
                  <p>Ask a question or upload an image to get started</p>
                  <button
                    onClick={() => router.push('/upload')}
                    className="mt-4 px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                  >
                    Upload Image
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Voice Controls */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Voice Interaction</h2>
              <VoiceControls
                onAudioInput={handleAudioInput}
                onListeningChange={handleListeningChange}
                isConnected={isConnected}
              />
            </div>

            {/* Text Input Fallback */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Or Type Your Question</h2>
              {!isConnected && (
                <div className="mb-3 p-2 bg-yellow-50 border border-yellow-200 rounded text-sm text-yellow-800">
                  ⚠️ Waiting for connection...
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const input = form.querySelector('input') as HTMLInputElement;
                  const text = input?.value?.trim();
                  
                  if (text) {
                    console.log('Form submitted with text:', text);
                    handleTextInput(text);
                    input.value = '';
                  } else {
                    console.warn('Form submitted with empty text');
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  placeholder={isConnected ? "Ask a question..." : "Connecting..."}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-black disabled:bg-gray-100 disabled:cursor-not-allowed"
                  disabled={!isConnected}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <button
                  type="submit"
                  disabled={!isConnected}
                  className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  Send
                </button>
              </form>
            </div>

            {/* Status */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h2 className="text-xl font-semibold mb-4">Status</h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Connection:</span>
                  <span className={isConnected ? 'text-green-600' : 'text-red-600'}>
                    {isConnected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Audio:</span>
                  <span className={isPlaying ? 'text-blue-600' : 'text-gray-400'}>
                    {isPlaying ? 'Playing' : 'Idle'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Pages:</span>
                  <span className="text-gray-800 font-semibold">
                    {pages.length}
                  </span>
                </div>
              </div>
            </div>

            {/* QR Code for Phone Upload */}
            {isConnected && websocketSessionId && (
              <div className="bg-white rounded-lg shadow-lg p-6">
                <h2 className="text-xl font-semibold mb-4">Upload from Phone</h2>
                <p className="text-sm text-gray-600 mb-4">
                  Scan this QR code with your phone to upload a problem image. The explanation will appear on this screen.
                </p>
                {(() => {
                  // Construct the upload URL using token instead of sessionId
                  let uploadUrl: string;
                  const token = uploadToken || uploadTokenRef.current;
                  
                  if (!token) {
                    // If no token, try requesting it again
                    const client = wsClientRef.current;
                    if (client && client.isConnected() && websocketSessionId) {
                      console.log('[Explain Page] No token available, requesting new token');
                      client.emit('generate-upload-token');
                    }
                    return (
                      <div className="text-center p-4">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-2"></div>
                        <p className="text-sm text-gray-600">Generating upload link...</p>
                        <p className="text-xs text-gray-400 mt-1">Session ID: {websocketSessionId ? websocketSessionId.substring(0, 8) + '...' : 'none'}</p>
                      </div>
                    );
                  }
                  
                  if (typeof window === 'undefined') {
                    uploadUrl = `/upload/${token}`;
                  } else {
                    // Use NEXT_PUBLIC_URL if available (for production)
                    const publicUrl = process.env.NEXT_PUBLIC_URL;
                    if (publicUrl && publicUrl.trim()) {
                      const baseUrl = publicUrl.trim().replace(/\/$/, '');
                      uploadUrl = `${baseUrl}/upload/${token}`;
                    } else {
                      // Fallback to current origin
                      uploadUrl = `${window.location.origin}/upload/${token}`;
                    }
                  }
                  
                  console.log('[Explain Page] QR Code URL:', uploadUrl);
                  console.log('[Explain Page] Upload token:', token ? `${token.substring(0, 8)}...` : 'missing');
                  console.log('[Explain Page] Window origin:', typeof window !== 'undefined' ? window.location.origin : 'N/A');
                  
                  return <QRCodeGenerator uploadUrl={uploadUrl} />;
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
