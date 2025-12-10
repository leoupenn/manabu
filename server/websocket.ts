import { Server as SocketIOServer } from 'socket.io';
import { TutorMessage, WebSocketMessage, SessionState } from './types';
import { tutorService } from '../services/tutorService';
import { elevenlabsService } from '../services/elevenlabsService';
import { kokoroTtsService } from '../services/kokoroTtsService';
import { backupTtsService } from '../services/backupTtsService';
import { pythonBridge, DrawingCue } from './python-bridge';
import { getAuthUser } from '../server/auth';
import { createUploadToken, revokeTokensForSession } from './token-manager';
import { userDb } from '../server/database';

const sessions = new Map<string, SessionState>();

// Store reference to io for use in processImageUpload
let ioInstance: SocketIOServer | null = null;

/**
 * Get the full backend URL for constructing image URLs
 * Tries multiple environment variables that hosting platforms provide
 */
function getBackendUrl(): string {
  // Try multiple sources for the backend URL (in order of preference)
  let backendUrl: string | null = null;
  
  if (process.env.BACKEND_URL) {
    backendUrl = process.env.BACKEND_URL;
  } else if (process.env.API_URL) {
    backendUrl = process.env.API_URL;
  } else if (process.env.RENDER_EXTERNAL_URL) {
    backendUrl = process.env.RENDER_EXTERNAL_URL;
  } else if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    backendUrl = `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  } else if (process.env.FLY_APP_NAME) {
    backendUrl = `https://${process.env.FLY_APP_NAME}.fly.dev`;
  } else if (process.env.HEROKU_APP_NAME) {
    backendUrl = `https://${process.env.HEROKU_APP_NAME}.herokuapp.com`;
  } else if (process.env.VERCEL_URL) {
    backendUrl = `https://${process.env.VERCEL_URL}`;
  } else if (process.env.NEXT_PUBLIC_API_URL) {
    backendUrl = process.env.NEXT_PUBLIC_API_URL;
  }
  
  // If no URL found, check if we're in production and log a warning
  if (!backendUrl || backendUrl.trim() === '' || backendUrl === 'undefined') {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[getBackendUrl] WARNING: No backend URL configured in production! Using localhost fallback.');
      console.warn('[getBackendUrl] Please set BACKEND_URL or API_URL environment variable.');
    }
    // Fallback to localhost for development
    const port = process.env.PORT || '3001';
    backendUrl = `http://localhost:${port}`;
  }
  
  // Remove trailing slash and ensure it's a valid URL
  const cleanUrl = backendUrl.trim().replace(/\/$/, '');
  
  // Validate URL format
  if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
    console.error('[getBackendUrl] ERROR: Invalid URL format:', cleanUrl);
    console.error('[getBackendUrl] Falling back to localhost:3001');
    return 'http://localhost:3001';
  }
  
  console.log('[getBackendUrl] Using backend URL:', cleanUrl);
  return cleanUrl;
}

/**
 * Process image upload and emit explanation to the correct socket
 * This function can be called directly from HTTP endpoints or from socket handlers
 */
export async function processImageUpload(
  sessionId: string,
  imageData: { url: string; filename: string },
  targetSocket?: any,
  generateDiagram?: boolean
): Promise<void> {
  console.log('[processImageUpload] ===== STARTING IMAGE PROCESSING =====');
  console.log('[processImageUpload] Session ID:', sessionId);
  console.log('[processImageUpload] Image data:', imageData);
  
  if (!ioInstance) {
    throw new Error('WebSocket server not initialized. Call setupWebSocket first.');
  }
  
  // Get the correct socket - use provided socket or find by sessionId
  let finalSocket = targetSocket;
  if (!finalSocket) {
    finalSocket = ioInstance.sockets.sockets.get(sessionId);
  }
  
  if (!finalSocket) {
    console.error('[processImageUpload] Socket not found for sessionId:', sessionId);
    console.error('[processImageUpload] Available sockets:', Array.from(ioInstance.sockets.sockets.keys()));
    throw new Error(`Socket not found for sessionId: ${sessionId}`);
  }
  
  if (!finalSocket.connected) {
    console.error('[processImageUpload] Socket is not connected:', sessionId);
    throw new Error(`Socket ${sessionId} is not connected`);
  }
  
  console.log('[processImageUpload] Using socket:', finalSocket.id);
  console.log('[processImageUpload] Socket connected:', finalSocket.connected);
  
  const session = sessions.get(sessionId);
  if (!session) {
    console.error('[processImageUpload] No session found for sessionId:', sessionId);
    console.error('[processImageUpload] Available sessions:', Array.from(sessions.keys()));
    throw new Error(`Session not found for sessionId: ${sessionId}`);
  }
  console.log('[processImageUpload] Session found, proceeding with image analysis');

  try {
    console.log('[processImageUpload] Processing image upload...');
    
    // Convert relative URL to full URL if needed
    let imageUrl = imageData.url;
    let fullImageUrl = imageUrl; // Store full URL for history
    
    // Validate that we have a valid URL
    if (!imageUrl || imageUrl.trim() === '' || imageUrl === 'undefined') {
      throw new Error('Invalid image URL: URL is empty or undefined');
    }
    
    // Always ensure we have a full URL for storage in history
    if (imageUrl.startsWith('/')) {
      // Get the backend URL from environment
      const backendUrl = getBackendUrl();
      
      // Validate backend URL
      if (!backendUrl || backendUrl === 'undefined' || (!backendUrl.startsWith('http://') && !backendUrl.startsWith('https://'))) {
        console.error('[processImageUpload] ERROR: Invalid backend URL:', backendUrl);
        throw new Error(`Invalid backend URL configuration: ${backendUrl}. Please set BACKEND_URL or API_URL environment variable.`);
      }
      
      fullImageUrl = `${backendUrl}${imageUrl}`;
      imageUrl = fullImageUrl;
      console.log('[processImageUpload] Converted relative URL to full URL:', fullImageUrl);
    } else if (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
      // If it's not a relative path and not a full URL, it might be just a filename
      // Try to construct a full URL
      const backendUrl = getBackendUrl();
      
      // Validate backend URL
      if (!backendUrl || backendUrl === 'undefined' || (!backendUrl.startsWith('http://') && !backendUrl.startsWith('https://'))) {
        console.error('[processImageUpload] ERROR: Invalid backend URL:', backendUrl);
        throw new Error(`Invalid backend URL configuration: ${backendUrl}. Please set BACKEND_URL or API_URL environment variable.`);
      }
      
      fullImageUrl = `${backendUrl}/uploads/${imageUrl}`;
      imageUrl = fullImageUrl;
      console.log('[processImageUpload] Constructed full URL from filename:', fullImageUrl);
    }
    
    // Final validation of the constructed URL
    if (!imageUrl || imageUrl === 'undefined' || (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://'))) {
      console.error('[processImageUpload] ERROR: Final image URL is invalid:', imageUrl);
      throw new Error(`Invalid image URL after construction: ${imageUrl}`);
    }
    
    console.log('[processImageUpload] Final image URL for analysis:', imageUrl);
    console.log('[processImageUpload] Full image URL for history:', fullImageUrl);
    
    console.log('[processImageUpload] Analyzing image at URL:', imageUrl);
    console.log('[processImageUpload] Generate diagram flag:', generateDiagram);
    
    const response = await tutorService.analyzeImage(imageUrl, generateDiagram);
    console.log('[processImageUpload] Image analysis complete, problem length:', response.problem?.length, 'solution length:', response.solution?.length);
    console.log('[processImageUpload] Diagram data (roughJSData):', response.roughJSData ? {
      hasData: true,
      shapesCount: response.roughJSData.shapes?.length || 0,
      canvasWidth: response.roughJSData.canvasWidth,
      canvasHeight: response.roughJSData.canvasHeight
    } : 'No diagram data');
    
    // Create explanation from image analysis
    // Ensure both problem and solution are strings
    const problemText = response.problem || '';
    const solutionText = response.solution || '';
    
    if (!problemText && !solutionText) {
      console.error('[processImageUpload] ERROR: Both problem and solution are empty!');
      console.error('[processImageUpload] Response:', {
        hasProblem: !!response.problem,
        hasSolution: !!response.solution,
        problemType: typeof response.problem,
        solutionType: typeof response.solution,
        allKeys: Object.keys(response)
      });
      finalSocket.emit('error', {
        message: 'Failed to analyze image: No explanation text generated',
        details: 'The AI service did not return a valid explanation'
      });
      return;
    }
    
    const explanationText = problemText && solutionText 
      ? `${problemText}\n\n${solutionText}`
      : problemText || solutionText;
    
    console.log('[processImageUpload] Explanation text created:', {
      length: explanationText.length,
      problemLength: problemText.length,
      solutionLength: solutionText.length,
      preview: explanationText.substring(0, 200) + '...'
    });
    
    if (!explanationText || explanationText.trim().length === 0) {
      console.error('[processImageUpload] ERROR: Explanation text is empty after construction!');
      finalSocket.emit('error', {
        message: 'Failed to analyze image: Empty explanation text',
        details: 'The explanation text could not be generated'
      });
      return;
    }
    
    // Generate full audio first to get duration (only if audio is enabled)
    let fullAudioBuffer: Buffer;
    let audioDuration: number;
    const audioEnabled = (session as any).audioEnabled !== false; // Default to true if not set
    
    if (audioEnabled) {
      console.log('[processImageUpload] Starting audio generation process...');
      try {
        console.log('[processImageUpload] Calling generateFullAudio, text length:', explanationText.length);
        fullAudioBuffer = await generateFullAudio(explanationText);
        console.log('[processImageUpload] generateFullAudio returned, buffer size:', fullAudioBuffer.length);
        audioDuration = await getAudioDuration(fullAudioBuffer);
        console.log('[processImageUpload] Audio generated successfully, duration:', audioDuration, 'seconds, buffer size:', fullAudioBuffer.length);
      } catch (audioError: any) {
        console.error('[processImageUpload] Audio generation failed:', audioError);
        console.error('[processImageUpload] Error details:', {
          message: audioError?.message,
          stack: audioError?.stack,
          name: audioError?.name,
          code: audioError?.code
        });
        // Continue without audio - don't fail the entire image analysis
        // Estimate duration based on text length for progressive reveal
        audioDuration = Math.max(5, explanationText.length / 10); // Rough estimate: 10 chars per second
        fullAudioBuffer = Buffer.alloc(0);
        console.log('[processImageUpload] Continuing without audio, estimated duration:', audioDuration);
        
        // Send a warning to the client
        finalSocket.emit('warning', { 
          message: 'Audio generation failed. Explanation will be shown without voiceover.',
          details: audioError instanceof Error ? audioError.message : 'Unknown error'
        });
      }
    } else {
      console.log('[processImageUpload] Audio disabled by user preference, skipping audio generation');
      audioDuration = Math.max(5, explanationText.length / 10);
      fullAudioBuffer = Buffer.alloc(0);
    }
    
    // Parse drawing cues with proper timestamps
    const drawingCues = parseDrawingCuesFromText(explanationText, audioDuration);
    
    // Send full explanation with audio duration for progressive reveal
    console.log('[processImageUpload] Emitting explanation with diagram:', !!response.roughJSData);
    if (response.roughJSData) {
      console.log('[processImageUpload] Diagram details:', {
        shapesCount: response.roughJSData.shapes?.length || 0,
        firstShape: response.roughJSData.shapes?.[0]?.type || 'none'
      });
    }
    
    const explanationPayload = {
      text: explanationText,
      latex: response.latex,
      step: 1,
      isComplete: true,
      drawingCues: drawingCues,
      audioDuration: audioDuration,
      roughJSData: response.roughJSData, // Include diagram if generated (Claude)
      diagramImageUrl: response.diagramImageUrl, // Include DALL-E image if generated
      problem: response.problem, // Include problem text for history
      imageUrl: fullImageUrl // Include full image URL for history display
    };
    
    // Ensure we're emitting to the correct socket (the one that received the image-upload)
    // CRITICAL: We must use the socket that matches the targetSessionId from the token
    console.log('[processImageUpload] ===== PREPARING TO EMIT EXPLANATION =====');
    console.log('[processImageUpload] Target session ID:', sessionId);
    console.log('[processImageUpload] Final socket ID:', finalSocket.id);
    console.log('[processImageUpload] Socket match verified:', finalSocket.id === sessionId);
    console.log('[processImageUpload] Socket connected:', finalSocket.connected);
    console.log('[processImageUpload] Explanation payload summary:', {
      hasText: !!explanationPayload.text,
      textLength: explanationPayload.text?.length,
      textPreview: explanationPayload.text?.substring(0, 100) + '...',
      hasImageUrl: !!explanationPayload.imageUrl,
      imageUrl: explanationPayload.imageUrl,
      hasProblem: !!explanationPayload.problem,
      problemPreview: explanationPayload.problem?.substring(0, 100),
      audioDuration: explanationPayload.audioDuration,
      hasRoughJS: !!explanationPayload.roughJSData
    });
    
    // Verify socket is still connected before emitting
    if (!finalSocket.connected) {
      console.error('[processImageUpload] ===== SOCKET NOT CONNECTED =====');
      console.error('[processImageUpload] Socket ID:', finalSocket.id);
      console.error('[processImageUpload] Socket disconnected:', finalSocket.disconnected);
      throw new Error(`Socket ${finalSocket.id} is not connected`);
    }
    
    console.log('[processImageUpload] ===== EMITTING EXPLANATION =====');
    
    // Emit to the verified correct socket
    finalSocket.emit('explanation', explanationPayload);
    
    console.log('[processImageUpload] ===== EXPLANATION EMITTED SUCCESSFULLY =====');
    console.log('[processImageUpload] Explanation sent to socket:', finalSocket.id);
    console.log('[processImageUpload] This socket should be the computer, not the phone');
    
    // Stream audio with proper timing (only if we have audio and audio is enabled)
    console.log('[processImageUpload] Checking audio buffer, length:', fullAudioBuffer.length);
    if (fullAudioBuffer.length > 0 && audioEnabled) {
      try {
        console.log('[processImageUpload] Starting audio stream, buffer size:', fullAudioBuffer.length);
        session.isSpeaking = true;
        console.log('[processImageUpload] Starting audio stream with TTS fallback chain...');
        // Use TTS with fallback chain: ElevenLabs → Kokoro → Google TTS
        const audioStream = getTtsStream(explanationText);
        console.log('[processImageUpload] Got audio stream for streaming');
        
        let chunkIndex = 0;
        let totalBytes = 0;
        const totalSize = fullAudioBuffer.length;
        
        console.log('[processImageUpload] Streaming audio chunks, total size:', totalSize);
        
        // Stream audio chunks with timing information
        for await (const chunk of audioStream) {
          totalBytes += chunk.length;
          // Estimate timestamp based on bytes processed
          const estimatedTime = (totalBytes / totalSize) * audioDuration;
          
          // Convert Buffer to ArrayBuffer for proper Socket.IO binary serialization
          const audioData = new Uint8Array(chunk);
          
          finalSocket.emit('audio-output', {
            chunk: audioData.buffer,
            timestamp: estimatedTime,
            index: chunkIndex++
          });
          
          // Log progress every 5 chunks
          if (chunkIndex % 5 === 0) {
            console.log('[processImageUpload] Audio streaming progress:', chunkIndex, 'chunks,', totalBytes, '/', totalSize, 'bytes');
          }
        }
        
        console.log('[processImageUpload] Audio streaming complete, total chunks:', chunkIndex);
        session.isSpeaking = false;
      } catch (audioStreamError: any) {
        console.error('[processImageUpload] Error streaming audio:', audioStreamError);
        console.error('[processImageUpload] Audio stream error details:', {
          message: audioStreamError?.message,
          stack: audioStreamError?.stack,
          name: audioStreamError?.name,
          code: audioStreamError?.code
        });
        session.isSpeaking = false;
        // Don't fail the entire request - explanation is already sent
        finalSocket.emit('warning', {
          message: 'Audio streaming failed',
          details: audioStreamError instanceof Error ? audioStreamError.message : 'Unknown error'
        });
      }
    } else {
      console.log('[processImageUpload] No audio buffer, skipping audio stream. Audio generation may have failed.');
      console.log('[processImageUpload] Explanation text length:', explanationText.length);
      console.log('[processImageUpload] fullAudioBuffer is empty, this means audio generation failed or returned empty');
    }
    
    // Add to conversation history
    const explanation: TutorMessage = {
      type: 'explanation',
      content: explanationText,
      latex: response.latex,
      timestamp: Date.now()
    };
    session.conversationHistory.push(explanation);
    session.currentExplanation = explanationText;
    
    console.log('[processImageUpload] ===== IMAGE PROCESSING COMPLETE =====');
  } catch (error) {
    console.error('[processImageUpload] Error analyzing image:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[processImageUpload] Full error details:', error);
    console.error('[processImageUpload] Error stack:', error instanceof Error ? error.stack : 'No stack trace');
    
    // Provide more helpful error message for 401
    let userMessage = errorMessage;
    if (errorMessage.includes('401') || errorMessage.includes('invalid') || errorMessage.includes('expired')) {
      userMessage = 'OpenAI API key is invalid or expired. Please check your OPENAI_API_KEY in the .env file and restart the server.';
    }
    
    console.error('[processImageUpload] Sending error to client:', userMessage);
    finalSocket.emit('error', { 
      message: `Failed to analyze image: ${userMessage}`,
      details: errorMessage
    });
    console.error('[processImageUpload] Error event emitted to socket:', sessionId);
    throw error; // Re-throw so caller knows it failed
  }
}

/**
 * Generate full audio buffer to calculate duration
 * Tries ElevenLabs first, then Kokoro TTS, then falls back to Google TTS
 */
async function generateFullAudio(text: string): Promise<Buffer> {
  console.log('[generateFullAudio] Starting audio generation, text length:', text.length);
  const chunks: Buffer[] = [];
  
  // Try ElevenLabs first (if API key is configured)
  if (process.env.ELEVENLABS_API_KEY) {
    try {
      console.log('[generateFullAudio] Trying ElevenLabs TTS...');
      const elevenLabsStream = elevenlabsService.textToSpeech(text);
      let chunkCount = 0;
      for await (const chunk of elevenLabsStream) {
        chunks.push(chunk);
        chunkCount++;
        if (chunkCount % 10 === 0) {
          console.log(`[generateFullAudio] Received ${chunkCount} chunks from ElevenLabs, total size: ${Buffer.concat(chunks).length} bytes`);
        }
      }
      const finalBuffer = Buffer.concat(chunks);
      console.log(`[generateFullAudio] ElevenLabs TTS audio generation complete, ${chunkCount} chunks, total size: ${finalBuffer.length} bytes`);
      return finalBuffer;
    } catch (elevenLabsError: any) {
      console.warn('[generateFullAudio] ElevenLabs TTS failed:', elevenLabsError.message);
      console.log('[generateFullAudio] Falling back to Kokoro TTS...');
    }
  } else {
    console.log('[generateFullAudio] ElevenLabs API key not configured, trying Kokoro TTS...');
  }
  
  // Try Kokoro TTS second
  try {
    const isKokoroAvailable = await kokoroTtsService.isAvailable();
    if (isKokoroAvailable) {
      console.log('[generateFullAudio] Using Kokoro TTS...');
      const kokoroStream = kokoroTtsService.textToSpeech(text);
      let chunkCount = 0;
      for await (const chunk of kokoroStream) {
        chunks.push(chunk);
        chunkCount++;
        if (chunkCount % 10 === 0) {
          console.log(`[generateFullAudio] Received ${chunkCount} chunks from Kokoro, total size: ${Buffer.concat(chunks).length} bytes`);
        }
      }
      const finalBuffer = Buffer.concat(chunks);
      console.log(`[generateFullAudio] Kokoro TTS audio generation complete, ${chunkCount} chunks, total size: ${finalBuffer.length} bytes`);
      return finalBuffer;
    } else {
      console.log('[generateFullAudio] Kokoro TTS not available, falling back to Google TTS...');
    }
  } catch (kokoroError: any) {
    console.warn('[generateFullAudio] Kokoro TTS failed:', kokoroError.message);
    console.log('[generateFullAudio] Falling back to Google TTS...');
  }
  
  // Fall back to Google TTS (backup)
  try {
    console.log('[generateFullAudio] Using Google TTS as backup provider...');
    const backupStream = backupTtsService.textToSpeech(text);
    console.log('[generateFullAudio] Got backup TTS audio stream, iterating chunks...');
    let chunkCount = 0;
    for await (const chunk of backupStream) {
      chunks.push(chunk);
      chunkCount++;
      if (chunkCount % 10 === 0) {
        console.log(`[generateFullAudio] Received ${chunkCount} chunks from backup, total size: ${Buffer.concat(chunks).length} bytes`);
      }
    }
    const finalBuffer = Buffer.concat(chunks);
    console.log(`[generateFullAudio] Backup TTS audio generation complete, ${chunkCount} chunks, total size: ${finalBuffer.length} bytes`);
    return finalBuffer;
  } catch (backupError: any) {
    console.error('[generateFullAudio] All TTS providers failed. Last error:', backupError.message);
    throw new Error(`All TTS providers failed. Last error: ${backupError.message}`);
  }
}

/**
 * Get audio duration from buffer (approximate)
 */
async function getAudioDuration(audioBuffer: Buffer): Promise<number> {
  // Estimate: MP3 at 128kbps is roughly 1KB per second
  // This is approximate - in production, use a proper audio decoder
  const estimatedDuration = audioBuffer.length / 16000; // Rough estimate
  return Math.max(estimatedDuration, 5); // Minimum 5 seconds
}

/**
 * Get TTS stream with fallback chain: ElevenLabs → Kokoro → Google TTS
 * Returns an async generator of audio chunks
 */
async function* getTtsStream(text: string): AsyncGenerator<Buffer> {
  // Try ElevenLabs first (if API key is configured)
  if (process.env.ELEVENLABS_API_KEY) {
    try {
      console.log('[getTtsStream] Trying ElevenLabs TTS...');
      yield* elevenlabsService.textToSpeech(text);
      return; // Success, exit early
    } catch (elevenLabsError: any) {
      console.warn('[getTtsStream] ElevenLabs TTS failed:', elevenLabsError.message);
      console.log('[getTtsStream] Falling back to Kokoro TTS...');
    }
  } else {
    console.log('[getTtsStream] ElevenLabs API key not configured, trying Kokoro TTS...');
  }
  
  // Try Kokoro TTS second
  try {
    const isKokoroAvailable = await kokoroTtsService.isAvailable();
    if (isKokoroAvailable) {
      console.log('[getTtsStream] Using Kokoro TTS...');
      yield* kokoroTtsService.textToSpeech(text);
      return; // Success, exit early
    } else {
      console.log('[getTtsStream] Kokoro TTS not available, falling back to Google TTS...');
    }
  } catch (kokoroError: any) {
    console.warn('[getTtsStream] Kokoro TTS failed:', kokoroError.message);
    console.log('[getTtsStream] Falling back to Google TTS...');
  }
  
  // Fall back to Google TTS (backup)
  console.log('[getTtsStream] Using Google TTS as backup provider...');
  yield* backupTtsService.textToSpeech(text);
}

/**
 * Parse drawing cues from LLM response text
 * Extracts timestamped drawing instructions
 */
function parseDrawingCuesFromText(text: string, audioDuration: number): DrawingCue[] {
  const cues: DrawingCue[] = [];
  
  // Pattern: [@timestamp:type:data] or similar
  const cuePattern = /\[@(\d+(?:\.\d+)?):(\w+):([^\]]+)\]/g;
  let match;
  
  while ((match = cuePattern.exec(text)) !== null) {
    const timestamp = parseFloat(match[1]);
    const type = match[2] as DrawingCue['type'];
    const dataStr = match[3];
    
    try {
      const data = JSON.parse(dataStr);
      cues.push({
        timestamp,
        type,
        data
      });
    } catch {
      // Fallback: treat as text
      cues.push({
        timestamp,
        type: 'text',
        data: { text: dataStr }
      });
    }
  }
  
  // If no explicit cues, generate from step markers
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
        }
      });
      stepIndex++;
    }
  }
  
  return cues.sort((a, b) => a.timestamp - b.timestamp);
}

// Helper function to get user preferences from socket
async function getUserPreferencesFromSocket(socket: any): Promise<{ audioEnabled: boolean }> {
  try {
    // Try to get user from auth token in handshake
    const token = socket.handshake.auth?.token;
    if (token) {
      const { getUserFromToken } = await import('../server/auth');
      const user = getUserFromToken(token);
      if (user) {
        const preferences = userDb.getPreferences(user.id);
        console.log('[WebSocket] User preferences loaded:', preferences);
        return preferences;
      }
    }
  } catch (error) {
    console.error('[WebSocket] Error getting user preferences:', error);
  }
  // Default to enabled if we can't get preferences
  return { audioEnabled: true };
}

export function setupWebSocket(io: SocketIOServer) {
  // Store io instance for use in processImageUpload
  ioInstance = io;
  
  io.on('connection', async (socket) => {
    const sessionId = socket.id;
    
    // Get user preferences
    const preferences = await getUserPreferencesFromSocket(socket);
    console.log(`[WebSocket] Client connected: ${sessionId}, audio enabled: ${preferences.audioEnabled}`);
    
    sessions.set(sessionId, {
      sessionId,
      isListening: false,
      isSpeaking: false,
      conversationHistory: [],
      audioEnabled: preferences.audioEnabled
    } as SessionState & { audioEnabled: boolean });

    console.log(`Client connected: ${sessionId}`);

    // Send session ID to client immediately on connection
    socket.emit('session-id', { sessionId });
    console.log(`[WebSocket] Sent session ID to client: ${sessionId}`);
    
    // Also handle explicit request for session ID (in case client needs to re-request)
    socket.on('get-session-id', () => {
      console.log(`[WebSocket] Client requested session ID, sending: ${sessionId}`);
      socket.emit('session-id', { sessionId });
    });

    // Handle student audio input
    socket.on('audio-input', async (data: ArrayBuffer) => {
      const session = sessions.get(sessionId);
      if (!session) return;

      try {
        // Convert audio to text using ElevenLabs STT
        const transcript = await elevenlabsService.speechToText(data);
        
        if (transcript && transcript.trim()) {
          // If AI is speaking, interrupt it
          if (session.isSpeaking) {
            socket.emit('interrupt', { reason: 'student_speaking' });
            session.isSpeaking = false;
          }

          // Add to conversation history
          const message: TutorMessage = {
            type: 'question',
            content: transcript,
            timestamp: Date.now()
          };
          session.conversationHistory.push(message);

          // Get AI response
          const response = await tutorService.getResponse(
            session.conversationHistory,
            session.currentExplanation
          );

          // Add explanation to history
          const explanation: TutorMessage = {
            type: 'explanation',
            content: response.text,
            latex: response.latex,
            timestamp: Date.now(),
            roughJSData: response.roughJSData,
            diagramImageUrl: response.diagramImageUrl
          };
          session.conversationHistory.push(explanation);
          session.currentExplanation = response.text;

          // Split explanation into steps for whiteboard effect
          const steps = response.text.split(/\n(?=Step \d+:|Let me|First|Next|Then|Finally|So|Therefore)/i).filter(s => s.trim());
          
          if (steps.length === 0) steps.push(response.text);
          
          // Send steps one by one
          let fullText = '';
          for (let i = 0; i < steps.length; i++) {
            const step = steps[i].trim();
            if (!step) continue;
            
            fullText += (fullText ? '\n\n' : '') + step;
            
            // Send step update (include diagram data on final step if available)
            socket.emit('explanation', {
              text: fullText,
              latex: response.latex,
              step: i + 1,
              isComplete: i === steps.length - 1,
              roughJSData: i === steps.length - 1 ? response.roughJSData : undefined,
              diagramImageUrl: i === steps.length - 1 ? response.diagramImageUrl : undefined
            });
            
            // Generate and stream audio for this step (only if audio is enabled)
            const audioEnabled = (session as any).audioEnabled !== false; // Default to true if not set
            
            if (audioEnabled) {
              session.isSpeaking = true;
              // Use TTS with fallback chain: ElevenLabs → Kokoro → Google TTS
              console.log('[step-by-step] Starting audio streaming with TTS fallback chain');
              const audioStream = getTtsStream(step);
              
              // Stream audio chunks
              for await (const chunk of audioStream) {
                // Convert Buffer to Uint8Array for proper Socket.IO binary serialization
                const audioData = new Uint8Array(chunk);
                socket.emit('audio-output', audioData.buffer);
              }
              
              session.isSpeaking = false;
            } else {
              console.log('[step-by-step] Audio disabled by user preference, skipping audio');
            }
            
            // Small delay between steps
            if (i < steps.length - 1) {
              await new Promise(resolve => setTimeout(resolve, 300));
            }
          }
          
          session.isSpeaking = false;
          
          // Update with full text
          session.currentExplanation = fullText;
        }
      } catch (error) {
        console.error('Error processing audio input:', error);
        socket.emit('error', { message: 'Failed to process audio' });
      }
    });

    // Handle text input (for testing or fallback)
    socket.on('text-input', async (text: string) => {
      console.log('[text-input] ===== TEXT INPUT RECEIVED =====');
      console.log('[text-input] Text:', text);
      console.log('[text-input] Session ID:', sessionId);
      
      const session = sessions.get(sessionId);
      if (!session) {
        console.error('[text-input] ❌ No session found for text input');
        socket.emit('error', { message: 'Session not found. Please refresh the page.' });
        return;
      }

      if (!text || typeof text !== 'string' || !text.trim()) {
        console.warn('[text-input] ⚠️ Invalid text input:', text);
        socket.emit('error', { message: 'Please enter a valid question.' });
        return;
      }

      try {
        if (session.isSpeaking) {
          socket.emit('interrupt', { reason: 'student_speaking' });
          session.isSpeaking = false;
        }

        const message: TutorMessage = {
          type: 'question',
          content: text.trim(),
          timestamp: Date.now()
        };
        session.conversationHistory.push(message);
        
        console.log('[text-input] ✅ Question added to conversation history');
        console.log('[text-input] Conversation history length:', session.conversationHistory.length);
        console.log('[text-input] Conversation history:', session.conversationHistory.map(m => ({
          type: m.type,
          content: m.content?.substring(0, 50) || 'empty',
          timestamp: m.timestamp
        })));
        console.log('[text-input] Current explanation:', session.currentExplanation?.substring(0, 100) || 'none');

        let response;
        try {
          console.log('[text-input] Calling tutorService.getResponse...');
          response = await tutorService.getResponse(
            session.conversationHistory,
            session.currentExplanation
          );
          console.log('[text-input] ✅ Got response from tutorService');
          console.log('[text-input] Response text length:', response.text?.length || 0);
          console.log('[text-input] Response preview:', response.text?.substring(0, 200) || 'empty');
          console.log('[text-input] Response has diagram:', !!response.roughJSData);
        } catch (tutorError) {
          console.error('[text-input] ===== TUTOR SERVICE ERROR =====');
          console.error('[text-input] Error type:', tutorError?.constructor?.name);
          console.error('[text-input] Error message:', tutorError instanceof Error ? tutorError.message : String(tutorError));
          console.error('[text-input] Error stack:', tutorError instanceof Error ? tutorError.stack : 'N/A');
          throw new Error(`Failed to get response from tutor: ${tutorError instanceof Error ? tutorError.message : String(tutorError)}`);
        }
        
        if (!response || !response.text) {
          throw new Error('Empty response from tutor service');
        }

        const explanation: TutorMessage = {
          type: 'explanation',
          content: response.text,
          latex: response.latex,
          timestamp: Date.now(),
          roughJSData: response.roughJSData,
          diagramImageUrl: response.diagramImageUrl
        };
          session.conversationHistory.push(explanation);
          session.currentExplanation = response.text;

        // Split into steps for whiteboard effect
        // Primary strategy: Split by explicit step markers
        let steps: string[] = [];
        
        // Split by "Step N:" markers first
        const stepPattern = /Step \d+:/gi;
        const stepMatches: RegExpMatchArray[] = [];
        let match;
        while ((match = stepPattern.exec(response.text)) !== null) {
          stepMatches.push(match);
        }
        
        if (stepMatches.length > 0) {
          // Split by step markers
          for (let i = 0; i < stepMatches.length; i++) {
            const startIndex = stepMatches[i].index!;
            const endIndex = i < stepMatches.length - 1 ? stepMatches[i + 1].index! : response.text.length;
            const stepText = response.text.substring(startIndex, endIndex).trim();
            if (stepText) {
              steps.push(stepText);
            }
          }
        } else {
          // Fallback: Split by double newlines (paragraphs)
          const paragraphs = response.text.split(/\n\n+/).filter(p => p.trim());
          if (paragraphs.length > 1) {
            steps = paragraphs;
          } else {
            // Last resort: Use the full text as one step
            steps = [response.text];
          }
        }
        
        // Limit to maximum 6 steps to prevent getting stuck
        if (steps.length > 6) {
          steps = steps.slice(0, 6);
        }
        
        // Ensure we always have at least one step
        if (steps.length === 0) {
          steps = [response.text];
        }
        
        // Generate full audio first to get duration for proper timing (only if audio is enabled)
        let fullAudioBuffer: Buffer;
        let audioDuration: number;
        const audioEnabled = (session as any).audioEnabled !== false; // Default to true if not set
        
        if (audioEnabled) {
          try {
            console.log('[text-input] Generating audio, text length:', response.text.length);
            fullAudioBuffer = await generateFullAudio(response.text);
            audioDuration = await getAudioDuration(fullAudioBuffer);
            console.log('[text-input] Audio generated, duration:', audioDuration, 'seconds');
          } catch (audioError) {
            console.error('[text-input] Audio generation failed:', audioError);
            // Continue without audio - estimate duration
            audioDuration = Math.max(5, response.text.length / 10);
            fullAudioBuffer = Buffer.alloc(0);
            socket.emit('warning', {
              message: 'Audio generation failed. Explanation will be shown without voiceover.',
              details: audioError instanceof Error ? audioError.message : 'Unknown error'
            });
          }
        } else {
          console.log('[text-input] Audio disabled by user preference, skipping audio generation');
          audioDuration = Math.max(5, response.text.length / 10);
          fullAudioBuffer = Buffer.alloc(0);
        }
        
        // Parse drawing cues with proper timestamps based on audio duration
        const drawingCues = parseDrawingCuesFromText(response.text, audioDuration);
        
        // Send full explanation with audio duration for progressive reveal
        socket.emit('explanation', {
          text: response.text,
          latex: response.latex,
          step: steps.length,
          isComplete: true,
          drawingCues: drawingCues,
          audioDuration: audioDuration,
          roughJSData: response.roughJSData,
          diagramImageUrl: response.diagramImageUrl
        });
        
        // Stream audio with proper timing (only if we have audio and audio is enabled)
        if (fullAudioBuffer.length > 0 && audioEnabled) {
          try {
            session.isSpeaking = true;
            console.log('[text-input] Starting audio stream with TTS fallback chain');
            // Use TTS with fallback chain: ElevenLabs → Kokoro → Google TTS
            const audioStream = getTtsStream(response.text);
            
            let chunkIndex = 0;
            let totalBytes = 0;
            const totalSize = fullAudioBuffer.length;
            
            // Stream audio chunks with timing information
            for await (const chunk of audioStream) {
              totalBytes += chunk.length;
              // Estimate timestamp based on bytes processed
              const estimatedTime = (totalBytes / totalSize) * audioDuration;
              
              // Convert Buffer to ArrayBuffer for proper Socket.IO binary serialization
              const audioData = new Uint8Array(chunk);
              
              socket.emit('audio-output', {
                chunk: audioData.buffer,
                timestamp: estimatedTime,
                index: chunkIndex++
              });
            }
            
            session.isSpeaking = false;
            console.log('[text-input] Audio streaming complete');
          } catch (streamError) {
            console.error('[text-input] Audio streaming error:', streamError);
            session.isSpeaking = false;
            // Continue - explanation was already sent
          }
        }
        
        session.currentExplanation = response.text;
      } catch (error) {
        console.error('Error processing text input:', error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorDetails = error instanceof Error ? error.stack : undefined;
        
        console.error('Error details:', {
          message: errorMessage,
          stack: errorDetails,
          type: error?.constructor?.name
        });
        
        // Provide more specific error messages
        let userMessage = 'Failed to process text for typed question';
        if (errorMessage.includes('API key') || errorMessage.includes('OPENAI')) {
          userMessage = 'OpenAI API error. Please check your API key configuration.';
        } else if (errorMessage.includes('ANTHROPIC') || errorMessage.includes('Claude')) {
          userMessage = 'Claude API error. Please check your API key configuration.';
        } else if (errorMessage.includes('ELEVENLABS')) {
          userMessage = 'Audio generation error. Please check your ElevenLabs API key.';
        }
        
        socket.emit('error', { 
          message: userMessage,
          details: errorMessage
        });
      }
    });

    // Handle image upload for problem solving
    socket.on('image-upload', async (imageData: { url: string; filename: string }) => {
      console.log('[image-upload] Event received on socket:', sessionId);
      console.log('[image-upload] Event data:', imageData);
      console.log('[image-upload] Socket connected:', socket.connected);
      console.log('[image-upload] Socket ID:', socket.id);
      
      try {
        await processImageUpload(sessionId, imageData, socket);
      } catch (error) {
        console.error('[image-upload] Error in processImageUpload:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        socket.emit('error', { 
          message: `Failed to process image: ${errorMessage}`,
          details: errorMessage
        });
      }
    });

    // Handle annotation/clarification requests
    socket.on('annotation', async (annotation: { regions: Array<{ path: Array<{ x: number; y: number }>, imageData: string }>, explanation?: string }) => {
      const session = sessions.get(sessionId);
      if (!session) {
        socket.emit('error', { message: 'Session not found' });
        return;
      }

      try {
        // Validate annotation data
        if (!annotation || !annotation.regions || annotation.regions.length === 0) {
          socket.emit('error', { message: 'No annotation regions provided' });
          return;
        }

        console.log('Annotation received:', annotation.regions.length, 'regions');
        
        if (session.isSpeaking) {
          socket.emit('interrupt', { reason: 'student_clarification' });
          session.isSpeaking = false;
        }

        // Extract text from the explanation that corresponds to the drawn regions
        // For now, we'll use the full explanation text, but in the future we could use OCR on the image regions
        const contextText = annotation.explanation || session.currentExplanation || 'The student has highlighted some areas they want clarified.';
        
        const clarification = await tutorService.clarify(
          `The student has drawn ${annotation.regions.length} region(s) on the explanation. They want clarification on these highlighted areas. Context: ${contextText}`,
          session.conversationHistory
        );

        const explanation: TutorMessage = {
          type: 'clarification',
          content: clarification.text,
          latex: clarification.latex,
          timestamp: Date.now()
        };
        session.conversationHistory.push(explanation);

        socket.emit('explanation', {
          text: clarification.text,
          latex: clarification.latex,
          step: clarification.step,
          roughJSData: clarification.roughJSData,
          diagramImageUrl: clarification.diagramImageUrl
        });

        const audioEnabled = (session as any).audioEnabled !== false; // Default to true if not set
        
        if (audioEnabled) {
          session.isSpeaking = true;
          // Use TTS with fallback chain: ElevenLabs → Kokoro → Google TTS
          console.log('[clarification] Starting audio streaming with TTS fallback chain');
          const audioStream = getTtsStream(clarification.text);
          
          for await (const chunk of audioStream) {
            // Convert Buffer to Uint8Array for proper Socket.IO binary serialization
            const audioData = new Uint8Array(chunk);
            socket.emit('audio-output', audioData.buffer);
          }
          
          session.isSpeaking = false;
        } else {
          console.log('[clarification] Audio disabled by user preference, skipping audio');
        }
      } catch (error) {
        console.error('Error processing annotation:', error);
        const errorMessage = error instanceof Error ? error.message : 'Failed to process clarification';
        console.error('Full error details:', error);
        socket.emit('error', { message: errorMessage });
      }
    });

    // Handle listening state changes
    socket.on('listening-state', (state: { isListening: boolean }) => {
      const session = sessions.get(sessionId);
      if (session) {
        session.isListening = state.isListening;
      }
    });

    // Handle upload token generation request
    socket.on('generate-upload-token', () => {
      console.log(`[WebSocket] Token generation requested for session ${sessionId}`);
      const token = createUploadToken(sessionId);
      console.log(`[WebSocket] Generated token: ${token.substring(0, 8)}... (length: ${token.length})`);
      socket.emit('upload-token-generated', { token });
      console.log(`[WebSocket] Sent upload-token-generated event to session ${sessionId}`);
    });

    socket.on('disconnect', () => {
      // Revoke all tokens for this session when it disconnects
      revokeTokensForSession(sessionId);
      sessions.delete(sessionId);
      console.log(`Client disconnected: ${sessionId}, tokens revoked`);
    });
  });
}

