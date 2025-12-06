import OpenAI from 'openai';

/**
 * Generate an appropriate session name from a question or problem text
 */
export async function generateSessionName(questionOrProblem: string): Promise<string> {
  try {
    if (!questionOrProblem || !questionOrProblem.trim()) {
      return 'Untitled Session';
    }

    const text = questionOrProblem.trim();

    // If the text is short enough, use it directly
    if (text.length <= 60) {
      return text;
    }

    // For longer text, use GPT to generate a concise title
    try {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error('OpenAI API key not configured');
      }

      const client = new OpenAI({ apiKey });
      const completion = await client.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'Generate a concise, descriptive title (maximum 60 characters) for a math problem or question. Return only the title, no quotes, no prefix like "Title:", just the title itself.'
          },
          {
            role: 'user',
            content: `Generate a title for this problem/question:\n\n${text.substring(0, 500)}`
          }
        ],
        temperature: 0.7,
        max_tokens: 30
      });

      const title = completion.choices[0]?.message?.content?.trim() || '';
      // Remove quotes if present
      const cleanTitle = title.replace(/^["']|["']$/g, '').trim();
      if (cleanTitle && cleanTitle.length <= 60) {
        return cleanTitle;
      }
    } catch (gptError) {
      console.warn('[SessionNameGenerator] GPT title generation failed, using fallback:', gptError);
    }

    // Fallback: Use first sentence or first 60 characters
    const firstSentence = text.split(/[.!?]/)[0].trim();
    if (firstSentence.length > 0 && firstSentence.length <= 60) {
      return firstSentence;
    }

    // Last resort: Truncate to 60 chars
    return text.substring(0, 57).trim() + '...';
  } catch (error) {
    console.error('[SessionNameGenerator] Error generating session name:', error);
    // Fallback to simple truncation
    if (!questionOrProblem) return 'Untitled Session';
    return questionOrProblem.length > 60 
      ? questionOrProblem.substring(0, 57).trim() + '...'
      : questionOrProblem.trim();
  }
}

