import OpenAI from 'openai';

export interface DalleImageResponse {
  success: boolean;
  imageUrl?: string;
  error?: string;
}

class DalleService {
  private client: OpenAI | null = null;
  private apiKey: string;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || '';
    if (this.apiKey && this.apiKey.trim()) {
      this.client = new OpenAI({
        apiKey: this.apiKey
      });
      console.log('[DalleService] ✅ Initialized with OpenAI API key');
    } else {
      console.warn('[DalleService] ⚠️ OPENAI_API_KEY not set - DALL-E image generation will not be available');
    }
  }

  async generateDiagramImage(description: string): Promise<DalleImageResponse> {
    console.log('[DalleService] ===== GENERATE DIAGRAM IMAGE CALLED =====');
    
    if (!this.client) {
      const errorMsg = 'OpenAI client not initialized. Please set OPENAI_API_KEY in your .env file.';
      console.error('[DalleService] ❌', errorMsg);
      return {
        success: false,
        error: errorMsg
      };
    }
    
    if (!description || !description.trim()) {
      console.error('[DalleService] ❌ Diagram description is empty');
      return {
        success: false,
        error: 'Diagram description is required'
      };
    }

    // Enhance the prompt for better mathematical/geometric diagrams
    const enhancedPrompt = `A clear, educational diagram showing: ${description}. 
    The diagram should be:
    - Clean and easy to read
    - Suitable for educational purposes
    - With clear labels and annotations
    - White background
    - Professional mathematical/geometric style`;

    try {
      console.log('[DalleService] Calling DALL-E API...');
      console.log('[DalleService] Model: dall-e-3');
      console.log('[DalleService] Prompt:', enhancedPrompt.substring(0, 200));
      
      const response = await this.client.images.generate({
        model: 'dall-e-3',
        prompt: enhancedPrompt,
        n: 1,
        size: '1024x1024',
        quality: 'standard',
        response_format: 'url'
      });

      console.log('[DalleService] ✅ DALL-E API call successful');
      
      if (response.data && response.data.length > 0 && response.data[0].url) {
        const imageUrl = response.data[0].url;
        console.log('[DalleService] ✅ Image generated successfully');
        console.log('[DalleService] Image URL:', imageUrl);
        
        return {
          success: true,
          imageUrl: imageUrl
        };
      } else {
        console.error('[DalleService] ❌ No image URL in response');
        return {
          success: false,
          error: 'No image URL returned from DALL-E'
        };
      }
    } catch (error) {
      console.error('[DalleService] ===== DALL-E API ERROR =====');
      console.error('[DalleService] Error type:', error?.constructor?.name);
      console.error('[DalleService] Error message:', error instanceof Error ? error.message : String(error));
      
      const errorMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
      if (errorMsg.includes('api key') || errorMsg.includes('authentication') || errorMsg.includes('401')) {
        console.error('[DalleService] ❌ Authentication failed - OPENAI_API_KEY may be invalid');
        return {
          success: false,
          error: 'OpenAI API key is invalid or expired'
        };
      } else if (errorMsg.includes('rate limit') || errorMsg.includes('429')) {
        console.error('[DalleService] ❌ Rate limit exceeded');
        return {
          success: false,
          error: 'Rate limit exceeded. Please wait before trying again.'
        };
      } else if (errorMsg.includes('content policy') || errorMsg.includes('safety')) {
        console.error('[DalleService] ❌ Content policy violation');
        return {
          success: false,
          error: 'Content policy violation - please rephrase the diagram description'
        };
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error generating image'
      };
    }
  }
}

export const dalleService = new DalleService();

