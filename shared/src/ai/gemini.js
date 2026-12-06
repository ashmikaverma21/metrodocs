// Gemini implementation of the AI provider.
// Errors are tagged retryable or not, so the queue knows whether trying again can help.
const { GoogleGenAI, Type, createPartFromUri } = require('@google/genai');
const { DOC_TYPES } = require('../models/Document');
const { OCR_PROMPT, analysisPrompt } = require('./prompts');
const { PRIORITIES } = require('./analysis');

const INLINE_LIMIT = 14 * 1024 * 1024; // bigger files go through the Files API

// Response schema Gemini must follow (its OpenAPI-style subset).
const ANALYSIS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    docType: { type: Type.STRING, enum: DOC_TYPES },
    departmentCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
    priority: { type: Type.STRING, enum: PRIORITIES },
    summaryEn: { type: Type.ARRAY, items: { type: Type.STRING } },
    summaryMl: { type: Type.ARRAY, items: { type: Type.STRING } },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    deadlines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          obligation: { type: Type.STRING },
          dueDate: { type: Type.STRING },
          departmentCode: { type: Type.STRING },
          sourceQuote: { type: Type.STRING },
        },
        required: ['obligation', 'dueDate', 'sourceQuote'],
      },
    },
    confidence: { type: Type.NUMBER },
  },
  required: ['docType', 'departmentCodes', 'priority', 'summaryEn', 'summaryMl', 'tags', 'deadlines', 'confidence'],
};

function tagError(err) {
  const status = err.status || (err.response && err.response.status);
  // Rate limits, overload and network trouble can pass; a rejected request will not.
  err.retryable = !status || status === 429 || status >= 500 || status === 401 || status === 403;
  if (status === 400) err.message = `Gemini rejected the request: ${err.message}`;
  return err;
}

class GeminiProvider {
  constructor({ apiKey, model }) {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async _filePart(buffer, mimeType) {
    if (buffer.length <= INLINE_LIMIT) {
      return { inlineData: { mimeType, data: buffer.toString('base64') } };
    }
    const file = await this.ai.files.upload({ file: new Blob([buffer], { type: mimeType }), config: { mimeType } });
    return createPartFromUri(file.uri, file.mimeType);
  }

  // Scans, photos and Malayalam PDFs: read the text with the vision model.
  async extractText({ buffer, mimeType }) {
    try {
      const res = await this.ai.models.generateContent({
        model: this.model,
        contents: [{ role: 'user', parts: [await this._filePart(buffer, mimeType), { text: OCR_PROMPT }] }],
        config: { temperature: 0 },
      });
      return (res.text || '').trim();
    } catch (err) {
      throw tagError(err);
    }
  }

  // Classify, summarise and find deadlines in one call. Returns parsed JSON (unvalidated).
  async analyzeDocument({ text, departments, today, previousError }) {
    let prompt = analysisPrompt({ text, departments, today });
    if (previousError) {
      prompt += `\n\nYour previous answer was rejected: ${previousError}. Return corrected JSON that follows the rules exactly.`;
    }
    try {
      const res = await this.ai.models.generateContent({
        model: this.model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: ANALYSIS_SCHEMA },
      });
      return JSON.parse(res.text);
    } catch (err) {
      if (err instanceof SyntaxError) { err.retryable = true; throw err; }
      throw tagError(err);
    }
  }
}

module.exports = { GeminiProvider };
