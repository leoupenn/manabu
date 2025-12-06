import OpenAI from 'openai';

interface GenerateSessionNameOptions {
  questionOrProblem?: string;
  explanation?: string;
  domain?: string;
}

/**
 * Generate an appropriate session name from a question/problem and optionally explanation content
 * This creates more accurate and descriptive names by considering the full context
 */
export async function generateSessionName(
  questionOrProblem?: string,
  explanation?: string,
  domain?: string
): Promise<string> {
  try {
    // If we have explanation content, use it for better naming
    // Otherwise fall back to question/problem
    const hasExplanation = explanation && explanation.trim().length > 0;
    const hasQuestion = questionOrProblem && questionOrProblem.trim().length > 0;
    
    if (!hasExplanation && !hasQuestion) {
      return 'Untitled Session';
    }

    // Build context for AI
    let contextText = '';
    if (hasQuestion) {
      contextText += `Problem/Question: ${questionOrProblem!.trim()}\n\n`;
    }
    if (hasExplanation) {
      // Use first part of explanation (most important part)
      const explanationPreview = explanation!.trim().substring(0, 800);
      contextText += `Explanation: ${explanationPreview}`;
      if (explanation!.length > 800) {
        contextText += '...';
      }
    }

    // If the question/problem alone is short and descriptive, use it directly
    if (hasQuestion && !hasExplanation && questionOrProblem!.trim().length <= 60) {
      return questionOrProblem!.trim();
    }

    // Use GPT to generate a concise, descriptive title
    try {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error('OpenAI API key not configured');
      }

      const client = new OpenAI({ apiKey });
      
      // Build a more specific prompt based on what we have
      let systemPrompt = 'You are a helpful assistant that generates concise, descriptive titles for educational content. ';
      systemPrompt += 'Generate a title (maximum 60 characters) that accurately describes the problem or topic being explained. ';
      systemPrompt += 'The title should be specific and informative, not generic. ';
      systemPrompt += 'Return only the title, no quotes, no prefix like "Title:", just the title itself.';
      
      if (domain) {
        systemPrompt += ` The subject domain is: ${domain}.`;
      }
      
      let userPrompt = '';
      if (hasExplanation) {
        userPrompt = `Based on this problem and its explanation, generate a descriptive title:\n\n${contextText}`;
      } else {
        userPrompt = `Generate a descriptive title for this problem/question:\n\n${questionOrProblem!.trim().substring(0, 500)}`;
      }

      const completion = await client.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: userPrompt
          }
        ],
        temperature: 0.7,
        max_tokens: 40
      });

      const title = completion.choices[0]?.message?.content?.trim() || '';
      // Remove quotes if present
      const cleanTitle = title.replace(/^["']|["']$/g, '').trim();
      
      // Validate length
      if (cleanTitle && cleanTitle.length <= 60) {
        console.log('[SessionNameGenerator] Generated title:', cleanTitle);
        return cleanTitle;
      } else if (cleanTitle) {
        // If too long, truncate intelligently
        const truncated = cleanTitle.substring(0, 57).trim() + '...';
        console.log('[SessionNameGenerator] Title too long, truncated:', truncated);
        return truncated;
      }
    } catch (gptError) {
      console.warn('[SessionNameGenerator] GPT title generation failed, using fallback:', gptError);
    }

    // Fallback strategies
    if (hasExplanation) {
      // Try to extract a key phrase from the explanation
      const firstSentence = explanation!.split(/[.!?]/)[0].trim();
      if (firstSentence.length > 0 && firstSentence.length <= 60) {
        return firstSentence;
      }
    }
    
    if (hasQuestion) {
      // Use first sentence or first 60 characters of question
      const firstSentence = questionOrProblem!.split(/[.!?]/)[0].trim();
      if (firstSentence.length > 0 && firstSentence.length <= 60) {
        return firstSentence;
      }
      // Last resort: Truncate to 60 chars
      return questionOrProblem!.substring(0, 57).trim() + '...';
    }

    // Final fallback
    return 'Untitled Session';
  } catch (error) {
    console.error('[SessionNameGenerator] Error generating session name:', error);
    // Fallback to simple truncation
    if (questionOrProblem && questionOrProblem.trim()) {
      return questionOrProblem.length > 60 
        ? questionOrProblem.substring(0, 57).trim() + '...'
        : questionOrProblem.trim();
    }
    return 'Untitled Session';
  }
}

/**
 * Update session name based on accumulated content
 * This can be called after saving pages to improve the name
 */
export async function updateSessionName(
  questionOrProblem?: string,
  explanation?: string,
  domain?: string
): Promise<string> {
  return generateSessionName(questionOrProblem, explanation, domain);
}

