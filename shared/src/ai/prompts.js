const { DOC_TYPES } = require('../models/Document');

const OCR_PROMPT = `Transcribe all text in this document exactly as written.
- Keep Malayalam text in Malayalam script and English text in English. Do not translate.
- Keep the original line breaks and numbering. Include headers, reference numbers and dates.
- Do not summarise, explain or add anything. Return only the transcribed text.
- If there is no readable text at all, return an empty response.`;

function analysisPrompt({ text, departments, today }) {
  const deptList = departments
    .map((d) => `- ${d.code}: ${d.name}${d.keywords && d.keywords.length ? ` (keywords: ${d.keywords.join(', ')})` : ''}`)
    .join('\n');

  return `You process incoming documents for Kochi Metro Rail Limited (KMRL), a metro rail operator in Kerala, India.
Documents can be in English, Malayalam or both. Today's date is ${today}.

Departments (use only these codes):
${deptList}

Return JSON with:
- docType: one of ${DOC_TYPES.join(', ')}.
- departmentCodes: codes of the departments that must act on or know about this document (1 to 3, most relevant first).
- priority: critical (safety risk or regulator order), high (deadline within 14 days or money at stake), medium, or low.
- summaryEn: 3 to 5 short bullet points in English. Each must state a concrete fact, action or number from the document.
- summaryMl: the same points in natural Malayalam.
- tags: up to 6 short lowercase keywords (equipment, trainset ids, vendors, topics).
- deadlines: every obligation with a due date. For each:
  - obligation: what must be done and by whom, in one sentence.
  - dueDate: YYYY-MM-DD. Indian dates are written DD.MM.YYYY. If the document says "within N days", count from the document's own date (or today if it has none).
  - departmentCode: the department responsible.
  - sourceQuote: the exact sentence from the document that states this deadline, copied word for word. Never paraphrase.
  Return an empty list if there are no deadlines. Never invent a deadline.
- confidence: 0 to 1, how sure you are about the classification and deadlines. Use below 0.7 if the text is unclear, partial or ambiguous.

Document text:
"""
${text}
"""`;
}

module.exports = { OCR_PROMPT, analysisPrompt };
