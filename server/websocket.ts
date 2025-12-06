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
            roughJSData: response.roughJSData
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
              roughJSData: i === steps.length - 1 ? response.roughJSData : undefined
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
      console.log('Text input received:', text);
      const session = sessions.get(sessionId);
      if (!session) {
        console.error('No session found for text input');
        socket.emit('error', { message: 'Session not found. Please refresh the page.' });
        return;
      }

      if (!text || typeof text !== 'string' || !text.trim()) {
        console.warn('Invalid text input:', text);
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
        console.log('[text-input] Processing text input, conversation history length:', session.conversationHistory.length);
        console.log('[text-input] Question:', text.trim().substring(0, 100));

        let response;
        try {
          response = await tutorService.getResponse(
            session.conversationHistory,
            session.currentExplanation
          );
          console.log('[text-input] Got response from tutorService, text length:', response.text?.length || 0);
        } catch (tutorError) {
          console.error('[text-input] TutorService error:', tutorError);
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
          roughJSData: response.roughJSData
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
          roughJSData: response.roughJSData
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
      // Capture the socket reference to ensure we emit to the correct socket
      const targetSocket = socket;
      const targetSessionId = sessionId;
      
      console.log('[image-upload] Event received on socket:', targetSessionId);
      console.log('[image-upload] Event data:', imageData);
      console.log('[image-upload] Socket connected:', targetSocket.connected);
      console.log('[image-upload] Socket ID:', targetSocket.id);
      console.log('[image-upload] Target session ID:', targetSessionId);
      
      const session = sessions.get(targetSessionId);
      if (!session) {
        console.error('[image-upload] No session found for sessionId:', targetSessionId);
        console.error('[image-upload] Available sessions:', Array.from(sessions.keys()));
        return;
      }
      console.log('[image-upload] Session found, proceeding with image analysis');

      try {
        console.log('[image-upload] Processing image upload...');
        
        // Convert relative URL to full URL if needed
        let imageUrl = imageData.url;
        let fullImageUrl = imageUrl; // Store full URL for history
        if (imageUrl.startsWith('/')) {
          // Get the backend URL from environment or default to localhost
          const backendUrl = process.env.NEXT_PUBLIC_ORIGIN || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
          fullImageUrl = `${backendUrl}${imageUrl}`;
          imageUrl = fullImageUrl;
        }
        
        console.log('[image-upload] Analyzing image at URL:', imageUrl);
        
        const response = await tutorService.analyzeImage(imageUrl);
        console.log('[image-upload] Image analysis complete, problem length:', response.problem?.length, 'solution length:', response.solution?.length);
        console.log('[image-upload] Diagram data (roughJSData):', response.roughJSData ? {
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
          console.error('[image-upload] ERROR: Both problem and solution are empty!');
          console.error('[image-upload] Response:', {
            hasProblem: !!response.problem,
            hasSolution: !!response.solution,
            problemType: typeof response.problem,
            solutionType: typeof response.solution,
            allKeys: Object.keys(response)
          });
          socket.emit('error', {
            message: 'Failed to analyze image: No explanation text generated',
            details: 'The AI service did not return a valid explanation'
          });
          return;
        }
        
        const explanationText = problemText && solutionText 
          ? `${problemText}\n\n${solutionText}`
          : problemText || solutionText;
        
        console.log('[image-upload] Explanation text created:', {
          length: explanationText.length,
          problemLength: problemText.length,
          solutionLength: solutionText.length,
          preview: explanationText.substring(0, 200) + '...'
        });
        
        if (!explanationText || explanationText.trim().length === 0) {
          console.error('[image-upload] ERROR: Explanation text is empty after construction!');
          socket.emit('error', {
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
          console.log('[image-upload] Starting audio generation process...');
          try {
            console.log('[image-upload] Calling generateFullAudio, text length:', explanationText.length);
            fullAudioBuffer = await generateFullAudio(explanationText);
            console.log('[image-upload] generateFullAudio returned, buffer size:', fullAudioBuffer.length);
            audioDuration = await getAudioDuration(fullAudioBuffer);
            console.log('[image-upload] Audio generated successfully, duration:', audioDuration, 'seconds, buffer size:', fullAudioBuffer.length);
          } catch (audioError: any) {
            console.error('[image-upload] Audio generation failed:', audioError);
            console.error('[image-upload] Error details:', {
              message: audioError?.message,
              stack: audioError?.stack,
              name: audioError?.name,
              code: audioError?.code
            });
            // Continue without audio - don't fail the entire image analysis
            // Estimate duration based on text length for progressive reveal
            audioDuration = Math.max(5, explanationText.length / 10); // Rough estimate: 10 chars per second
            fullAudioBuffer = Buffer.alloc(0);
            console.log('[image-upload] Continuing without audio, estimated duration:', audioDuration);
            
            // Send a warning to the client
            socket.emit('warning', { 
              message: 'Audio generation failed. Explanation will be shown without voiceover.',
              details: audioError instanceof Error ? audioError.message : 'Unknown error'
            });
          }
        } else {
          console.log('[image-upload] Audio disabled by user preference, skipping audio generation');
          audioDuration = Math.max(5, explanationText.length / 10);
          fullAudioBuffer = Buffer.alloc(0);
        }
        
        // Parse drawing cues with proper timestamps
        const drawingCues = parseDrawingCuesFromText(explanationText, audioDuration);
        
        // Send full explanation with audio duration for progressive reveal
        console.log('[image-upload] Emitting explanation with diagram:', !!response.roughJSData);
        if (response.roughJSData) {
          console.log('[image-upload] Diagram details:', {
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
          roughJSData: response.roughJSData, // Include diagram if generated
          problem: response.problem, // Include problem text for history
          imageUrl: fullImageUrl // Include full image URL for history display
        };
        
        // Ensure we're emitting to the correct socket (the one that received the image-upload)
        console.log('[image-upload] Emitting explanation to socket:', targetSessionId);
        console.log('[image-upload] Target socket ID:', targetSocket.id);
        console.log('[image-upload] Target socket connected:', targetSocket.connected);
        console.log('[image-upload] Explanation text length:', explanationText.length);
        console.log('[image-upload] Verifying socket match - targetSessionId:', targetSessionId, 'targetSocket.id:', targetSocket.id);
        
        // Double-check that we're using the correct socket
        let finalSocket = targetSocket;
        if (targetSocket.id !== targetSessionId) {
          console.error('[image-upload] WARNING: Socket ID mismatch! targetSessionId:', targetSessionId, 'targetSocket.id:', targetSocket.id);
          // Try to find the correct socket
          const correctSocket = io.sockets.sockets.get(targetSessionId);
          if (correctSocket && correctSocket.connected) {
            console.log('[image-upload] Found correct socket, using it instead');
            finalSocket = correctSocket;
          } else {
            console.error('[image-upload] Correct socket not found, using original socket');
            finalSocket = targetSocket;
          }
        }
        
        // Verify socket is still connected before emitting
        if (!finalSocket.connected) {
          console.error('[image-upload] ERROR: Socket is not connected! Cannot emit explanation.');
          console.error('[image-upload] Socket ID:', finalSocket.id);
          console.error('[image-upload] Socket disconnected:', finalSocket.disconnected);
          return; // Don't emit if socket is disconnected
        }
        
        console.log('[image-upload] ===== EMITTING EXPLANATION =====');
        console.log('[image-upload] Target socket ID:', finalSocket.id);
        console.log('[image-upload] Target session ID:', targetSessionId);
        console.log('[image-upload] Socket connected:', finalSocket.connected);
        console.log('[image-upload] Explanation payload:', {
          hasText: !!explanationPayload.text,
          textLength: explanationPayload.text?.length,
          hasImageUrl: !!explanationPayload.imageUrl,
          imageUrl: explanationPayload.imageUrl,
          hasProblem: !!explanationPayload.problem,
          audioDuration: explanationPayload.audioDuration,
          hasRoughJS: !!explanationPayload.roughJSData
        });
        
        finalSocket.emit('explanation', explanationPayload);
        
        console.log('[image-upload] ===== EXPLANATION EMITTED SUCCESSFULLY =====');
        console.log('[image-upload] Explanation event emitted to socket:', finalSocket.id);
        
        // Stream audio with proper timing (only if we have audio and audio is enabled)
        console.log('[image-upload] Checking audio buffer, length:', fullAudioBuffer.length);
        if (fullAudioBuffer.length > 0 && audioEnabled) {
          try {
            console.log('[image-upload] Starting audio stream, buffer size:', fullAudioBuffer.length);
            session.isSpeaking = true;
            console.log('[image-upload] Starting audio stream with TTS fallback chain...');
            // Use TTS with fallback chain: ElevenLabs → Kokoro → Google TTS
            const audioStream = getTtsStream(explanationText);
            console.log('[image-upload] Got audio stream for streaming');
            
            let chunkIndex = 0;
            let totalBytes = 0;
            const totalSize = fullAudioBuffer.length;
            
            console.log('[image-upload] Streaming audio chunks, total size:', totalSize);
            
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
              
              // Log progress every 5 chunks
              if (chunkIndex % 5 === 0) {
                console.log('[image-upload] Audio streaming progress:', chunkIndex, 'chunks,', totalBytes, '/', totalSize, 'bytes');
              }
            }
            
            console.log('[image-upload] Audio streaming complete, total chunks:', chunkIndex);
            session.isSpeaking = false;
          } catch (audioStreamError: any) {
            console.error('[image-upload] Error streaming audio:', audioStreamError);
            console.error('[image-upload] Audio stream error details:', {
              message: audioStreamError?.message,
              stack: audioStreamError?.stack,
              name: audioStreamError?.name,
              code: audioStreamError?.code
            });
            session.isSpeaking = false;
            // Don't fail the entire request - explanation is already sent
            socket.emit('warning', {
              message: 'Audio streaming failed',
              details: audioStreamError instanceof Error ? audioStreamError.message : 'Unknown error'
            });
          }
        } else {
          console.log('[image-upload] No audio buffer, skipping audio stream. Audio generation may have failed.');
          console.log('[image-upload] Explanation text length:', explanationText.length);
          console.log('[image-upload] fullAudioBuffer is empty, this means audio generation failed or returned empty');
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
        
      } catch (error) {
        console.error('[image-upload] Error analyzing image:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error('[image-upload] Full error details:', error);
        console.error('[image-upload] Error stack:', error instanceof Error ? error.stack : 'No stack trace');
        
        // Provide more helpful error message for 401
        let userMessage = errorMessage;
        if (errorMessage.includes('401') || errorMessage.includes('invalid') || errorMessage.includes('expired')) {
          userMessage = 'OpenAI API key is invalid or expired. Please check your OPENAI_API_KEY in the .env file and restart the server.';
        }
        
        console.error('[image-upload] Sending error to client:', userMessage);
        socket.emit('error', { 
          message: `Failed to analyze image: ${userMessage}`,
          details: errorMessage
        });
        console.error('[image-upload] Error event emitted to socket:', sessionId);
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
          roughJSData: clarification.roughJSData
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

