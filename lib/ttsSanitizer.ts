/**
 * Sanitizes text for Text-to-Speech by converting mathematical notation
 * and LaTeX to spoken equivalents that TTS systems can handle better
 * 
 * This translator ensures LaTeX symbols and commands are read correctly
 * instead of as raw LaTeX input, similar to how ElevenLabs TTS handles it.
 */

/**
 * Converts mathematical symbols and LaTeX to spoken text
 */
export function sanitizeTextForTTS(text: string): string {
  if (!text || typeof text !== 'string') {
    return '';
  }

  let sanitized = text;

  // First, remove or convert LaTeX delimiters and replace with spoken equivalents
  // Handle inline math: $...$ or \(...\)
  sanitized = sanitized.replace(/\$([^$]+)\$/g, (match, content) => {
    return ` ${convertMathToSpeech(content)} `;
  });
  
  sanitized = sanitized.replace(/\\\(([^)]+)\\\)/g, (match, content) => {
    return ` ${convertMathToSpeech(content)} `;
  });

  // Handle display math: $$...$$ or \[...\]
  sanitized = sanitized.replace(/\$\$([^$]+)\$\$/g, (match, content) => {
    return ` ${convertMathToSpeech(content)} `;
  });
  
  sanitized = sanitized.replace(/\\\[([^\]]+)\\\]/g, (match, content) => {
    return ` ${convertMathToSpeech(content)} `;
  });

  // Remove any remaining LaTeX block delimiters that might have been missed
  sanitized = sanitized.replace(/\$\$?/g, ' ');
  sanitized = sanitized.replace(/\\\[|\\\]/g, ' ');
  sanitized = sanitized.replace(/\\\(|\\\)/g, ' ');

  // Convert common mathematical symbols to words (before LaTeX processing)
  // Arithmetic operators
  sanitized = sanitized.replace(/×/g, ' times ');
  sanitized = sanitized.replace(/÷/g, ' divided by ');
  sanitized = sanitized.replace(/±/g, ' plus or minus ');
  sanitized = sanitized.replace(/∓/g, ' minus or plus ');
  sanitized = sanitized.replace(/⋅/g, ' dot ');
  sanitized = sanitized.replace(/∙/g, ' bullet ');
  
  // Comparison operators
  sanitized = sanitized.replace(/≤/g, ' less than or equal to ');
  sanitized = sanitized.replace(/≥/g, ' greater than or equal to ');
  sanitized = sanitized.replace(/≠/g, ' not equal to ');
  sanitized = sanitized.replace(/≈/g, ' approximately equal to ');
  sanitized = sanitized.replace(/≅/g, ' congruent to ');
  sanitized = sanitized.replace(/≃/g, ' asymptotically equal to ');
  sanitized = sanitized.replace(/∼/g, ' similar to ');
  sanitized = sanitized.replace(/∝/g, ' proportional to ');
  sanitized = sanitized.replace(/≡/g, ' equivalent to ');
  
  // Calculus and analysis
  sanitized = sanitized.replace(/∞/g, ' infinity ');
  sanitized = sanitized.replace(/∑/g, ' sum ');
  sanitized = sanitized.replace(/∏/g, ' product ');
  sanitized = sanitized.replace(/∫/g, ' integral ');
  sanitized = sanitized.replace(/∮/g, ' contour integral ');
  sanitized = sanitized.replace(/∬/g, ' double integral ');
  sanitized = sanitized.replace(/∭/g, ' triple integral ');
  sanitized = sanitized.replace(/√/g, ' square root of ');
  sanitized = sanitized.replace(/∆/g, ' delta ');
  sanitized = sanitized.replace(/∇/g, ' nabla ');
  sanitized = sanitized.replace(/∂/g, ' partial derivative ');
  
  // Set theory
  sanitized = sanitized.replace(/∈/g, ' in ');
  sanitized = sanitized.replace(/∉/g, ' not in ');
  sanitized = sanitized.replace(/⊂/g, ' subset of ');
  sanitized = sanitized.replace(/⊃/g, ' superset of ');
  sanitized = sanitized.replace(/⊆/g, ' subset of or equal to ');
  sanitized = sanitized.replace(/⊇/g, ' superset of or equal to ');
  sanitized = sanitized.replace(/∪/g, ' union ');
  sanitized = sanitized.replace(/∩/g, ' intersection ');
  sanitized = sanitized.replace(/∖/g, ' set minus ');
  sanitized = sanitized.replace(/∅/g, ' empty set ');
  sanitized = sanitized.replace(/ℕ/g, ' natural numbers ');
  sanitized = sanitized.replace(/ℤ/g, ' integers ');
  sanitized = sanitized.replace(/ℚ/g, ' rational numbers ');
  sanitized = sanitized.replace(/ℝ/g, ' real numbers ');
  sanitized = sanitized.replace(/ℂ/g, ' complex numbers ');
  
  // Geometry
  sanitized = sanitized.replace(/∠/g, ' angle ');
  sanitized = sanitized.replace(/°/g, ' degrees ');
  sanitized = sanitized.replace(/′/g, ' prime ');
  sanitized = sanitized.replace(/″/g, ' double prime ');
  sanitized = sanitized.replace(/∥/g, ' parallel to ');
  sanitized = sanitized.replace(/⊥/g, ' perpendicular to ');
  
  // Arrows
  sanitized = sanitized.replace(/→/g, ' right arrow ');
  sanitized = sanitized.replace(/←/g, ' left arrow ');
  sanitized = sanitized.replace(/↑/g, ' up arrow ');
  sanitized = sanitized.replace(/↓/g, ' down arrow ');
  sanitized = sanitized.replace(/⇒/g, ' implies ');
  sanitized = sanitized.replace(/⇐/g, ' implied by ');
  sanitized = sanitized.replace(/⇔/g, ' if and only if ');
  sanitized = sanitized.replace(/↔/g, ' left right arrow ');
  
  // Logic
  sanitized = sanitized.replace(/∧/g, ' and ');
  sanitized = sanitized.replace(/∨/g, ' or ');
  sanitized = sanitized.replace(/¬/g, ' not ');
  sanitized = sanitized.replace(/∀/g, ' for all ');
  sanitized = sanitized.replace(/∃/g, ' there exists ');
  sanitized = sanitized.replace(/∄/g, ' there does not exist ');
  
  // Other symbols
  sanitized = sanitized.replace(/ℵ/g, ' aleph ');
  sanitized = sanitized.replace(/ℏ/g, ' h bar ');
  sanitized = sanitized.replace(/ℯ/g, ' e ');
  sanitized = sanitized.replace(/ℼ/g, ' pi ');
  sanitized = sanitized.replace(/ℽ/g, ' gamma ');
  
  // Handle standalone math operators that might sound weird
  // Only replace when they appear in mathematical contexts (surrounded by spaces or at word boundaries)
  sanitized = sanitized.replace(/(\s|^)([+\-*/=<>])(\s|$)/g, (match, before, op, after) => {
    const replacements: { [key: string]: string } = {
      '+': ' plus ',
      '-': ' minus ',
      '*': ' times ',
      '/': ' divided by ',
      '=': ' equals ',
      '<': ' less than ',
      '>': ' greater than '
    };
    return before + (replacements[op] || op) + after;
  });
  
  // Handle common math notation patterns
  sanitized = sanitized.replace(/(\d+)\s*×\s*(\d+)/g, '$1 times $2');
  sanitized = sanitized.replace(/(\d+)\s*÷\s*(\d+)/g, '$1 divided by $2');
  sanitized = sanitized.replace(/(\d+)\s*±\s*(\d+)/g, '$1 plus or minus $2');

  // Convert Greek letters to their names (comprehensive list)
  const greekLetters: { [key: string]: string } = {
    // Lowercase
    'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 
    'ε': 'epsilon', 'ζ': 'zeta', 'η': 'eta', 
    'θ': 'theta', 'ι': 'iota', 'κ': 'kappa', 'λ': 'lambda', 
    'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'ο': 'omicron',
    'π': 'pi', 'ρ': 'rho', 'σ': 'sigma', 'ς': 'sigma', 'τ': 'tau', 
    'υ': 'upsilon', 'φ': 'phi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega',
    // Uppercase
    'Α': 'Alpha', 'Β': 'Beta', 'Γ': 'Gamma', 'Δ': 'Delta', 
    'Ε': 'Epsilon', 'Ζ': 'Zeta', 'Η': 'Eta', 'Θ': 'Theta', 
    'Ι': 'Iota', 'Κ': 'Kappa', 'Λ': 'Lambda', 'Μ': 'Mu', 
    'Ν': 'Nu', 'Ξ': 'Xi', 'Ο': 'Omicron', 'Π': 'Pi', 
    'Ρ': 'Rho', 'Σ': 'Sigma', 'Τ': 'Tau', 'Υ': 'Upsilon',
    'Φ': 'Phi', 'Χ': 'Chi', 'Ψ': 'Psi', 'Ω': 'Omega'
  };

  for (const [symbol, name] of Object.entries(greekLetters)) {
    sanitized = sanitized.replace(new RegExp(symbol, 'g'), ` ${name} `);
  }

  // Handle LaTeX commands that might appear outside delimiters (non-greedy matching)
  // Process these before the general LaTeX cleanup
  // Fractions
  sanitized = sanitized.replace(/\\frac\{([^}]+?)\}\{([^}]+?)\}/g, (match, num, den) => {
    return ` ${convertMathToSpeech(num)} divided by ${convertMathToSpeech(den)} `;
  });
  sanitized = sanitized.replace(/\\dfrac\{([^}]+?)\}\{([^}]+?)\}/g, (match, num, den) => {
    return ` ${convertMathToSpeech(num)} divided by ${convertMathToSpeech(den)} `;
  });
  sanitized = sanitized.replace(/\\tfrac\{([^}]+?)\}\{([^}]+?)\}/g, (match, num, den) => {
    return ` ${convertMathToSpeech(num)} divided by ${convertMathToSpeech(den)} `;
  });
  
  // Roots
  sanitized = sanitized.replace(/\\sqrt\[([^\]]+?)\]\{([^}]+?)\}/g, (match, n, content) => {
    return ` ${n}-th root of ${convertMathToSpeech(content)} `;
  });
  sanitized = sanitized.replace(/\\sqrt\{([^}]+?)\}/g, (match, content) => {
    return ` square root of ${convertMathToSpeech(content)} `;
  });
  
  // Sums and integrals with limits
  sanitized = sanitized.replace(/\\sum_\{([^}]+?)\}\^\{([^}]+?)\}/g, (match, from, to) => {
    return ` sum from ${convertMathToSpeech(from)} to ${convertMathToSpeech(to)} `;
  });
  sanitized = sanitized.replace(/\\sum_\{([^}]+?)\}/g, (match, from) => {
    return ` sum from ${convertMathToSpeech(from)} `;
  });
  sanitized = sanitized.replace(/\\sum\^\{([^}]+?)\}/g, (match, to) => {
    return ` sum to ${convertMathToSpeech(to)} `;
  });
  sanitized = sanitized.replace(/\\int_\{([^}]+?)\}\^\{([^}]+?)\}/g, (match, from, to) => {
    return ` integral from ${convertMathToSpeech(from)} to ${convertMathToSpeech(to)} `;
  });
  sanitized = sanitized.replace(/\\int_\{([^}]+?)\}/g, (match, from) => {
    return ` integral from ${convertMathToSpeech(from)} `;
  });
  sanitized = sanitized.replace(/\\int\^\{([^}]+?)\}/g, (match, to) => {
    return ` integral to ${convertMathToSpeech(to)} `;
  });
  sanitized = sanitized.replace(/\\prod_\{([^}]+?)\}\^\{([^}]+?)\}/g, (match, from, to) => {
    return ` product from ${convertMathToSpeech(from)} to ${convertMathToSpeech(to)} `;
  });
  
  // Limits
  sanitized = sanitized.replace(/\\lim_\{([^}]+?)\}/g, (match, variable) => {
    return ` limit as ${convertMathToSpeech(variable)} `;
  });
  sanitized = sanitized.replace(/\\lim\b/g, ' limit ');
  
  // Logarithms
  sanitized = sanitized.replace(/\\log_\{([^}]+?)\}/g, (match, base) => {
    return ` log base ${convertMathToSpeech(base)} of `;
  });
  sanitized = sanitized.replace(/\\ln\b/g, ' natural log of ');
  sanitized = sanitized.replace(/\\log\b/g, ' log of ');
  
  // Trigonometric functions
  sanitized = sanitized.replace(/\\sin\b/g, ' sine ');
  sanitized = sanitized.replace(/\\cos\b/g, ' cosine ');
  sanitized = sanitized.replace(/\\tan\b/g, ' tangent ');
  sanitized = sanitized.replace(/\\sec\b/g, ' secant ');
  sanitized = sanitized.replace(/\\csc\b/g, ' cosecant ');
  sanitized = sanitized.replace(/\\cot\b/g, ' cotangent ');
  sanitized = sanitized.replace(/\\arcsin\b/g, ' arc sine ');
  sanitized = sanitized.replace(/\\arccos\b/g, ' arc cosine ');
  sanitized = sanitized.replace(/\\arctan\b/g, ' arc tangent ');
  sanitized = sanitized.replace(/\\arcsec\b/g, ' arc secant ');
  sanitized = sanitized.replace(/\\arccsc\b/g, ' arc cosecant ');
  sanitized = sanitized.replace(/\\arccot\b/g, ' arc cotangent ');
  
  // Hyperbolic functions
  sanitized = sanitized.replace(/\\sinh\b/g, ' hyperbolic sine ');
  sanitized = sanitized.replace(/\\cosh\b/g, ' hyperbolic cosine ');
  sanitized = sanitized.replace(/\\tanh\b/g, ' hyperbolic tangent ');
  sanitized = sanitized.replace(/\\sech\b/g, ' hyperbolic secant ');
  sanitized = sanitized.replace(/\\csch\b/g, ' hyperbolic cosecant ');
  sanitized = sanitized.replace(/\\coth\b/g, ' hyperbolic cotangent ');
  
  // Other functions
  sanitized = sanitized.replace(/\\exp\b/g, ' exponential of ');
  sanitized = sanitized.replace(/\\min\b/g, ' minimum ');
  sanitized = sanitized.replace(/\\max\b/g, ' maximum ');
  sanitized = sanitized.replace(/\\sup\b/g, ' supremum ');
  sanitized = sanitized.replace(/\\inf\b/g, ' infimum ');
  sanitized = sanitized.replace(/\\gcd\b/g, ' greatest common divisor ');
  sanitized = sanitized.replace(/\\lcm\b/g, ' least common multiple ');
  sanitized = sanitized.replace(/\\det\b/g, ' determinant ');
  sanitized = sanitized.replace(/\\dim\b/g, ' dimension ');
  sanitized = sanitized.replace(/\\rank\b/g, ' rank ');
  sanitized = sanitized.replace(/\\trace\b/g, ' trace ');
  sanitized = sanitized.replace(/\\arg\b/g, ' argument ');
  sanitized = sanitized.replace(/\\deg\b/g, ' degree ');
  
  // Binomials
  sanitized = sanitized.replace(/\\binom\{([^}]+?)\}\{([^}]+?)\}/g, (match, n, k) => {
    return ` binomial coefficient ${convertMathToSpeech(n)} choose ${convertMathToSpeech(k)} `;
  });

  // Remove any remaining LaTeX commands that we haven't handled
  // This catches things like \text{}, \mathrm{}, etc.
  sanitized = sanitized.replace(/\\[a-zA-Z]+\{([^}]+)\}/g, '$1');
  sanitized = sanitized.replace(/\\[a-zA-Z]+/g, '');
  
  // Remove remaining LaTeX special characters
  sanitized = sanitized.replace(/\\/g, ' ');

  // Add pauses before step numbers (Step 1:, Step 2:, etc.) to make it clear they're not equation numbers
  // This helps TTS distinguish step numbers from mathematical numbers
  sanitized = sanitized.replace(/([^,\s])\s*(Step\s+)(\d+)(\s*:)/gi, (match, before, stepWord, number, colon) => {
    // Add a comma pause before the step number to create a natural pause
    return `${before}, ${stepWord}${number}${colon}`;
  });
  
  // Also handle numbered steps without "Step" prefix (1., 2., etc.) at the start of lines
  sanitized = sanitized.replace(/([.!?]\s+|^|\n)\s*(\d+)(\s*[.:]\s+)/g, (match, before, number, after) => {
    // Add a comma pause before the number
    return `${before}, ${number}${after}`;
  });

  // Clean up extra spaces and normalize whitespace
  sanitized = sanitized.replace(/\s+/g, ' ').trim();

  return sanitized;
}

/**
 * Converts mathematical expressions to speech-friendly text
 */
function convertMathToSpeech(mathContent: string): string {
  let speech = mathContent;

  // Handle fractions (non-greedy to avoid matching too much)
  speech = speech.replace(/\\frac\{([^}]+?)\}\{([^}]+?)\}/g, (match, num, den) => {
    return `${convertMathToSpeech(num)} divided by ${convertMathToSpeech(den)}`;
  });

  // Handle exponents/superscripts
  speech = speech.replace(/\^\{([^}]+?)\}/g, (match, exp) => {
    return ` to the power of ${convertMathToSpeech(exp)}`;
  });
  speech = speech.replace(/\^([a-zA-Z0-9])/g, ' to the power of $1');

  // Handle subscripts
  speech = speech.replace(/_\{([^}]+?)\}/g, (match, sub) => {
    return ` sub ${convertMathToSpeech(sub)}`;
  });
  speech = speech.replace(/_([a-zA-Z0-9])/g, ' sub $1');

  // Handle square roots (non-greedy)
  speech = speech.replace(/\\sqrt\[([^\]]+?)\]\{([^}]+?)\}/g, (match, n, content) => {
    return `${n}-th root of ${convertMathToSpeech(content)}`;
  });
  speech = speech.replace(/\\sqrt\{([^}]+?)\}/g, (match, content) => {
    return `square root of ${convertMathToSpeech(content)}`;
  });

  // Handle common functions (already handled above, but keep for compatibility)
  speech = speech.replace(/\\sin\b/g, 'sine');
  speech = speech.replace(/\\cos\b/g, 'cosine');
  speech = speech.replace(/\\tan\b/g, 'tangent');
  speech = speech.replace(/\\ln\b/g, 'natural log');
  speech = speech.replace(/\\log\b/g, 'log');
  speech = speech.replace(/\\exp\b/g, 'exponential');

  // Handle Greek letters in LaTeX (comprehensive list)
  const greekLaTeXCommands: { [key: string]: string } = {
    '\\alpha': 'alpha', '\\beta': 'beta', '\\gamma': 'gamma', '\\delta': 'delta',
    '\\epsilon': 'epsilon', '\\varepsilon': 'epsilon', '\\zeta': 'zeta', '\\eta': 'eta',
    '\\theta': 'theta', '\\vartheta': 'theta', '\\iota': 'iota', '\\kappa': 'kappa',
    '\\lambda': 'lambda', '\\mu': 'mu', '\\nu': 'nu', '\\xi': 'xi',
    '\\omicron': 'omicron', '\\pi': 'pi', '\\varpi': 'pi', '\\rho': 'rho',
    '\\varrho': 'rho', '\\sigma': 'sigma', '\\varsigma': 'sigma', '\\tau': 'tau',
    '\\upsilon': 'upsilon', '\\phi': 'phi', '\\varphi': 'phi', '\\chi': 'chi',
    '\\psi': 'psi', '\\omega': 'omega',
    '\\Alpha': 'Alpha', '\\Beta': 'Beta', '\\Gamma': 'Gamma', '\\Delta': 'Delta',
    '\\Epsilon': 'Epsilon', '\\Zeta': 'Zeta', '\\Eta': 'Eta', '\\Theta': 'Theta',
    '\\Iota': 'Iota', '\\Kappa': 'Kappa', '\\Lambda': 'Lambda', '\\Mu': 'Mu',
    '\\Nu': 'Nu', '\\Xi': 'Xi', '\\Omicron': 'Omicron', '\\Pi': 'Pi',
    '\\Rho': 'Rho', '\\Sigma': 'Sigma', '\\Tau': 'Tau', '\\Upsilon': 'Upsilon',
    '\\Phi': 'Phi', '\\Chi': 'Chi', '\\Psi': 'Psi', '\\Omega': 'Omega'
  };
  
  for (const [command, name] of Object.entries(greekLaTeXCommands)) {
    speech = speech.replace(new RegExp(command.replace(/\\/g, '\\\\') + '\\b', 'g'), name);
  }

  // Handle operators (comprehensive list)
  // Arithmetic
  speech = speech.replace(/\\times\b/g, ' times ');
  speech = speech.replace(/\\cdot\b/g, ' dot ');
  speech = speech.replace(/\\ast\b/g, ' asterisk ');
  speech = speech.replace(/\\star\b/g, ' star ');
  speech = speech.replace(/\\div\b/g, ' divided by ');
  speech = speech.replace(/\\pm\b/g, ' plus or minus ');
  speech = speech.replace(/\\mp\b/g, ' minus or plus ');
  
  // Comparison
  speech = speech.replace(/\\leq\b/g, ' less than or equal to ');
  speech = speech.replace(/\\geq\b/g, ' greater than or equal to ');
  speech = speech.replace(/\\neq\b/g, ' not equal to ');
  speech = speech.replace(/\\ne\b/g, ' not equal to ');
  speech = speech.replace(/\\approx\b/g, ' approximately equal to ');
  speech = speech.replace(/\\simeq\b/g, ' asymptotically equal to ');
  speech = speech.replace(/\\cong\b/g, ' congruent to ');
  speech = speech.replace(/\\sim\b/g, ' similar to ');
  speech = speech.replace(/\\propto\b/g, ' proportional to ');
  speech = speech.replace(/\\equiv\b/g, ' equivalent to ');
  speech = speech.replace(/\\ll\b/g, ' much less than ');
  speech = speech.replace(/\\gg\b/g, ' much greater than ');
  speech = speech.replace(/\\prec\b/g, ' precedes ');
  speech = speech.replace(/\\succ\b/g, ' succeeds ');
  speech = speech.replace(/\\preceq\b/g, ' precedes or equal to ');
  speech = speech.replace(/\\succeq\b/g, ' succeeds or equal to ');
  
  // Calculus and analysis
  speech = speech.replace(/\\infty\b/g, ' infinity ');
  speech = speech.replace(/\\partial\b/g, ' partial ');
  speech = speech.replace(/\\nabla\b/g, ' nabla ');
  speech = speech.replace(/\\sum\b/g, ' sum ');
  speech = speech.replace(/\\prod\b/g, ' product ');
  speech = speech.replace(/\\int\b/g, ' integral ');
  speech = speech.replace(/\\oint\b/g, ' contour integral ');
  speech = speech.replace(/\\iint\b/g, ' double integral ');
  speech = speech.replace(/\\iiint\b/g, ' triple integral ');
  speech = speech.replace(/\\lim\b/g, ' limit ');
  
  // Set theory
  speech = speech.replace(/\\in\b/g, ' in ');
  speech = speech.replace(/\\notin\b/g, ' not in ');
  speech = speech.replace(/\\subset\b/g, ' subset of ');
  speech = speech.replace(/\\supset\b/g, ' superset of ');
  speech = speech.replace(/\\subseteq\b/g, ' subset of or equal to ');
  speech = speech.replace(/\\supseteq\b/g, ' superset of or equal to ');
  speech = speech.replace(/\\cup\b/g, ' union ');
  speech = speech.replace(/\\cap\b/g, ' intersection ');
  speech = speech.replace(/\\setminus\b/g, ' set minus ');
  speech = speech.replace(/\\emptyset\b/g, ' empty set ');
  speech = speech.replace(/\\varnothing\b/g, ' empty set ');
  speech = speech.replace(/\\mathbb\{N\}/g, ' natural numbers ');
  speech = speech.replace(/\\mathbb\{Z\}/g, ' integers ');
  speech = speech.replace(/\\mathbb\{Q\}/g, ' rational numbers ');
  speech = speech.replace(/\\mathbb\{R\}/g, ' real numbers ');
  speech = speech.replace(/\\mathbb\{C\}/g, ' complex numbers ');
  
  // Logic
  speech = speech.replace(/\\land\b/g, ' and ');
  speech = speech.replace(/\\lor\b/g, ' or ');
  speech = speech.replace(/\\neg\b/g, ' not ');
  speech = speech.replace(/\\lnot\b/g, ' not ');
  speech = speech.replace(/\\forall\b/g, ' for all ');
  speech = speech.replace(/\\exists\b/g, ' there exists ');
  speech = speech.replace(/\\nexists\b/g, ' there does not exist ');
  speech = speech.replace(/\\implies\b/g, ' implies ');
  speech = speech.replace(/\\iff\b/g, ' if and only if ');
  
  // Arrows
  speech = speech.replace(/\\rightarrow\b/g, ' right arrow ');
  speech = speech.replace(/\\to\b/g, ' to ');
  speech = speech.replace(/\\leftarrow\b/g, ' left arrow ');
  speech = speech.replace(/\\gets\b/g, ' gets ');
  speech = speech.replace(/\\leftrightarrow\b/g, ' left right arrow ');
  speech = speech.replace(/\\Rightarrow\b/g, ' implies ');
  speech = speech.replace(/\\Leftarrow\b/g, ' implied by ');
  speech = speech.replace(/\\Leftrightarrow\b/g, ' if and only if ');
  speech = speech.replace(/\\mapsto\b/g, ' maps to ');
  
  // Geometry
  speech = speech.replace(/\\angle\b/g, ' angle ');
  speech = speech.replace(/\\parallel\b/g, ' parallel to ');
  speech = speech.replace(/\\perp\b/g, ' perpendicular to ');
  speech = speech.replace(/\\triangle\b/g, ' triangle ');
  
  // Other symbols
  speech = speech.replace(/\\aleph\b/g, ' aleph ');
  speech = speech.replace(/\\hbar\b/g, ' h bar ');
  speech = speech.replace(/\\ell\b/g, ' ell ');
  speech = speech.replace(/\\prime\b/g, ' prime ');
  speech = speech.replace(/\\ldots\b/g, ' dot dot dot ');
  speech = speech.replace(/\\cdots\b/g, ' center dot dot dot ');
  speech = speech.replace(/\\vdots\b/g, ' vertical dots ');
  speech = speech.replace(/\\ddots\b/g, ' diagonal dots ');
  
  // Handle common math environments and formatting
  speech = speech.replace(/\\text\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathrm\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathbf\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathit\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathsf\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathtt\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathcal\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathbb\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\mathfrak\{([^}]+)\}/g, '$1');
  
  // Handle accents (remove them, keep the base character)
  speech = speech.replace(/\\hat\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\check\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\breve\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\acute\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\grave\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\tilde\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\bar\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\vec\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\dot\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\ddot\{([^}]+)\}/g, '$1');
  
  // Handle overline and underline
  speech = speech.replace(/\\overline\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\underline\{([^}]+)\}/g, '$1');
  
  // Handle big operators
  speech = speech.replace(/\\bigcup\b/g, ' big union ');
  speech = speech.replace(/\\bigcap\b/g, ' big intersection ');
  speech = speech.replace(/\\bigvee\b/g, ' big or ');
  speech = speech.replace(/\\bigwedge\b/g, ' big and ');
  speech = speech.replace(/\\bigoplus\b/g, ' big oplus ');
  speech = speech.replace(/\\bigotimes\b/g, ' big otimes ');
  speech = speech.replace(/\\bigodot\b/g, ' big odot ');
  
  // Handle spacing commands
  speech = speech.replace(/\\,/g, ' ');
  speech = speech.replace(/\\;/g, ' ');
  speech = speech.replace(/\\!/g, '');
  speech = speech.replace(/\\quad\b/g, ' ');
  speech = speech.replace(/\\qquad\b/g, ' ');
  speech = speech.replace(/\\hspace\{[^}]+\}/g, ' ');
  speech = speech.replace(/\\vspace\{[^}]+\}/g, ' ');
  
  // Handle delimiters (remove them)
  speech = speech.replace(/\\left\(/g, ' ');
  speech = speech.replace(/\\right\)/g, ' ');
  speech = speech.replace(/\\left\[/g, ' ');
  speech = speech.replace(/\\right\]/g, ' ');
  speech = speech.replace(/\\left\{/g, ' ');
  speech = speech.replace(/\\right\}/g, ' ');
  speech = speech.replace(/\\left\|/g, ' ');
  speech = speech.replace(/\\right\|/g, ' ');
  speech = speech.replace(/\\left\./g, ' ');
  speech = speech.replace(/\\right\./g, ' ');
  
  // Handle matrix environments (simplify to just the content)
  // Use [\s\S] instead of . with s flag for ES2017 compatibility
  speech = speech.replace(/\\begin\{matrix\}([\s\S]*?)\\end\{matrix\}/g, '$1');
  speech = speech.replace(/\\begin\{pmatrix\}([\s\S]*?)\\end\{pmatrix\}/g, '$1');
  speech = speech.replace(/\\begin\{bmatrix\}([\s\S]*?)\\end\{bmatrix\}/g, '$1');
  speech = speech.replace(/\\begin\{vmatrix\}([\s\S]*?)\\end\{vmatrix\}/g, '$1');
  speech = speech.replace(/\\begin\{Vmatrix\}([\s\S]*?)\\end\{Vmatrix\}/g, '$1');
  
  // Handle array environments
  speech = speech.replace(/\\begin\{array\}([\s\S]*?)\\end\{array\}/g, '$1');
  
  // Handle cases environment
  // Use [\s\S] instead of . with s flag for ES2017 compatibility
  speech = speech.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, '$1');
  
  // Handle align and equation environments
  speech = speech.replace(/\\begin\{align\*?\}([\s\S]*?)\\end\{align\*?\}/g, '$1');
  speech = speech.replace(/\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g, '$1');
  
  // Handle line breaks in matrices (replace with comma)
  speech = speech.replace(/\\\\/g, ' , ');

  // Remove remaining LaTeX commands (backslash followed by letters)
  speech = speech.replace(/\\[a-zA-Z]+\{([^}]+)\}/g, '$1');
  speech = speech.replace(/\\[a-zA-Z]+/g, '');

  // Clean up braces, brackets, and special characters
  speech = speech.replace(/[{}]/g, ' ');
  speech = speech.replace(/[\[\]]/g, ' ');
  speech = speech.replace(/\\/g, ' ');
  speech = speech.replace(/\s+/g, ' ').trim();

  return speech;
}

