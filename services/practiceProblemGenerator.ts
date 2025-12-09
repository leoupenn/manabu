import OpenAI from 'openai';
import { claudeService, RoughJSOutput } from './claudeService';

export interface PracticeProblem {
  problem: string;
  difficulty?: string;
  topic?: string;
  roughJSData?: RoughJSOutput;
}

class PracticeProblemGenerator {
  private client: OpenAI | null = null;
  private apiKey: string;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || '';
    if (this.apiKey && this.apiKey.trim()) {
      this.client = new OpenAI({ apiKey: this.apiKey });
      console.log('[PracticeProblemGenerator] ✅ Initialized with API key');
    } else {
      console.error('[PracticeProblemGenerator] ❌ OPENAI_API_KEY not set');
    }
  }

  /**
   * Generate similar practice problems based on an original solved problem
   * @param originalProblem - The original problem/question text
   * @param solution - The solution/explanation text
   * @param domain - The subject domain (e.g., "algebra", "geometry")
   * @param count - Number of problems to generate (default: 3)
   * @returns Array of generated practice problems
   */
  async generateSimilarProblems(
    originalProblem: string,
    solution: string,
    domain?: string,
    count: number = 3
  ): Promise<PracticeProblem[]> {
    if (!this.client) {
      throw new Error('OpenAI client not initialized. Please set OPENAI_API_KEY.');
    }

    if (!originalProblem || !originalProblem.trim()) {
      throw new Error('Original problem text is required');
    }

    if (!solution || !solution.trim()) {
      throw new Error('Solution text is required');
    }

      console.log('[PracticeProblemGenerator] Generating', count, 'similar problems');
      console.log('[PracticeProblemGenerator] Original problem:', originalProblem.substring(0, 200));
      console.log('[PracticeProblemGenerator] Domain:', domain || 'not specified');

    try {
      if (!this.client) {
        throw new Error('OpenAI client not initialized. Please set OPENAI_API_KEY.');
      }

      if (!claudeService) {
        console.error('[PracticeProblemGenerator] Claude service not available');
      }

      // Build prompt for GPT to generate similar problems
      const prompt = `You are a math tutor creating practice problems. Generate ${count} similar practice problems based on the following solved problem.

ORIGINAL PROBLEM:
${originalProblem}

SOLUTION/EXPLANATION:
${solution.substring(0, 1000)}${solution.length > 1000 ? '...' : ''}

${domain ? `SUBJECT DOMAIN: ${domain}` : ''}

REQUIREMENTS:
1. Maintain the SAME topic/subject as the original
2. Maintain the SAME problem type (e.g., if original is a quadratic equation, generate quadratic equations)
3. Maintain SIMILAR difficulty level
4. Use DIFFERENT numbers, values, or scenarios
5. Each problem should be solvable using the same approach/method as the original
6. Make the problems varied but clearly related to the original

OUTPUT FORMAT:
Return a JSON object with a "problems" array. Each problem should be a JSON object with:
- "problem": the problem statement/question text
- "difficulty": estimated difficulty level (e.g., "easy", "medium", "hard")
- "topic": the topic/subject area

Example format:
{
  "problems": [
    {
      "problem": "Solve for x: 2x^2 + 5x - 3 = 0",
      "difficulty": "medium",
      "topic": "quadratic equations"
    },
    {
      "problem": "Find the roots of x^2 - 7x + 12 = 0",
      "difficulty": "medium",
      "topic": "quadratic equations"
    }
  ]
}

Return ONLY the JSON object, no markdown, no code blocks, no explanations.`;

      const completion = await this.client.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful math tutor. Generate practice problems in JSON format as requested.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.8, // Higher temperature for more variety
        max_tokens: 2000,
        response_format: { type: 'json_object' } // Force JSON output
      });

      const responseText = completion.choices[0]?.message?.content || '';
      console.log('[PracticeProblemGenerator] GPT response received, length:', responseText.length);

      if (!responseText || !responseText.trim()) {
        throw new Error('Empty response from GPT');
      }

      // Parse JSON response
      let parsed: any;
      try {
        // Remove markdown code blocks if present
        let jsonText = responseText.trim();
        jsonText = jsonText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        
        parsed = JSON.parse(jsonText);
      } catch (parseError) {
        console.error('[PracticeProblemGenerator] JSON parse error:', parseError);
        console.error('[PracticeProblemGenerator] Response text:', responseText.substring(0, 500));
        throw new Error(`Failed to parse JSON from GPT response: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
      }

      // Extract problems array
      // GPT should return { problems: [...] }
      let problems: PracticeProblem[] = [];
      if (parsed.problems && Array.isArray(parsed.problems)) {
        problems = parsed.problems;
      } else if (Array.isArray(parsed)) {
        // Fallback: if it's just an array
        problems = parsed;
      } else if (parsed.problem) {
        // Single problem wrapped in object
        problems = [parsed];
      } else {
        console.error('[PracticeProblemGenerator] Unexpected JSON structure:', parsed);
        throw new Error('Unexpected JSON structure from GPT response. Expected { problems: [...] }');
      }

      // Validate and clean problems
      const validProblems: PracticeProblem[] = problems
        .filter((p: any) => p && p.problem && typeof p.problem === 'string')
        .map((p: any) => ({
          problem: p.problem.trim(),
          difficulty: p.difficulty || undefined,
          topic: p.topic || domain || undefined
        }))
        .slice(0, count); // Ensure we don't exceed requested count

      if (validProblems.length === 0) {
        throw new Error('No valid problems generated from GPT response');
      }

      // Detect geometric problems and generate diagrams with Claude
      const isGeometric = (text: string): boolean => {
        const lower = text.toLowerCase();
        const keywords = [
          'triangle',
          'circle',
          'angle',
          'geometry',
          'coordinate',
          'graph',
          'plot',
          'diagram',
          'rectangle',
          'square',
          'polygon',
          'perimeter',
          'area',
          'volume',
          'radius',
          'diameter',
          'circumference',
          'parallel',
          'perpendicular',
          'intersect',
          'quadrilateral',
          'arc',
          'sector',
          '\\triangle',
          '\\angle',
          '\\pi',
          'sin',
          'cos',
          'tan'
        ];
        return keywords.some(k => lower.includes(k));
      };

      for (const p of validProblems) {
        const geometric = isGeometric(p.problem);
        console.log('[PracticeProblemGenerator] Problem analysis:', {
          topic: p.topic,
          difficulty: p.difficulty,
          isGeometric: geometric,
          hasDiagram: !!p.roughJSData
        });

        if (geometric) {
          try {
            console.log('[PracticeProblemGenerator] Geometric problem detected, generating diagram with Claude');
            const diagram = await claudeService.generateDiagram(
              `A clear, minimal diagram to accompany this problem. Use coordinates or simple shapes. Problem: ${p.problem}`,
              p.problem
            );
            p.roughJSData = diagram;
            console.log('[PracticeProblemGenerator] Diagram generated with', diagram.shapes?.length || 0, 'shapes');
          } catch (error) {
            console.error('[PracticeProblemGenerator] Failed to generate diagram for practice problem:', error);
            console.error('[PracticeProblemGenerator] Claude diagram error stack:', error instanceof Error ? error.stack : 'n/a');
            // Continue without diagram
          }
        }
      }

      console.log('[PracticeProblemGenerator] ✅ Successfully generated', validProblems.length, 'problems');
      return validProblems;
    } catch (error) {
      console.error('[PracticeProblemGenerator] ❌ Error generating practice problems:', error);
      throw error;
    }
  }
}

export const practiceProblemGenerator = new PracticeProblemGenerator();

