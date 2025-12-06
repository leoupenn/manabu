import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import { sanitizeTextForTTS } from '../lib/ttsSanitizer';

class ElevenLabsService {
  private apiKey: string;
  private baseUrl = 'https://api.elevenlabs.io/v1';
  private voiceId = '21m00Tcm4TlvDq8ikWAM'; // Default voice (Rachel)

  constructor() {
    this.apiKey = process.env.ELEVENLABS_API_KEY || '';
    if (!this.apiKey) {
      console.warn('ELEVENLABS_API_KEY not set');
    }
  }

  /**
   * Validate the API key by making a lightweight request to the ElevenLabs API
   * @returns Promise<boolean> - true if key is valid, false otherwise
   */
  async validateApiKey(): Promise<boolean> {
    if (!this.apiKey) {
      return false;
    }

    try {
      // Try to get user info (lightweight endpoint)
      const response = await axios.get(`${this.baseUrl}/user`, {
        headers: {
          'xi-api-key': this.apiKey
        },
        timeout: 5000
      });
      return response.status === 200;
    } catch (error: any) {
      // If user endpoint fails, try a minimal TTS request
      if (error.response?.status === 401) {
        return false;
      }
      
      try {
        const testResponse = await axios.post(
          `${this.baseUrl}/text-to-speech/${this.voiceId}`,
          {
            text: 'test',
            model_id: 'eleven_turbo_v2_5'
          },
          {
            headers: {
              'xi-api-key': this.apiKey,
              'Content-Type': 'application/json',
              'Accept': 'audio/mpeg'
            },
            responseType: 'arraybuffer',
            timeout: 5000
          }
        );
        return testResponse.status === 200 && testResponse.data.byteLength > 0;
      } catch (ttsError: any) {
        return false;
      }
    }
  }

  async *textToSpeech(text: string): AsyncGenerator<Buffer> {
    console.log('[ElevenLabs] textToSpeech called, text length:', text.length);
    try {
      if (!this.apiKey) {
        console.error('[ElevenLabs] API key not set!');
        throw new Error('ELEVENLABS_API_KEY not configured. Please set it in your .env file.');
      }
      console.log('[ElevenLabs] API key present, length:', this.apiKey.length);

      // Sanitize text for TTS - convert math symbols and LaTeX to speech-friendly text
      console.log('[ElevenLabs] Sanitizing text for TTS...');
      const sanitizedText = sanitizeTextForTTS(text);
      
      if (sanitizedText !== text) {
        console.log('[ElevenLabs] Text sanitized for TTS');
        console.log('[ElevenLabs] Original (first 200 chars):', text.substring(0, 200) + (text.length > 200 ? '...' : ''));
        console.log('[ElevenLabs] Sanitized (first 200 chars):', sanitizedText.substring(0, 200) + (sanitizedText.length > 200 ? '...' : ''));
      }
      
      // Use sanitized text, or fallback to a cleaned version if sanitization removed everything
      const textToSpeak = (sanitizedText && sanitizedText.trim().length > 0) 
        ? sanitizedText 
        : text.replace(/[${}\\]/g, ' ').replace(/\s+/g, ' ').trim();
      
      if (!textToSpeak || textToSpeak.trim().length === 0) {
        console.error('[ElevenLabs] No valid text to speak after sanitization');
        throw new Error('No valid text to speak after sanitization');
      }
      
      console.log('[ElevenLabs] Text to speak length:', textToSpeak.length);

      console.log('[ElevenLabs] Making API request to:', `${this.baseUrl}/text-to-speech/${this.voiceId}`);
      const response = await axios.post(
        `${this.baseUrl}/text-to-speech/${this.voiceId}`,
        {
          text: textToSpeak,
          model_id: 'eleven_turbo_v2_5', // Updated to latest turbo model (faster, better quality)
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            style: 0.0,
            use_speaker_boost: true
          }
        },
        {
          headers: {
            'xi-api-key': this.apiKey,
            'Content-Type': 'application/json',
            'Accept': 'audio/mpeg'
          },
          responseType: 'arraybuffer'
        }
      );

      console.log('[ElevenLabs] API response received, status:', response.status, 'data size:', response.data?.byteLength || 0);
      
      // Yield audio data in chunks
      const audioBuffer = Buffer.from(response.data);
      console.log('[ElevenLabs] Audio buffer created, size:', audioBuffer.length, 'bytes');
      const chunkSize = 8192; // Larger chunks for better streaming
      
      let chunkCount = 0;
      for (let i = 0; i < audioBuffer.length; i += chunkSize) {
        chunkCount++;
        yield audioBuffer.slice(i, i + chunkSize);
      }
      console.log('[ElevenLabs] Yielded', chunkCount, 'chunks');
    } catch (error: any) {
      console.error('ElevenLabs TTS error:', error.response?.data || error.message);
      
      // Parse error response if available
      if (error?.response?.data) {
        try {
          const errorBuffer = Buffer.from(error.response.data);
          const errorText = errorBuffer.toString('utf-8');
          const errorJson = JSON.parse(errorText);
          console.error('ElevenLabs error details:', errorJson);
          
          if (errorJson.detail?.status === 'model_deprecated_free_tier') {
            throw new Error('ElevenLabs free tier model is deprecated. Please update your ELEVENLABS_API_KEY or use a different model.');
          }
        } catch (parseError) {
          // If we can't parse, continue with original error
        }
      }
      
      // Handle 401 errors specifically
      if (error?.response?.status === 401 || error?.status === 401) {
        throw new Error('ElevenLabs API key is invalid or expired. Please check your ELEVENLABS_API_KEY in the .env file.');
      }
      
      throw error;
    }
  }

  async speechToText(audioData: ArrayBuffer): Promise<string> {
    try {
      // ElevenLabs doesn't have a direct STT API, so we'll use a workaround
      // For now, we'll need to use Web Speech API on the client side
      // Or integrate with another STT service
      
      // Placeholder: In a real implementation, you might:
      // 1. Use Web Speech API on client
      // 2. Use OpenAI Whisper API
      // 3. Use Google Speech-to-Text
      
      // For now, return empty string and handle STT on client
      return '';
    } catch (error) {
      console.error('ElevenLabs STT error:', error);
      throw error;
    }
  }

  // Alternative: Use OpenAI Whisper for STT
  async speechToTextWithWhisper(audioData: ArrayBuffer): Promise<string> {
    try {
      const formData = new FormData();
      const audioBuffer = Buffer.from(audioData);
      formData.append('file', audioBuffer, {
        filename: 'audio.webm',
        contentType: 'audio/webm'
      });
      formData.append('model', 'whisper-1');

      const response = await axios.post(
        'https://api.openai.com/v1/audio/transcriptions',
        formData,
        {
          headers: {
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
            ...formData.getHeaders()
          }
        }
      );

      return response.data.text;
    } catch (error) {
      console.error('Whisper STT error:', error);
      throw error;
    }
  }
}

export const elevenlabsService = new ElevenLabsService();

