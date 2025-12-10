import OpenAI from 'openai';
import axios from 'axios';

export interface GPTResponse {
  text: string;
  needsDiagram?: boolean;
  diagramRequest?: string;
}

export interface ImageAnalysisResponse {
  problem: string;
  solution: string;
  latex?: string | string[];
  isGeometric?: boolean;
  diagramDescription?: string;
}

class GPTService {
  private client: OpenAI | null = null;
  private apiKey: string;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || '';
    console.log('[GPTService] Initializing... API key present:', !!this.apiKey, 'Length:', this.apiKey.length);
    
    if (this.apiKey && this.apiKey.trim()) {
      // Validate API key format (OpenAI keys typically start with 'sk-')
      if (!this.apiKey.startsWith('sk-')) {
        console.warn('[GPTService] WARNING: OPENAI_API_KEY does not start with "sk-". This may be invalid.');
      }
      
      this.client = new OpenAI({
        apiKey: this.apiKey
      });
      console.log('[GPTService] ✅ Initialized with API key (length:', this.apiKey.length, ')');
      console.log('[GPTService] ✅ GPT-4o is ready for conversational responses');
    } else {
      console.error('[GPTService] ❌ OPENAI_API_KEY not set - GPT-4o will not be available');
      console.error('[GPTService] ❌ All questions will fall back to generic templates');
      console.error('[GPTService] Get your API key at: https://platform.openai.com/api-keys');
    }
  }

  async getConversationalResponse(
    conversationHistory: any[],
    currentExplanation?: string
  ): Promise<GPTResponse> {
    console.log('[GPTService] ===== getConversationalResponse CALLED =====');
    
    if (!this.client) {
      const errorMsg = 'OpenAI client not initialized. Please set OPENAI_API_KEY.';
      console.error('[GPTService] ❌', errorMsg);
      console.error('[GPTService] Check your .env file or environment variables for OPENAI_API_KEY');
      throw new Error(errorMsg);
    }
    
    console.log('[GPTService] ✅ OpenAI client is initialized');

    // Build conversation messages
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: `You are a friendly, helpful AI tutor. Keep responses concise and conversational. 

IMPORTANT: Answer the student's question directly and specifically. Do not give generic responses. Focus on what they're actually asking.

CRITICAL DIAGRAM INSTRUCTIONS - YOU MUST FOLLOW THESE:
- NEVER say "I'm unable to create diagrams" or "I can't draw" - the system WILL generate diagrams automatically
- For ANY geometric question (shapes, angles, triangles, circles, coordinate geometry, graphs, plots, etc.), you MUST include: "[DIAGRAM_REQUEST: detailed description of what to draw]"
- If the student asks for a diagram, drawing, or visual explanation, you MUST include: "[DIAGRAM_REQUEST: detailed description]"
- If you mention "you can draw" or "here's a diagram" or any visual explanation, you MUST include: "[DIAGRAM_REQUEST: detailed description]"
- The [DIAGRAM_REQUEST: ...] tag MUST be in your response. Do NOT just describe what could be drawn - actually include the tag.
- Example: "To visualize this, [DIAGRAM_REQUEST: a right triangle with sides labeled a, b, and c, where c is the hypotenuse]"
- The description should be detailed enough for a diagram generator to create it. Include:
  * What shapes to draw (triangles, circles, lines, etc.)
  * Where to place them (coordinates, relative positions)
  * Labels and annotations
  * Measurements or dimensions if mentioned
  * Colors or styling if relevant
- When a diagram is needed, write your explanation normally and include the [DIAGRAM_REQUEST: ...] tag - the diagram will be generated automatically by the system.
- Be PROACTIVE: If the question involves ANY visual element, include a diagram request even if not explicitly asked.

Otherwise, provide helpful, direct explanations without boilerplate. Be specific to the question asked.`
      }
    ];

    // Add conversation history (with validation)
    conversationHistory.forEach(msg => {
      if (!msg || typeof msg !== 'object') return;
      
      if (msg.type === 'question' && msg.content) {
        messages.push({
          role: 'user',
          content: String(msg.content)
        });
      } else if (msg.type === 'explanation' && msg.content) {
        messages.push({
          role: 'assistant',
          content: String(msg.content)
        });
      } else if (msg.type === 'clarification' && msg.content) {
        messages.push({
          role: 'assistant',
          content: String(msg.content)
        });
      }
    });

    try {
      console.log('[GPTService] Making API call with', messages.length, 'messages');
      console.log('[GPTService] Model: gpt-4o');
      console.log('[GPTService] Temperature: 0.7, Max tokens: 500');
      
      const completion = await this.client.chat.completions.create({
        model: 'gpt-4o',
        messages: messages,
        temperature: 0.7,
        max_tokens: 800  // Increased to allow for better diagram descriptions
      });

      console.log('[GPTService] ✅ API call successful');
      console.log('[GPTService] Response choices:', completion.choices?.length || 0);
      const responseText = completion.choices[0]?.message?.content || '';
      console.log('[GPTService] Response text length:', responseText.length);
      console.log('[GPTService] Response preview:', responseText.substring(0, 200));
      
      // Validate response
      if (!responseText || !responseText.trim()) {
        console.warn('[GPTService] Empty response from GPT, using fallback');
        throw new Error('Empty response from GPT-4o API');
      }
      
      // Check if GPT incorrectly said it can't create diagrams
      const unablePatterns = [
        /unable to create.*diagram/i,
        /can't.*create.*diagram/i,
        /cannot.*create.*diagram/i,
        /I'm unable/i,
        /I can't.*draw/i,
        /I cannot.*draw/i
      ];
      
      const saidUnable = unablePatterns.some(pattern => pattern.test(responseText));
      if (saidUnable) {
        console.warn('[GPTService] ⚠️ GPT incorrectly said it cannot create diagrams');
        console.warn('[GPTService] Response text:', responseText.substring(0, 300));
        // Extract the question from conversation history to create a diagram request
        const lastQuestion = conversationHistory
          .filter(m => m?.type === 'question')
          .pop()?.content || '';
        
        if (lastQuestion) {
          console.log('[GPTService] Auto-generating diagram request from question:', lastQuestion.substring(0, 200));
          // Remove the "unable" text from response
          const cleanedText = responseText
            .replace(/I'm unable to create.*?\./gi, '')
            .replace(/I can't create.*?\./gi, '')
            .replace(/I cannot create.*?\./gi, '')
            .replace(/unable to create.*?\./gi, '')
            .trim();
          
          return {
            text: cleanedText || responseText,
            needsDiagram: true,
            diagramRequest: `A diagram illustrating: ${lastQuestion.substring(0, 300)}`
          };
        }
      }
      
      // Check for diagram request - try multiple patterns
      let diagramMatch = responseText.match(/\[DIAGRAM_REQUEST:\s*(.+?)\]/);
      
      // Fallback: detect natural language mentions of diagrams
      if (!diagramMatch) {
        const diagramKeywords = [
          /you can draw/i,
          /here.*diagram/i,
          /visual.*diagram/i,
          /draw.*following/i,
          /diagram.*shows/i,
          /visual.*representation/i,
          /let me.*visualize/i,
          /here.*visual/i
        ];
        
        const hasDiagramMention = diagramKeywords.some(pattern => pattern.test(responseText));
        if (hasDiagramMention) {
          console.warn('[GPTService] ⚠️ GPT mentioned a diagram but did not use [DIAGRAM_REQUEST: ...] format');
          console.warn('[GPTService] Response text:', responseText.substring(0, 300));
          
          // Try to extract a description from the text
          // Look for sentences that describe what to draw
          const drawMatch = responseText.match(/(?:draw|show|illustrate|diagram|visualize).*?(?:following|below|above|here|this|what|the)[^.]*\./i);
          if (drawMatch) {
            const extractedDescription = drawMatch[0].substring(0, 200);
            console.log('[GPTService] Extracted diagram description from natural language:', extractedDescription);
            // Remove the diagram mention from the text
            const textWithoutMention = responseText.replace(drawMatch[0], '').trim();
            return {
              text: textWithoutMention || responseText,
              needsDiagram: true,
              diagramRequest: extractedDescription
            };
          }
          
          // If we can't extract, create a generic description based on the question
          console.log('[GPTService] Creating generic diagram description from response context');
          return {
            text: responseText,
            needsDiagram: true,
            diagramRequest: `A diagram illustrating: ${responseText.substring(0, 200)}`
          };
        }
      }
      
      if (diagramMatch) {
        const textWithoutDiagram = responseText.replace(/\[DIAGRAM_REQUEST:.+?\]/g, '').trim();
        // Ensure we still have text after removing diagram request
        if (!textWithoutDiagram) {
          console.warn('[GPTService] ⚠️ Text became empty after removing diagram request');
          console.warn('[GPTService] Original response:', responseText);
          console.warn('[GPTService] Diagram request:', diagramMatch[1].trim());
          // If text is empty, create a default explanation that mentions the diagram
          const diagramDescription = diagramMatch[1].trim();
          const defaultText = `I'll help you understand this with a visual diagram showing ${diagramDescription}.`;
          console.log('[GPTService] Using default text with diagram request');
          return {
            text: defaultText,
            needsDiagram: true,
            diagramRequest: diagramDescription
          };
        }
        console.log('[GPTService] ✅ Diagram request detected, text after removal:', textWithoutDiagram.substring(0, 100));
        return {
          text: textWithoutDiagram,
          needsDiagram: true,
          diagramRequest: diagramMatch[1].trim()
        };
      }

      return {
        text: responseText.trim(),
        needsDiagram: false
      };
    } catch (error) {
      console.error('[GPTService] ===== GPT-4o API ERROR =====');
      console.error('[GPTService] Error type:', error?.constructor?.name);
      console.error('[GPTService] Error message:', error instanceof Error ? error.message : String(error));
      
      // Check for specific error types
      const errorMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
      if (errorMsg.includes('api key') || errorMsg.includes('authentication') || errorMsg.includes('401')) {
        console.error('[GPTService] ❌ Authentication failed - OPENAI_API_KEY may be invalid');
        console.error('[GPTService] Please check your API key at: https://platform.openai.com/api-keys');
      } else if (errorMsg.includes('rate limit') || errorMsg.includes('429')) {
        console.error('[GPTService] ❌ Rate limit exceeded. Please wait before trying again.');
      } else if (errorMsg.includes('network') || errorMsg.includes('fetch') || errorMsg.includes('connection')) {
        console.error('[GPTService] ❌ Network error. Check your internet connection.');
      } else if (errorMsg.includes('quota') || errorMsg.includes('billing')) {
        console.error('[GPTService] ❌ Quota or billing issue. Check your OpenAI account.');
      }
      
      console.error('[GPTService] Error stack:', error instanceof Error ? error.stack : 'N/A');
      throw error;
    }
  }

  async analyzeImageWithVision(imageUrl: string): Promise<ImageAnalysisResponse> {
    if (!this.client) {
      throw new Error('OpenAI client not initialized. Please set OPENAI_API_KEY in your .env file.');
    }
    
    if (!this.apiKey || this.apiKey.trim() === '') {
      throw new Error('OPENAI_API_KEY is empty. Please set a valid OpenAI API key in your .env file.');
    }

    // Convert relative URL to absolute URL if needed
    let absoluteImageUrl = imageUrl;
    if (imageUrl.startsWith('/')) {
      // Try multiple sources for the base URL
      const baseUrl = 
        process.env.BACKEND_URL ||
        process.env.API_URL ||
        process.env.RENDER_EXTERNAL_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        process.env.NEXT_PUBLIC_ORIGIN ||
        'http://localhost:3001';
      
      // Validate base URL
      if (!baseUrl || baseUrl === 'undefined' || (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://'))) {
        console.error('[analyzeImageWithVision] ERROR: Invalid base URL:', baseUrl);
        throw new Error(`Invalid base URL configuration: ${baseUrl}. Please set BACKEND_URL or API_URL environment variable.`);
      }
      
      absoluteImageUrl = `${baseUrl}${imageUrl}`;
    }
    
    // Final validation
    if (!absoluteImageUrl || absoluteImageUrl === 'undefined' || (!absoluteImageUrl.startsWith('http://') && !absoluteImageUrl.startsWith('https://'))) {
      console.error('[analyzeImageWithVision] ERROR: Invalid absolute image URL:', absoluteImageUrl);
      throw new Error(`Invalid image URL: ${absoluteImageUrl}`);
    }

    console.log('[analyzeImageWithVision] Fetching image from:', absoluteImageUrl);

    // Fetch image as base64 for OpenAI Vision API
    let imageBase64: string;
    let imageMimeType = 'image/jpeg'; // Default
    
    try {
      const imageResponse = await axios.get(absoluteImageUrl, {
        responseType: 'arraybuffer',
        timeout: 30000, // 30 second timeout
        validateStatus: (status) => status === 200
      });
      
      // Try to detect image type from content-type header
      const contentType = imageResponse.headers['content-type'];
      if (contentType && contentType.startsWith('image/')) {
        imageMimeType = contentType;
      } else {
        // Try to detect from file extension
        if (absoluteImageUrl.endsWith('.png')) imageMimeType = 'image/png';
        else if (absoluteImageUrl.endsWith('.gif')) imageMimeType = 'image/gif';
        else if (absoluteImageUrl.endsWith('.webp')) imageMimeType = 'image/webp';
      }
      
      const imageBuffer = Buffer.from(imageResponse.data);
      imageBase64 = imageBuffer.toString('base64');
      
      console.log('Image fetched successfully, size:', imageBuffer.length, 'bytes, type:', imageMimeType);
    } catch (error: any) {
      console.error('[analyzeImageWithVision] Failed to fetch image:', error);
      console.error('[analyzeImageWithVision] Attempted URL:', absoluteImageUrl);
      
      if (error.code === 'ENOTFOUND' || error.message?.includes('getaddrinfo')) {
        console.error('[analyzeImageWithVision] DNS resolution failed - URL may be invalid');
        throw new Error(`Failed to load image: Invalid URL or hostname not found. URL: ${absoluteImageUrl}. Please check BACKEND_URL or API_URL environment variable.`);
      }
      
      if (error.response) {
        console.error('[analyzeImageWithVision] Response status:', error.response.status);
        console.error('[analyzeImageWithVision] Response data:', error.response.data);
        throw new Error(`Failed to load image for analysis: HTTP ${error.response.status} - ${error.response.statusText || 'Unknown error'}`);
      }
      
      if (error.message?.includes('undefined')) {
        throw new Error(`Failed to load image: URL contains 'undefined'. Please set BACKEND_URL or API_URL environment variable. Attempted URL: ${absoluteImageUrl}`);
      }
      
      throw new Error(`Failed to load image for analysis: ${error.message || 'Unknown error'}. URL: ${absoluteImageUrl}`);
    }

    try {
      const completion = await this.client.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: `You are a helpful AI tutor. Analyze the uploaded image and:
1. Identify what problem or question is shown
2. Determine if this is a GEOMETRIC problem (involves shapes, angles, triangles, circles, coordinate geometry, etc.)
3. Provide a clear, step-by-step explanation of how to solve it
4. Extract any mathematical expressions and format them as LaTeX (use $ delimiters for inline, $$ for display)
5. Be direct and concise - no boilerplate language

Format your response as:
PROBLEM: [description of what's in the image]
IS_GEOMETRIC: [yes or no]
SOLUTION: [step-by-step solution with LaTeX expressions using $ delimiters]

If IS_GEOMETRIC is yes, also include:
DIAGRAM_DESCRIPTION: [detailed description of what diagram should be drawn to help visualize this problem]`
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Please analyze this image and explain the problem shown.'
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${imageMimeType};base64,${imageBase64}`
                }
              }
            ]
          }
        ],
        max_tokens: 1000
      });

      const responseText = completion.choices[0]?.message?.content || '';
      
      console.log('[GPT Vision] Full response text:', responseText.substring(0, 500));
      
      // Parse the response - be more flexible with order
      // Use [\s\S] instead of . with s flag for ES2017 compatibility
      const problemMatch = responseText.match(/PROBLEM:\s*([\s\S]+?)(?=IS_GEOMETRIC:|DIAGRAM_DESCRIPTION:|SOLUTION:|$)/i);
      const isGeometricMatch = responseText.match(/IS_GEOMETRIC:\s*(yes|no)/i);
      
      // Try to find DIAGRAM_DESCRIPTION anywhere in the response
      const diagramMatch = responseText.match(/DIAGRAM_DESCRIPTION:\s*([\s\S]+?)(?=\n\s*(?:SOLUTION:|PROBLEM:|IS_GEOMETRIC:)|$)/i);
      const solutionMatch = responseText.match(/SOLUTION:\s*([\s\S]+?)(?=\n\s*(?:DIAGRAM_DESCRIPTION:|PROBLEM:|IS_GEOMETRIC:)|$)/i);
      
      const problem = problemMatch ? problemMatch[1].trim() : 'Image uploaded.';
      let solution = solutionMatch ? solutionMatch[1].trim() : responseText;
      const isGeometric = isGeometricMatch ? isGeometricMatch[1].toLowerCase() === 'yes' : false;
      let diagramDescription = diagramMatch ? diagramMatch[1].trim() : undefined;
      
      // Remove DIAGRAM_DESCRIPTION from solution if it appears there
      if (diagramDescription && solution.includes('DIAGRAM_DESCRIPTION:')) {
        // Remove the DIAGRAM_DESCRIPTION section from solution
        solution = solution.replace(/DIAGRAM_DESCRIPTION:\s*[\s\S]+?(?=\n\s*(?:SOLUTION:|PROBLEM:|IS_GEOMETRIC:)|$)/gi, '').trim();
      }
      
      // Also check if diagram description is in the solution text itself (without the label)
      if (!diagramDescription && isGeometric) {
        // Try to extract from solution if format is different
        const embeddedDiagramMatch = solution.match(/Draw[^.]*(?:lines?|angles?|diagram)[^.]*\./i);
        if (embeddedDiagramMatch) {
          diagramDescription = embeddedDiagramMatch[0];
          console.log('[GPT Vision] Extracted diagram description from solution text');
        }
      }
      
      console.log('[GPT Vision] Extracted - isGeometric:', isGeometric, 'diagramDescription:', diagramDescription?.substring(0, 100));

      // Extract LaTeX expressions (both inline $...$ and display $$...$$)
      // Keep LaTeX in the solution text with delimiters for rendering
      // Also extract for separate latex prop
      const latexPattern = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g;
      const latexMatches: string[] = [];
      let match;
      while ((match = latexPattern.exec(solution)) !== null) {
        const latexContent = match[1] || match[2]; // match[1] for $$, match[2] for $
        if (latexContent) {
          latexMatches.push(latexContent);
        }
      }
      const latex = latexMatches.length > 0 ? latexMatches : undefined;
      
      // Ensure LaTeX delimiters are preserved in solution text
      // The solution should already have them, but verify

      return {
        problem,
        solution,
        latex,
        isGeometric,
        diagramDescription
      };
    } catch (error: any) {
      console.error('GPT-4o Vision API error:', error);
      console.error('Error details:', {
        status: error?.status || error?.response?.status,
        statusText: error?.statusText || error?.response?.statusText,
        message: error?.message,
        responseData: error?.response?.data
      });
      
      // Handle axios errors (axios wraps errors in error.response)
      if (error?.response) {
        const status = error.response.status;
        const statusText = error.response.statusText;
        const errorData = error.response.data;
        
        if (status === 401) {
          const errorMessage = errorData?.error?.message || errorData?.message || 'Unauthorized';
          throw new Error(`OpenAI API key is invalid or expired (401). Please check your OPENAI_API_KEY in the .env file. Details: ${errorMessage}`);
        } else if (status === 429) {
          throw new Error('OpenAI API rate limit exceeded. Please try again later.');
        } else if (status === 400) {
          throw new Error(`Invalid request to OpenAI API (400): ${errorData?.error?.message || errorData?.message || 'Bad request'}`);
        } else {
          throw new Error(`OpenAI API error (${status} ${statusText}): ${errorData?.error?.message || errorData?.message || 'Unknown error'}`);
        }
      }
      
      // Handle non-axios errors or errors from OpenAI SDK
      if (error?.status === 401 || error?.code === 401) {
        throw new Error('OpenAI API key is invalid or expired. Please check your OPENAI_API_KEY in the .env file.');
      } else if (error?.message) {
        // Check if the message contains 401 in any form
        const errorMsg = error.message.toLowerCase();
        if (errorMsg.includes('401') || 
            errorMsg.includes('unauthorized') || 
            errorMsg.includes('invalid api key') ||
            errorMsg.includes('api key') && (errorMsg.includes('invalid') || errorMsg.includes('expired'))) {
          throw new Error('OpenAI API key is invalid or expired. Please check your OPENAI_API_KEY in the .env file and restart the server.');
        }
        throw new Error(`OpenAI API error: ${error.message}`);
      }
      
      // If we can't parse the error, check if it's a string containing 401
      const errorString = String(error);
      if (errorString.includes('401') || errorString.includes('Unauthorized')) {
        throw new Error('OpenAI API key is invalid or expired. Please check your OPENAI_API_KEY in the .env file and restart the server.');
      }
      
      throw error;
    }
  }
}

export const gptService = new GPTService();

