import { sanitizeTextForTTS } from '../lib/ttsSanitizer';
import axios from 'axios';

/**
 * Backup TTS Service using Google Text-to-Speech API (free, no API key required)
 * This is a fallback when ElevenLabs fails
 * 
 * Uses Google's public TTS API endpoint which doesn't require authentication
 * for basic usage (with rate limits)
 */
class BackupTtsService {
  private readonly GOOGLE_TTS_URL = 'https://translate.google.com/translate_tts';

  /**
   * Generate audio from text using Google TTS
   * Returns audio as Buffer chunks
   */
  async *textToSpeech(text: string, language: string = 'en'): AsyncGenerator<Buffer> {
    try {
      console.log('[BackupTTS] Starting backup TTS generation, text length:', text.length);
      
      // Sanitize text for TTS
      const sanitizedText = sanitizeTextForTTS(text);
      const textToSpeak = (sanitizedText && sanitizedText.trim().length > 0)
        ? sanitizedText
        : text.replace(/[${}\\]/g, ' ').replace(/\s+/g, ' ').trim();
      
      if (!textToSpeak || textToSpeak.trim().length === 0) {
        throw new Error('No valid text to speak after sanitization');
      }

      // Google TTS has a character limit per request (around 200 chars)
      // Split text into chunks if needed
      const maxChunkLength = 200;
      const textChunks = this.splitTextIntoChunks(textToSpeak, maxChunkLength);
      
      console.log(`[BackupTTS] Text split into ${textChunks.length} chunks for TTS`);

      // Generate audio for each chunk and combine
      const allAudioChunks: Buffer[] = [];
      
      for (let i = 0; i < textChunks.length; i++) {
        const chunk = textChunks[i];
        try {
          const audioBuffer = await this.generateAudioChunk(chunk, language, i);
          allAudioChunks.push(audioBuffer);
          
          // Small delay between requests to avoid rate limiting
          if (i < textChunks.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        } catch (chunkError: any) {
          console.warn(`[BackupTTS] Failed to generate chunk ${i}:`, chunkError.message);
          // Continue with other chunks
        }
      }

      if (allAudioChunks.length === 0) {
        throw new Error('Failed to generate any audio chunks');
      }

      const combinedAudio = Buffer.concat(allAudioChunks);
      console.log(`[BackupTTS] Audio generated, total size: ${combinedAudio.length} bytes`);

      // Yield audio data in chunks (similar to ElevenLabs format)
      const chunkSize = 8192;
      for (let i = 0; i < combinedAudio.length; i += chunkSize) {
        yield combinedAudio.slice(i, i + chunkSize);
      }
      
      console.log('[BackupTTS] Audio streaming complete');
    } catch (error: any) {
      console.error('[BackupTTS] Error generating audio:', error);
      throw new Error(`Backup TTS failed: ${error.message}`);
    }
  }

  /**
   * Generate audio for a single text chunk using Google TTS
   */
  private async generateAudioChunk(text: string, language: string, chunkIndex: number): Promise<Buffer> {
    try {
      // Use Google Translate TTS API (public endpoint)
      const response = await axios.get(this.GOOGLE_TTS_URL, {
        params: {
          ie: 'UTF-8',
          q: text,
          tl: language, // Target language
          client: 'tw-ob', // Client identifier
          idx: chunkIndex,
          total: 1,
          textlen: text.length
        },
        responseType: 'arraybuffer',
        timeout: 10000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      return Buffer.from(response.data);
    } catch (error: any) {
      console.error(`[BackupTTS] Error generating chunk ${chunkIndex}:`, error.message);
      throw error;
    }
  }

  /**
   * Split text into chunks that fit within Google TTS limits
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
              wordChunk += (wordChunk ? ' ' : '') + word;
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
   * Check if backup TTS is available
   */
  isAvailable(): boolean {
    // Google TTS is always available (public API)
    return true;
  }
}

export const backupTtsService = new BackupTtsService();

