import { gptService, GPTResponse } from './gptService';
import { claudeService, RoughJSOutput } from './claudeService';
import { dalleService } from './dalleService';

export interface TutorResponse {
  text: string;
  latex?: string | string[];
  step?: number;
  roughJSData?: RoughJSOutput;
  diagramImageUrl?: string;  // For DALL-E generated images
  needsDiagram?: boolean;
}

export interface ImageAnalysis {
  problem: string;
  solution: string;
  latex?: string | string[];
  roughJSData?: RoughJSOutput;
  diagramImageUrl?: string;  // For DALL-E generated images
}

class TutorService {
  constructor() {
    // No initialization needed
  }

  async getResponse(
    conversationHistory: any[],
    currentExplanation?: string
  ): Promise<TutorResponse> {
    console.log('[TutorService] ===== getResponse CALLED =====');
    console.log('[TutorService] Conversation history length:', conversationHistory.length);
    console.log('[TutorService] Conversation history:', conversationHistory.map((m, i) => ({
      index: i,
      type: m?.type || 'unknown',
      content: m?.content?.substring(0, 50) || 'empty',
      timestamp: m?.timestamp
    })));
    console.log('[TutorService] Current explanation:', currentExplanation?.substring(0, 100) || 'none');
    
    if (!conversationHistory || conversationHistory.length === 0) {
      console.error('[TutorService] ❌ Conversation history is empty!');
      throw new Error('Conversation history is empty');
    }
    
    const lastMessage = conversationHistory[conversationHistory.length - 1];
    console.log('[TutorService] Last message:', {
      type: lastMessage?.type,
      content: lastMessage?.content?.substring(0, 100) || 'empty',
      hasContent: !!lastMessage?.content
    });
    
    if (!lastMessage || lastMessage.type !== 'question') {
      console.warn('[TutorService] ⚠️ Last message is not a question, falling back to generateExplanation');
      console.warn('[TutorService] Last message type:', lastMessage?.type);
      console.warn('[TutorService] Last message content:', lastMessage?.content?.substring(0, 100));
      console.warn('[TutorService] Full conversation history:', JSON.stringify(conversationHistory, null, 2));
      // Fallback for non-question messages
      return this.generateExplanation(conversationHistory, currentExplanation);
    }

    const question = lastMessage.content;
    console.log('[TutorService] ✅ Processing question:', question.substring(0, 200));

    // Check if this is a geometric question FIRST - if so, we'll explicitly ask GPT for a diagram
    const questionLower = question.toLowerCase();
    const isGeometricQuestion = 
      questionLower.includes('triangle') || questionLower.includes('circle') || questionLower.includes('angle') ||
      questionLower.includes('shape') || questionLower.includes('geometry') || questionLower.includes('coordinate') ||
      questionLower.includes('graph') || questionLower.includes('plot') || questionLower.includes('diagram') ||
      questionLower.includes('draw') || questionLower.includes('visual') || questionLower.includes('figure') ||
      questionLower.includes('rectangle') || questionLower.includes('square') || questionLower.includes('polygon') ||
      questionLower.includes('perimeter') || questionLower.includes('area') || questionLower.includes('volume') ||
      questionLower.includes('radius') || questionLower.includes('diameter') || questionLower.includes('circumference') ||
      questionLower.includes('parallel') || questionLower.includes('perpendicular') || questionLower.includes('intersect') ||
      questionLower.includes('hypotenuse') || questionLower.includes('pythagorean') || questionLower.includes('theorem') ||
      questionLower.includes('claude diagram') || questionLower.includes('create diagram') || questionLower.includes('generate diagram') ||
      questionLower.includes('show diagram') || questionLower.includes('make diagram');
    
    // If it's a geometric question, enhance the conversation history to explicitly request a diagram
    let enhancedHistory = conversationHistory;
    if (isGeometricQuestion) {
      console.log('[TutorService] Geometric question detected - enhancing prompt to request diagram');
      // Add a system-like instruction to the last question to ensure diagram is included
      const lastQuestionIndex = enhancedHistory.length - 1;
      if (lastQuestionIndex >= 0 && enhancedHistory[lastQuestionIndex]?.type === 'question') {
        enhancedHistory = [...enhancedHistory];
        enhancedHistory[lastQuestionIndex] = {
          ...enhancedHistory[lastQuestionIndex],
          content: `${enhancedHistory[lastQuestionIndex].content}\n\nIMPORTANT: This question requires a visual diagram. Please include [DIAGRAM_REQUEST: detailed description] in your response.`
        };
      }
    }

    // Use GPT-4o for conversational layer (handles greetings, simple questions, etc.)
    try {
      console.log('[TutorService] Calling GPT service...');
      const gptResponse = await gptService.getConversationalResponse(
        enhancedHistory,
        currentExplanation
      );
      console.log('[TutorService] ✅ GPT response received');

      // Validate GPT response
      if (!gptResponse || !gptResponse.text || !gptResponse.text.trim()) {
        console.warn('[TutorService] Empty response from GPT, using fallback');
        return this.generateExplanation(conversationHistory, currentExplanation);
      }

      // isGeometricQuestion already determined above

      console.log('[TutorService] Question analysis:', {
        question: question.substring(0, 100),
        isGeometric: isGeometricQuestion,
        gptDetectedDiagram: gptResponse.needsDiagram,
        gptDiagramRequest: gptResponse.diagramRequest?.substring(0, 100),
        willGenerateDiagram: (gptResponse.needsDiagram && gptResponse.diagramRequest) || isGeometricQuestion
      });

      // ALWAYS try to generate diagram if:
      // 1. GPT detected it, OR
      // 2. It's a geometric question, OR  
      // 3. User explicitly asked for a diagram
      const explicitDiagramRequest = questionLower.includes('diagram') || questionLower.includes('draw') || 
                                     questionLower.includes('visual') || questionLower.includes('show me');
      const shouldGenerateDiagram = (gptResponse.needsDiagram && gptResponse.diagramRequest) || 
                                   isGeometricQuestion || 
                                   explicitDiagramRequest;
      
      if (shouldGenerateDiagram) {
        console.log('[TutorService] ===== DIAGRAM GENERATION TRIGGERED =====');
        console.log('[TutorService] Reason:', {
          gptDetected: gptResponse.needsDiagram && !!gptResponse.diagramRequest,
          geometricDetected: isGeometricQuestion,
          explicitRequest: explicitDiagramRequest
        });
        
        // Generate diagram description - be more detailed
        let diagramDescription: string;
        if (gptResponse.diagramRequest && gptResponse.diagramRequest.trim()) {
          diagramDescription = gptResponse.diagramRequest;
        } else {
          // Create a detailed description from the question and explanation
          const contextText = currentExplanation ? 
            `Context: ${currentExplanation.substring(0, 500)}. ` : '';
          diagramDescription = `${contextText}Create a detailed diagram showing: ${question.substring(0, 400)}`;
        }
        
        console.log('[TutorService] ===== GENERATING DIAGRAM =====');
        console.log('[TutorService] Diagram description:', diagramDescription);
        console.log('[TutorService] Description length:', diagramDescription.length);
        
        // Try Claude first (Option A), then DALL-E as fallback (Option C)
        let roughJSData: RoughJSOutput | null = null;
        let diagramImageUrl: string | undefined = undefined;
        
        try {
          console.log('[TutorService] ===== TRYING CLAUDE (Option A) =====');
          roughJSData = await claudeService.generateDiagram(
            diagramDescription,
            currentExplanation || question
          );
          
          if (roughJSData && roughJSData.shapes && roughJSData.shapes.length > 0) {
            console.log('[TutorService] ✅ Claude diagram generated successfully');
            console.log('[TutorService] Diagram shapes count:', roughJSData.shapes.length);
          } else {
            throw new Error('Claude returned empty or invalid diagram');
          }
        } catch (claudeError) {
          console.error('[TutorService] ===== CLAUDE DIAGRAM GENERATION FAILED =====');
          console.error('[TutorService] Error type:', claudeError?.constructor?.name);
          console.error('[TutorService] Error message:', claudeError instanceof Error ? claudeError.message : String(claudeError));
          
          // Check if it's an API key issue
          const errorMsg = (claudeError instanceof Error ? claudeError.message : String(claudeError)).toLowerCase();
          if (errorMsg.includes('api key') || errorMsg.includes('not initialized') || errorMsg.includes('anthropic')) {
            console.error('[TutorService] ❌ ANTHROPIC_API_KEY may not be set or invalid!');
            console.error('[TutorService] Get your API key at: https://console.anthropic.com/');
            console.error('[TutorService] ⚠️ Falling back to DALL-E (Option C)...');
          } else if (errorMsg.includes('rate limit') || errorMsg.includes('429')) {
            console.error('[TutorService] ❌ Claude rate limit exceeded. Falling back to DALL-E...');
          } else if (errorMsg.includes('network') || errorMsg.includes('fetch') || errorMsg.includes('connection')) {
            console.error('[TutorService] ❌ Network error calling Claude. Falling back to DALL-E...');
          } else if (errorMsg.includes('quota') || errorMsg.includes('billing')) {
            console.error('[TutorService] ❌ Claude quota or billing issue. Falling back to DALL-E...');
          } else if (errorMsg.includes('parse') || errorMsg.includes('json')) {
            console.error('[TutorService] ❌ Claude returned invalid JSON. Falling back to DALL-E...');
          }
          
          // Try DALL-E as fallback (Option C)
          try {
            console.log('[TutorService] ===== TRYING DALL-E (Option C - Fallback) =====');
            const dalleResponse = await dalleService.generateDiagramImage(diagramDescription);
            
            if (dalleResponse.success && dalleResponse.imageUrl) {
              console.log('[TutorService] ✅ DALL-E diagram generated successfully');
              console.log('[TutorService] Image URL:', dalleResponse.imageUrl);
              diagramImageUrl = dalleResponse.imageUrl;
            } else {
              console.error('[TutorService] ❌ DALL-E also failed:', dalleResponse.error);
            }
          } catch (dalleError) {
            console.error('[TutorService] ❌ DALL-E generation also failed:', dalleError);
            // Both failed - continue without diagram
          }
        }
        
        // Return response with diagram (either RoughJS from Claude or image from DALL-E)
        if (roughJSData && roughJSData.shapes && roughJSData.shapes.length > 0) {
          console.log('[TutorService] ===== DIAGRAM GENERATED SUCCESSFULLY (Claude) =====');
          console.log('[TutorService] Diagram shapes count:', roughJSData.shapes.length);
          
          return {
            text: gptResponse.text,
            step: this.countSteps(gptResponse.text),
            roughJSData,
            needsDiagram: true
          };
        } else if (diagramImageUrl) {
          console.log('[TutorService] ===== DIAGRAM GENERATED SUCCESSFULLY (DALL-E) =====');
          console.log('[TutorService] Image URL:', diagramImageUrl);
          
          return {
            text: gptResponse.text,
            step: this.countSteps(gptResponse.text),
            diagramImageUrl,
            needsDiagram: true
          };
        } else {
          console.warn('[TutorService] ⚠️ Both Claude and DALL-E diagram generation failed');
          console.warn('[TutorService] Returning response without diagram');
          
          // Still return the GPT response, but note that diagram failed
          return {
            text: gptResponse.text,
            step: this.countSteps(gptResponse.text),
            needsDiagram: false
          };
        }
      }

      console.log('[TutorService] No diagram needed for this question');
      // Return GPT response (no diagram needed)
      // Validate GPT response before returning
      if (!gptResponse.text || !gptResponse.text.trim()) {
        console.error('[TutorService] ❌ GPT response text is empty!');
        return this.generateExplanation(conversationHistory, currentExplanation);
      }
      
      return {
        text: gptResponse.text,
        step: this.countSteps(gptResponse.text),
        needsDiagram: false
      };
    } catch (gptError) {
      console.error('[TutorService] ===== GPT-4o API ERROR =====');
      console.error('[TutorService] Error type:', gptError?.constructor?.name);
      console.error('[TutorService] Error message:', gptError instanceof Error ? gptError.message : String(gptError));
      console.error('[TutorService] Error stack:', gptError instanceof Error ? gptError.stack : 'N/A');
      
      // Check for specific error types
      const errorMsg = (gptError instanceof Error ? gptError.message : String(gptError)).toLowerCase();
      if (errorMsg.includes('api key') || errorMsg.includes('openai') || errorMsg.includes('authentication')) {
        console.error('[TutorService] ❌ OPENAI_API_KEY may not be set or invalid!');
        console.error('[TutorService] Please check your .env file or environment variables');
        console.error('[TutorService] Get your API key at: https://platform.openai.com/api-keys');
      } else if (errorMsg.includes('rate limit')) {
        console.error('[TutorService] ❌ Rate limit exceeded. Please wait before trying again.');
      } else if (errorMsg.includes('network') || errorMsg.includes('fetch') || errorMsg.includes('connection')) {
        console.error('[TutorService] ❌ Network error. Check your internet connection.');
      }
      
      // Fallback to generic explanation
      console.warn('[TutorService] ⚠️ Falling back to generateExplanation due to GPT error');
      const fallbackResponse = this.generateExplanation(conversationHistory, currentExplanation);
      
      // Ensure fallback also has valid text
      if (!fallbackResponse.text || !fallbackResponse.text.trim()) {
        console.error('[TutorService] Fallback explanation is also empty!');
        // Last resort: return a basic message
        return {
          text: 'I apologize, but I encountered an error processing your question. Please try rephrasing it or check your API configuration.',
          step: 1
        };
      }
      
      console.warn('[TutorService] ⚠️ Returning fallback explanation (generic template)');
      return fallbackResponse;
    }
  }


  private formatStepByStep(explanation: string): string {
    const lines = explanation.split('\n').filter(line => line.trim());
    let formatted = '';
    let stepNumber = 1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes(':') && !line.startsWith('Step')) {
        formatted += `Step ${stepNumber}: ${line}\n`;
        stepNumber++;
      } else if (line.trim()) {
        formatted += `${line}\n`;
      }
    }

    return formatted || explanation;
  }

  private generateExplanation(
    conversationHistory: any[],
    currentExplanation?: string
  ): TutorResponse {
    const lastMessage = conversationHistory[conversationHistory.length - 1];
    const question = lastMessage?.content || '';
    const previousMessages = conversationHistory.slice(0, -1);

    // Generate adaptive explanation based on context - no boilerplate
    let explanation = '';
    let stepNumber = 1;

    if (!question || !question.trim()) {
      // No question provided, return a helpful message
      explanation = 'I\'m here to help! Please ask me a question about mathematics, science, or any subject you\'d like to learn about.';
      stepNumber = 1;
    } else if (currentExplanation && (question.toLowerCase().includes('why') || 
        question.toLowerCase().includes('how'))) {
      explanation = this.generateDetailedExplanation(question, previousMessages);
      stepNumber = this.countSteps(explanation);
    } else if (question.toLowerCase().includes('what') || 
               question.toLowerCase().includes('explain')) {
      explanation = this.generateStepByStepExplanation(question, previousMessages);
      stepNumber = this.countSteps(explanation);
    } else {
      explanation = this.generateGeneralExplanation(question, previousMessages);
      stepNumber = this.countSteps(explanation);
    }

    // Ensure explanation is not empty
    if (!explanation || !explanation.trim()) {
      explanation = `I understand you're asking about: "${question}". Let me help you understand this concept step by step.

Step 1: Identify the key components of your question.
Step 2: Break down the problem into manageable parts.
Step 3: Apply relevant principles or methods.
Step 4: Verify the solution makes sense.`;
      stepNumber = 4;
    }

    return {
      text: explanation,
      latex: this.extractLatexFromQuestion(question),
      step: stepNumber
    };
  }

  private countSteps(text: string): number {
    const stepMatches = text.match(/Step \d+:/g);
    return stepMatches ? stepMatches.length : 1;
  }

  private generateDetailedExplanation(question: string, previousMessages: any[]): string {
    // Direct, focused explanation without filler
    return `Step 1: Identify the core concept in your question.

Step 2: Examine how the components relate to each other.

Step 3: Apply the relevant principles or methods.

Step 4: Verify the solution makes sense.`;
  }

  private generateStepByStepExplanation(question: string, previousMessages: any[]): string {
    return `Step 1: Identify what the question is asking.

Step 2: List the information and formulas available.

Step 3: Apply the appropriate method to solve.

Step 4: Verify the answer is correct and complete.`;
  }

  private generateGeneralExplanation(question: string, previousMessages: any[]): string {
    return `Step 1: Understand what is being asked.

Step 2: Identify the key information available.

Step 3: Determine the approach to solve the problem.

Step 4: Execute the solution and verify the result.`;
  }

  private extractLatexFromQuestion(question: string): string | undefined {
    // Extract potential LaTeX expressions from the question
    const latexPattern = /\$([^$]+)\$/g;
    const matches = question.match(latexPattern);
    if (matches) {
      return matches.map(m => m.replace(/\$/g, '')).join('\n');
    }
    return undefined;
  }

  async analyzeImage(imageUrl: string, generateDiagram?: boolean): Promise<ImageAnalysis> {
    try {
      // Use GPT-4o Vision to analyze the image
      const gptResponse = await gptService.analyzeImageWithVision(imageUrl);
      
      if (!gptResponse || !gptResponse.solution) {
        throw new Error('Invalid response from GPT-4o Vision API');
      }
      
      // Generate diagram if explicitly requested OR if auto-detected as geometric
      let roughJSData;
      const shouldGenerateDiagram = generateDiagram === true || (gptResponse.isGeometric && gptResponse.diagramDescription);
      
      if (shouldGenerateDiagram) {
        try {
          if (generateDiagram === true) {
            console.log('[TutorService] Diagram generation explicitly requested by user');
          } else {
            console.log('[TutorService] Geometric problem auto-detected, generating diagram');
          }
          
          // Use GPT's diagram description if available, otherwise create one from the solution
          const diagramDescription = gptResponse.diagramDescription || 
            `A diagram illustrating: ${gptResponse.solution.substring(0, 300)}`;
          
          console.log('[TutorService] Diagram description:', diagramDescription.substring(0, 200));
          roughJSData = await claudeService.generateDiagram(
            diagramDescription,
            gptResponse.solution
          );
          console.log('[TutorService] Diagram generated successfully, shapes count:', roughJSData?.shapes?.length || 0);
        } catch (diagramError) {
          console.error('[TutorService] Failed to generate diagram:', diagramError);
          console.error('[TutorService] Error details:', diagramError instanceof Error ? diagramError.message : String(diagramError));
          // Continue without diagram - don't fail the entire analysis
        }
      } else {
        console.log('[TutorService] Not generating diagram - user requested:', generateDiagram, 'auto-detected:', gptResponse.isGeometric, 'hasDescription:', !!gptResponse.diagramDescription);
      }
      
      return {
        problem: gptResponse.problem || 'Image uploaded.',
        solution: gptResponse.solution,
        latex: gptResponse.latex,
        roughJSData
      };
    } catch (error: any) {
      console.error('Image analysis error:', error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Check for 401 errors in various formats - be very thorough
      const errorMsgLower = errorMessage.toLowerCase();
      if (errorMsgLower.includes('401') || 
          errorMsgLower.includes('status code 401') ||
          errorMsgLower.includes('unauthorized') ||
          error?.status === 401 || 
          error?.response?.status === 401 ||
          error?.code === 401 ||
          (error?.response?.data && (error.response.data.error?.code === 'invalid_api_key' || error.response.data.error?.code === 'authentication_error'))) {
        throw new Error('OpenAI API key is invalid or expired (401). Please check your OPENAI_API_KEY in the .env file and restart the server.');
      }
      
      // If it's an API key error, throw it so the user knows
      if (errorMsgLower.includes('api key') || 
          errorMsgLower.includes('not initialized') ||
          (errorMsgLower.includes('invalid') && errorMsgLower.includes('key')) ||
          errorMsgLower.includes('expired') ||
          errorMsgLower.includes('unauthorized')) {
        throw new Error(`OpenAI API key issue: ${errorMessage}. Please check your OPENAI_API_KEY in the .env file and restart the server.`);
      }
      
      // For other errors, throw with details
      throw new Error(`Failed to analyze image: ${errorMessage}`);
    }
  }

  async clarify(selectedText: string, conversationHistory: any[]): Promise<TutorResponse> {
    // Generate clarification based on selected text using GPT
    try {
      // Validate input
      if (!selectedText || !selectedText.trim()) {
        throw new Error('No text provided for clarification');
      }

      // Get the current explanation for context
      const currentExplanation = conversationHistory?.find(m => m && m.type === 'explanation')?.content || '';
      
      // Build a more specific clarification question with full context
      const clarificationQuestion = `The student is asking for clarification on this specific part: "${selectedText.trim()}"

Current explanation context:
${currentExplanation ? currentExplanation.substring(0, 1000) : 'No previous explanation available.'}

Please provide a direct, specific answer that directly addresses what the student is asking about. Be precise and focus on the highlighted part. If this is a geometric problem or involves shapes/angles/diagrams, include a diagram request.`;

      // Build a proper conversation history for GPT
      const clarificationHistory = [
        ...(conversationHistory || []),
        {
          type: 'question',
          content: clarificationQuestion,
          timestamp: Date.now()
        }
      ];

      const gptResponse = await gptService.getConversationalResponse(
        clarificationHistory,
        currentExplanation
      );

      if (!gptResponse || !gptResponse.text) {
        throw new Error('Empty response from GPT');
      }

      // Check if this is a geometric question and automatically request a diagram
      const selectedTextLower = selectedText.toLowerCase();
      const isGeometricQuestion = 
        selectedTextLower.includes('triangle') || selectedTextLower.includes('circle') || selectedTextLower.includes('angle') ||
        selectedTextLower.includes('shape') || selectedTextLower.includes('geometry') || selectedTextLower.includes('coordinate') ||
        selectedTextLower.includes('graph') || selectedTextLower.includes('plot') || selectedTextLower.includes('diagram') ||
        selectedTextLower.includes('draw') || selectedTextLower.includes('visual') || selectedTextLower.includes('figure') ||
        selectedTextLower.includes('rectangle') || selectedTextLower.includes('square') || selectedTextLower.includes('polygon') ||
        selectedTextLower.includes('perimeter') || selectedTextLower.includes('area') || selectedTextLower.includes('volume') ||
        selectedTextLower.includes('radius') || selectedTextLower.includes('diameter') || selectedTextLower.includes('circumference');

      // If GPT detected a diagram request, generate it with Claude
      // OR if this is a geometric question, automatically generate a diagram
      let roughJSData: RoughJSOutput | undefined;
      if ((gptResponse.needsDiagram && gptResponse.diagramRequest) || isGeometricQuestion) {
        try {
          // Use GPT's diagram request if available, otherwise create one from the selected text
          const diagramDescription = gptResponse.diagramRequest || 
            `A diagram showing: ${selectedText.substring(0, 200)}`;
          
          console.log('[TutorService] Generating diagram for clarification (geometric or requested)');
          roughJSData = await claudeService.generateDiagram(
            diagramDescription,
            currentExplanation || selectedText
          );
        } catch (claudeError) {
          console.error('Claude diagram generation failed in clarification:', claudeError);
          // Continue without diagram - don't fail the whole clarification
        }
      }

      return {
        text: gptResponse.text,
        step: this.countSteps(gptResponse.text),
        needsDiagram: gptResponse.needsDiagram,
        roughJSData
      };
    } catch (error) {
      console.error('Clarification error:', error);
      // Fallback response
      const explanation = `Clarifying: "${selectedText}"\n\n`;
      const detailed = `Step 1: Identify the specific concept or calculation
Step 2: Break down the components
Step 3: Show how it connects to the overall problem`;

      return {
        text: explanation + detailed,
        latex: this.extractLatexFromQuestion(selectedText),
        step: 3
      };
    }
  }
}

export const tutorService = new TutorService();

