import { sanitizeTextForTTS } from '../lib/ttsSanitizer';
import axios from 'axios';

/**
 * Kokoro TTS Service - High-quality open-source TTS
 * Supports both self-hosted and hosted API endpoints
 * 
 * Kokoro TTS provides natural-sounding voices with multiple options
 * Available voices include: Heart, Bella, Michael, Fenrir, and more
 */
class KokoroTtsService {
  private readonly baseUrl: string;
  private readonly voice: string;
  private readonly language: string;

  constructor() {
    // Default to localhost if self-hosted, or use provided URL
    this.baseUrl = process.env.KOKORO_TTS_API_URL || 'http://localhost:8880/v1';
    // Default voice - can be overridden via environment variable
    // Common voices: Heart, Bella, Michael, Fenrir, af_sky, am_adam, af_sarah
    this.voice = process.env.KOKORO_TTS_VOICE || 'Heart';
    this.language = process.env.KOKORO_TTS_LANGUAGE || 'en';
    
    console.log('[KokoroTTS] Initialized with baseUrl:', this.baseUrl);
    console.log('[KokoroTTS] Default voice:', this.voice);
  }

  /**
   * Generate audio from text using Kokoro TTS
   * Returns audio as Buffer chunks
   * 
   * Kokoro TTS uses OpenAI-compatible API format:
   * POST /v1/audio/speech
   * Body: { text: string, voice: string, language?: string }
   */
  async *textToSpeech(text: string, voice?: string, language?: string): AsyncGenerator<Buffer> {
    try {
      console.log('[KokoroTTS] Starting Kokoro TTS generation, text length:', text.length);
      
      // Sanitize text for TTS
      const sanitizedText = sanitizeTextForTTS(text);
      const textToSpeak = (sanitizedText && sanitizedText.trim().length > 0)
        ? sanitizedText
        : text.replace(/[${}\\]/g, ' ').replace(/\s+/g, ' ').trim();
      
      if (!textToSpeak || textToSpeak.trim().length === 0) {
        throw new Error('No valid text to speak after sanitization');
      }

      // Use provided voice or default
      const selectedVoice = voice || this.voice;
      const selectedLanguage = language || this.language;

      // Kokoro TTS may have character limits, split text if needed
      // Most TTS APIs handle up to 5000 characters, but we'll be conservative
      const maxChunkLength = 4000;
      const textChunks = this.splitTextIntoChunks(textToSpeak, maxChunkLength);
      
      console.log(`[KokoroTTS] Text split into ${textChunks.length} chunks for TTS`);

      // Generate audio for each chunk and combine
      const allAudioChunks: Buffer[] = [];
      
      for (let i = 0; i < textChunks.length; i++) {
        const chunk = textChunks[i];
        try {
          const audioBuffer = await this.generateAudioChunk(chunk, selectedVoice, selectedLanguage, i);
          allAudioChunks.push(audioBuffer);
          
          // Small delay between requests to avoid rate limiting
          if (i < textChunks.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        } catch (chunkError: any) {
          console.warn(`[KokoroTTS] Failed to generate chunk ${i}:`, chunkError.message);
          // Continue with other chunks
        }
      }

      if (allAudioChunks.length === 0) {
        throw new Error('Failed to generate any audio chunks');
      }

      const combinedAudio = Buffer.concat(allAudioChunks);
      console.log(`[KokoroTTS] Audio generated, total size: ${combinedAudio.length} bytes`);

      // Yield audio data in chunks (similar to ElevenLabs format)
      const chunkSize = 8192;
      for (let i = 0; i < combinedAudio.length; i += chunkSize) {
        yield combinedAudio.slice(i, i + chunkSize);
      }
      
      console.log('[KokoroTTS] Audio streaming complete');
    } catch (error: any) {
      console.error('[KokoroTTS] Error generating audio:', error);
      throw new Error(`Kokoro TTS failed: ${error.message}`);
    }
  }

  /**
   * Generate audio for a single text chunk using Kokoro TTS API
   * Kokoro uses OpenAI-compatible format: POST /v1/audio/speech
   */
  private async generateAudioChunk(
    text: string, 
    voice: string, 
    language: string, 
    chunkIndex: number
  ): Promise<Buffer> {
    try {
      // Try OpenAI-compatible endpoint first
      const endpoint = `${this.baseUrl}/audio/speech`;
      
      console.log(`[KokoroTTS] Generating chunk ${chunkIndex}, endpoint: ${endpoint}, voice: ${voice}`);
      
      const requestBody: any = {
        text: text,
        voice: voice
      };

      // Add language if not default English
      if (language && language !== 'en') {
        requestBody.language = language;
      }

      const response = await axios.post(
        endpoint,
        requestBody,
        {
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'audio/mpeg, audio/wav, audio/*'
          },
          responseType: 'arraybuffer',
          timeout: 30000, // 30 second timeout for TTS generation
        }
      );

      if (response.status !== 200) {
        throw new Error(`Kokoro TTS API returned status ${response.status}`);
      }

      const audioBuffer = Buffer.from(response.data);
      console.log(`[KokoroTTS] Chunk ${chunkIndex} generated, size: ${audioBuffer.length} bytes`);
      
      return audioBuffer;
    } catch (error: any) {
      // If OpenAI-compatible endpoint fails, try alternative endpoint format
      if (error.response?.status === 404 || error.code === 'ECONNREFUSED') {
        console.log(`[KokoroTTS] OpenAI-compatible endpoint failed, trying alternative format...`);
        
        // Try alternative endpoint format (some Kokoro servers use different paths)
        try {
          const altEndpoint = `${this.baseUrl}/tts`;
          const altResponse = await axios.post(
            altEndpoint,
            {
              text: text,
              voice: voice,
              language: language
            },
            {
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'audio/mpeg, audio/wav, audio/*'
              },
              responseType: 'arraybuffer',
              timeout: 30000,
            }
          );

          if (altResponse.status === 200) {
            const audioBuffer = Buffer.from(altResponse.data);
            console.log(`[KokoroTTS] Chunk ${chunkIndex} generated via alternative endpoint, size: ${audioBuffer.length} bytes`);
            return audioBuffer;
          }
        } catch (altError: any) {
          console.error(`[KokoroTTS] Alternative endpoint also failed:`, altError.message);
        }
      }
      
      console.error(`[KokoroTTS] Error generating chunk ${chunkIndex}:`, error.message);
      if (error.response) {
        console.error(`[KokoroTTS] Response status:`, error.response.status);
        console.error(`[KokoroTTS] Response data:`, error.response.data?.toString().substring(0, 200));
      }
      throw error;
    }
  }

  /**
   * Split text into chunks that fit within Kokoro TTS limits
   * Tries to split at sentence boundaries for better quality
   */
  private splitTextIntoChunks(text: string, maxLength: number): string[] {
    const chunks: string[] = [];
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
    
    let currentChunk = '';
    for (const sentence of sentences) {
      if ((currentChunk + sentence).length <= maxLength) {
        currentChunk += sentence;
      } else {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
        }
        // If sentence itself is too long, split by words
        if (sentence.length > maxLength) {
          const words = sentence.split(/\s+/);
          let wordChunk = '';
          for (const word of words) {
            if ((wordChunk + ' ' + word).length <= maxLength) {
              wordChunk = (wordChunk ? wordChunk + ' ' : '') + word;
            } else {
              if (wordChunk) chunks.push(wordChunk);
              wordChunk = word;
            }
          }
          if (wordChunk) currentChunk = wordChunk;
        } else {
          currentChunk = sentence;
        }
      }
    }
    
    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }
    
    return chunks.filter(chunk => chunk.length > 0);
  }

  /**
   * Check if Kokoro TTS is available
   * Attempts to connect to the API endpoint
   */
  async isAvailable(): Promise<boolean> {
    try {
      // Try a lightweight health check or just check if endpoint is reachable
      const healthEndpoint = `${this.baseUrl.replace(/\/v1$/, '')}/health`;
      const response = await axios.get(healthEndpoint, {
        timeout: 5000,
        validateStatus: (status) => status < 500 // Accept any status < 500
      });
      return true;
    } catch (error: any) {
      // If health endpoint doesn't exist, try the actual TTS endpoint with a minimal request
      try {
        const testEndpoint = `${this.baseUrl}/audio/speech`;
        const testResponse = await axios.post(
          testEndpoint,
          { text: 'test', voice: this.voice },
          {
            headers: { 'Content-Type': 'application/json' },
            timeout: 5000,
            validateStatus: () => true // Accept any status for availability check
          }
        );
        // If we get any response (even error), the service is available
        return testResponse.status !== 0;
      } catch (testError: any) {
        // If connection is refused, service is not available
        if (testError.code === 'ECONNREFUSED' || testError.code === 'ENOTFOUND') {
          console.warn('[KokoroTTS] Service not available at:', this.baseUrl);
          return false;
        }
        // Other errors might mean service is available but request was invalid
        return true;
      }
    }
  }

  /**
   * Get list of available voices (if API supports it)
   * This is a placeholder - actual implementation depends on Kokoro API
   */
  async getAvailableVoices(): Promise<string[]> {
    // Common Kokoro voices
    return [
      'Heart', 'Bella', 'Michael', 'Fenrir',
      'af_sky', 'am_adam', 'af_sarah',
      'af_bella', 'af_heart', 'af_michael'
    ];
  }
}

export const kokoroTtsService = new KokoroTtsService();

