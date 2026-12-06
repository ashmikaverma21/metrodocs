// AIProvider: the rest of the system only calls extractText() and analyzeDocument().
// Swapping Gemini for another model (for example a self-hosted one for government data)
// means adding one class here and changing AI_PROVIDER in .env.
const { GeminiProvider } = require('./gemini');
const analysis = require('./analysis');
const { detectLanguage } = require('./language');

function createAIProvider(config) {
  const provider = config.optional('AI_PROVIDER', 'gemini');
  if (provider === 'gemini') {
    return new GeminiProvider({
      apiKey: config.required('GEMINI_API_KEY'),
      model: config.optional('GEMINI_MODEL', 'gemini-3.5-flash'),
    });
  }
  throw new Error(`Unknown AI_PROVIDER: ${provider}`);
}

module.exports = { createAIProvider, detectLanguage, ...analysis };
