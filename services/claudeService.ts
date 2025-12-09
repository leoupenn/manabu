import Anthropic from '@anthropic-ai/sdk';

export interface RoughJSShape {
  type: 'line' | 'circle' | 'rectangle' | 'ellipse' | 'path' | 'arc';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  radius?: number;
  path?: Array<{ x: number; y: number }>;
  startAngle?: number;
  endAngle?: number;
  options?: {
    stroke?: string;
    strokeWidth?: number;
    fill?: string;
    roughness?: number;
    bowing?: number;
  };
}

export interface RoughJSOutput {
  shapes: RoughJSShape[];
  canvasWidth?: number;
  canvasHeight?: number;
}

class ClaudeService {
  private client: Anthropic | null = null;
  private apiKey: string;

  constructor() {
    this.apiKey = process.env.ANTHROPIC_API_KEY || '';
    if (this.apiKey && this.apiKey.trim()) {
      // Validate API key format (Anthropic keys typically start with 'sk-ant-')
      if (!this.apiKey.startsWith('sk-ant-')) {
        console.warn('[ClaudeService] WARNING: ANTHROPIC_API_KEY does not start with "sk-ant-". This may be invalid.');
      }
      this.client = new Anthropic({
        apiKey: this.apiKey
      });
      console.log('[ClaudeService] ✅ Initialized with API key (length:', this.apiKey.length, ')');
      console.log('[ClaudeService] ✅ Claude 3.5 Sonnet is ready for diagram generation');
    } else {
      console.error('[ClaudeService] ❌ ANTHROPIC_API_KEY not set - Claude 3.5 Sonnet will not be available');
      console.error('[ClaudeService] ❌ Diagram generation will fail. Please set ANTHROPIC_API_KEY in .env file');
      console.error('[ClaudeService] Get your API key at: https://console.anthropic.com/');
    }
  }

  async generateDiagram(description: string, context?: string): Promise<RoughJSOutput> {
    console.log('[ClaudeService] ===== GENERATE DIAGRAM CALLED =====');
    
    if (!this.client) {
      const errorMsg = 'Anthropic client not initialized. Please set ANTHROPIC_API_KEY in your .env file.';
      console.error('[ClaudeService] ❌', errorMsg);
      console.error('[ClaudeService] Check your .env file or environment variables for ANTHROPIC_API_KEY');
      throw new Error(errorMsg);
    }
    
    if (!description || !description.trim()) {
      console.error('[ClaudeService] ❌ Diagram description is empty');
      throw new Error('Diagram description is required');
    }

    console.log('[ClaudeService] Diagram description:', description.substring(0, 200));
    console.log('[ClaudeService] Description length:', description.length);
    if (context) {
      console.log('[ClaudeService] Context provided, length:', context.length);
      console.log('[ClaudeService] Context preview:', context.substring(0, 200));
    } else {
      console.log('[ClaudeService] No context provided');
    }

    const systemPrompt = `You are a coding engine. Output ONLY valid JSON for Rough.js.

The JSON must follow this exact structure:
{
  "shapes": [
    {
      "type": "line" | "circle" | "rectangle" | "ellipse" | "path" | "arc",
      "x": number,
      "y": number,
      "width": number (for rectangle/ellipse),
      "height": number (for rectangle/ellipse),
      "radius": number (for circle),
      "path": [{"x": number, "y": number}, ...] (for path),
      "startAngle": number (for arc),
      "endAngle": number (for arc),
      "options": {
        "stroke": "#hexcolor",
        "strokeWidth": number,
        "fill": "#hexcolor" (optional),
        "roughness": number (0-3, default 1),
        "bowing": number (0-5, default 2)
      }
    }
  ],
  "canvasWidth": number (optional, default 800),
  "canvasHeight": number (optional, default 600)
}

Coordinates are relative to canvas (0,0 is top-left).
Use hand-drawn style: roughness 1-2, bowing 1-3.
Output ONLY the JSON, no markdown, no code blocks, no explanations.`;

    const userPrompt = context 
      ? `Context: ${context}\n\nGenerate Rough.js JSON for: ${description}`
      : `Generate Rough.js JSON for: ${description}`;

    try {
      console.log('[ClaudeService] Calling Claude API...');
      console.log('[ClaudeService] Model: claude-3-5-sonnet-20241022');
      console.log('[ClaudeService] Max tokens: 2000');
      
      const message = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2000,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: userPrompt
          }
        ]
      });

      console.log('[ClaudeService] ✅ Claude API call successful');
      console.log('[ClaudeService] Response content blocks:', message.content.length);

      const content = message.content[0];
      if (content.type !== 'text') {
        console.error('[ClaudeService] ❌ Unexpected response type:', content.type);
        throw new Error(`Unexpected response type from Claude: ${content.type}`);
      }

      console.log('[ClaudeService] ✅ Received text response from Claude, length:', content.text.length);
      console.log('[ClaudeService] Response preview:', content.text.substring(0, 300));

      // Extract JSON from response (remove markdown code blocks if present)
      let jsonText = content.text.trim();
      jsonText = jsonText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

      console.log('[ClaudeService] Extracted JSON text, length:', jsonText.length);

      // Parse JSON
      let parsed: RoughJSOutput;
      try {
        parsed = JSON.parse(jsonText) as RoughJSOutput;
      } catch (parseError) {
        console.error('[ClaudeService] JSON parse error:', parseError);
        console.error('[ClaudeService] JSON text that failed to parse:', jsonText.substring(0, 500));
        throw new Error(`Failed to parse JSON from Claude: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
      }

      // Validate structure
      if (!parsed.shapes || !Array.isArray(parsed.shapes)) {
        console.error('[ClaudeService] Invalid JSON structure - missing shapes array');
        console.error('[ClaudeService] Parsed object:', JSON.stringify(parsed, null, 2));
        throw new Error('Invalid JSON structure: missing shapes array');
      }

      // Validate each shape
      const validShapes: RoughJSShape[] = [];
      for (let i = 0; i < parsed.shapes.length; i++) {
        const shape = parsed.shapes[i];
        
        // Check required fields
        if (!shape.type) {
          console.warn(`[ClaudeService] Shape ${i} missing type, skipping`);
          continue;
        }

        // Validate shape based on type
        let isValid = false;
        switch (shape.type) {
          case 'line':
            isValid = !!(shape.path && Array.isArray(shape.path) && shape.path.length >= 2);
            if (!isValid) console.warn(`[ClaudeService] Invalid line shape ${i}: path must have at least 2 points`);
            break;
          case 'circle':
            isValid = !!(shape.x !== undefined && shape.y !== undefined && shape.radius !== undefined && shape.radius > 0);
            if (!isValid) console.warn(`[ClaudeService] Invalid circle shape ${i}: missing x, y, or radius`);
            break;
          case 'rectangle':
            isValid = !!(shape.x !== undefined && shape.y !== undefined && shape.width !== undefined && shape.height !== undefined && shape.width > 0 && shape.height > 0);
            if (!isValid) console.warn(`[ClaudeService] Invalid rectangle shape ${i}: missing or invalid dimensions`);
            break;
          case 'ellipse':
            isValid = !!(shape.x !== undefined && shape.y !== undefined && shape.width !== undefined && shape.height !== undefined && shape.width > 0 && shape.height > 0);
            if (!isValid) console.warn(`[ClaudeService] Invalid ellipse shape ${i}: missing or invalid dimensions`);
            break;
          case 'path':
            isValid = !!(shape.path && Array.isArray(shape.path) && shape.path.length > 0);
            if (!isValid) console.warn(`[ClaudeService] Invalid path shape ${i}: path must have at least 1 point`);
            break;
          case 'arc':
            isValid = !!(shape.x !== undefined && shape.y !== undefined && shape.radius !== undefined && shape.radius > 0 && shape.startAngle !== undefined && shape.endAngle !== undefined);
            if (!isValid) console.warn(`[ClaudeService] Invalid arc shape ${i}: missing required fields`);
            break;
          default:
            console.warn(`[ClaudeService] Unknown shape type "${shape.type}" for shape ${i}, skipping`);
            continue;
        }

        if (isValid) {
          validShapes.push(shape);
        }
      }

      if (validShapes.length === 0) {
        console.error('[ClaudeService] ❌ No valid shapes found after validation');
        console.error('[ClaudeService] Original shapes count:', parsed.shapes.length);
        throw new Error('No valid shapes found in diagram. All shapes failed validation.');
      }

      // Update parsed object with validated shapes
      parsed.shapes = validShapes;

      console.log('[ClaudeService] ✅ Successfully validated diagram');
      console.log('[ClaudeService] Valid shapes:', validShapes.length, 'out of', parsed.shapes.length);
      console.log('[ClaudeService] Canvas size:', parsed.canvasWidth || 800, 'x', parsed.canvasHeight || 600);
      
      // Log shape types for debugging
      const shapeTypes = validShapes.map(s => s.type);
      const typeCounts = shapeTypes.reduce((acc, type) => {
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      console.log('[ClaudeService] Shape types:', typeCounts);

      return parsed;
    } catch (error) {
      console.error('[ClaudeService] ===== CLAUDE API ERROR =====');
      console.error('[ClaudeService] Error type:', error?.constructor?.name);
      console.error('[ClaudeService] Error message:', error instanceof Error ? error.message : String(error));
      
      // Check for specific error types
      const errorMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
      if (errorMsg.includes('api key') || errorMsg.includes('authentication') || errorMsg.includes('401')) {
        console.error('[ClaudeService] ❌ Authentication failed - ANTHROPIC_API_KEY may be invalid');
        console.error('[ClaudeService] Please check your API key at: https://console.anthropic.com/');
      } else if (errorMsg.includes('rate limit') || errorMsg.includes('429')) {
        console.error('[ClaudeService] ❌ Rate limit exceeded. Please wait before trying again.');
      } else if (errorMsg.includes('network') || errorMsg.includes('fetch') || errorMsg.includes('connection')) {
        console.error('[ClaudeService] ❌ Network error. Check your internet connection.');
      } else if (errorMsg.includes('quota') || errorMsg.includes('billing')) {
        console.error('[ClaudeService] ❌ Quota or billing issue. Check your Anthropic account.');
      } else if (error instanceof SyntaxError || errorMsg.includes('parse') || errorMsg.includes('json')) {
        console.error('[ClaudeService] ❌ Failed to parse JSON from Claude response');
        console.error('[ClaudeService] This might mean Claude returned invalid JSON or extra text');
      }
      
      console.error('[ClaudeService] Error stack:', error instanceof Error ? error.stack : 'N/A');
      throw error;
    }
  }
}

export const claudeService = new ClaudeService();

