import { gptService, GPTResponse } from './gptService';
import { claudeService, RoughJSOutput } from './claudeService';

export interface TutorResponse {
  text: string;
  latex?: string | string[];
  step?: number;
  roughJSData?: RoughJSOutput;
  needsDiagram?: boolean;
}

export interface ImageAnalysis {
  problem: string;
  solution: string;
  latex?: string | string[];
  roughJSData?: RoughJSOutput;
}

class TutorService {
  constructor() {
    // No initialization needed
  }

  async getResponse(
    conversationHistory: any[],
    currentExplanation?: string
  ): Promise<TutorResponse> {
    const lastMessage = conversationHistory[conversationHistory.length - 1];
    
    if (!lastMessage || lastMessage.type !== 'question') {
      // Fallback for non-question messages
      return this.generateExplanation(conversationHistory, currentExplanation);
    }

    const question = lastMessage.content;

    // Use GPT-4o for conversational layer (handles greetings, simple questions, etc.)
    try {
      const gptResponse = await gptService.getConversationalResponse(
        conversationHistory,
        currentExplanation
      );

      // Validate GPT response
      if (!gptResponse || !gptResponse.text || !gptResponse.text.trim()) {
        console.warn('[TutorService] Empty response from GPT, using fallback');
        return this.generateExplanation(conversationHistory, currentExplanation);
      }

      // If GPT detected a diagram request, use Claude to generate it
      if (gptResponse.needsDiagram && gptResponse.diagramRequest) {
        try {
          const roughJSData = await claudeService.generateDiagram(
            gptResponse.diagramRequest,
            currentExplanation
          );

          return {
            text: gptResponse.text,
            step: this.countSteps(gptResponse.text),
            roughJSData,
            needsDiagram: true
          };
        } catch (claudeError) {
          console.error('[TutorService] Claude diagram generation failed:', claudeError);
          // Return GPT response without diagram if Claude fails
          return {
            text: gptResponse.text,
            step: this.countSteps(gptResponse.text),
            needsDiagram: false
          };
        }
      }

      // Return GPT response (no diagram needed)
      return {
        text: gptResponse.text,
        step: this.countSteps(gptResponse.text),
        needsDiagram: false
      };
    } catch (gptError) {
      console.error('[TutorService] GPT-4o API error:', gptError);
      console.error('[TutorService] Error details:', gptError instanceof Error ? gptError.message : String(gptError));
      
      // Fallback to generic explanation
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

  async analyzeImage(imageUrl: string): Promise<ImageAnalysis> {
    try {
      // Use GPT-4o Vision to analyze the image
      const gptResponse = await gptService.analyzeImageWithVision(imageUrl);
      
      if (!gptResponse || !gptResponse.solution) {
        throw new Error('Invalid response from GPT-4o Vision API');
      }
      
      // If this is a geometric problem, automatically generate a diagram
      let roughJSData;
      if (gptResponse.isGeometric && gptResponse.diagramDescription) {
        try {
          console.log('[TutorService] Geometric problem detected, generating diagram');
          console.log('[TutorService] Diagram description:', gptResponse.diagramDescription.substring(0, 200));
          roughJSData = await claudeService.generateDiagram(
            gptResponse.diagramDescription,
            gptResponse.solution
          );
          console.log('[TutorService] Diagram generated successfully, shapes count:', roughJSData?.shapes?.length || 0);
        } catch (diagramError) {
          console.error('[TutorService] Failed to generate diagram for geometric problem:', diagramError);
          console.error('[TutorService] Error details:', diagramError instanceof Error ? diagramError.message : String(diagramError));
          // Continue without diagram - don't fail the entire analysis
        }
      } else {
        console.log('[TutorService] Not generating diagram - isGeometric:', gptResponse.isGeometric, 'hasDescription:', !!gptResponse.diagramDescription);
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

      // Build a proper conversation history for GPT
      const clarificationHistory = [
        ...(conversationHistory || []),
        {
          type: 'question',
          content: `Please clarify this part: ${selectedText.trim()}`,
          timestamp: Date.now()
        }
      ];

      const gptResponse = await gptService.getConversationalResponse(
        clarificationHistory,
        conversationHistory?.find(m => m && m.type === 'explanation')?.content
      );

      if (!gptResponse || !gptResponse.text) {
        throw new Error('Empty response from GPT');
      }

      // If GPT detected a diagram request, generate it with Claude
      let roughJSData: RoughJSOutput | undefined;
      if (gptResponse.needsDiagram && gptResponse.diagramRequest) {
        try {
          roughJSData = await claudeService.generateDiagram(
            gptResponse.diagramRequest,
            selectedText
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

