// Turns the model's raw JSON into something safe to store.
// The model is never trusted blindly: the shape is validated with zod, unknown
// departments are dropped, dates are checked, and every deadline's quote is matched
// against the real document text to catch invented deadlines.
const { z } = require('zod');
const { DOC_TYPES } = require('../models/Document');

const PRIORITIES = ['low', 'medium', 'high', 'critical'];

const analysisSchema = z.object({
  docType: z.enum(DOC_TYPES),
  departmentCodes: z.array(z.string()).max(5),
  priority: z.enum(PRIORITIES),
  summaryEn: z.array(z.string().min(1)).min(1).max(6),
  summaryMl: z.array(z.string().min(1)).min(1).max(6),
  tags: z.array(z.string()).max(8).default([]),
  deadlines: z.array(z.object({
    obligation: z.string().min(3),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dueDate must be YYYY-MM-DD'),
    departmentCode: z.string().optional(),
    sourceQuote: z.string().min(3),
  })).max(20).default([]),
  confidence: z.number().min(0).max(1),
});

const normalize = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

function quoteAppearsIn(text, quote) {
  return normalize(text).includes(normalize(quote));
}

function isRealDate(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

// raw: parsed model JSON; departments: [{_id, code}]; text: extracted document text
function buildAnalysis(raw, departments, text, { reviewThreshold = 0.7 } = {}) {
  const parsed = analysisSchema.parse(raw);
  const byCode = new Map(departments.map((d) => [d.code.toUpperCase(), d]));
  const reasons = [];

  const deptIds = [...new Set(parsed.departmentCodes.map((c) => c.toUpperCase()))]
    .filter((c) => byCode.has(c))
    .map((c) => byCode.get(c)._id);
  if (deptIds.length === 0) reasons.push('no known department matched');

  const deadlines = [];
  for (const d of parsed.deadlines) {
    if (!isRealDate(d.dueDate)) { reasons.push(`invalid date ${d.dueDate}`); continue; }
    const dept = (d.departmentCode && byCode.get(d.departmentCode.toUpperCase())) || null;
    const department = dept ? dept._id : deptIds[0];
    if (!department) continue;
    const verified = quoteAppearsIn(text, d.sourceQuote);
    if (!verified) reasons.push('a deadline quote was not found in the text');
    deadlines.push({
      department, obligation: d.obligation.trim(), dueDate: new Date(`${d.dueDate}T00:00:00Z`),
      sourceQuote: d.sourceQuote.trim(), verified,
    });
  }

  // Anything suspicious caps confidence just below the threshold, so a human looks at it.
  let confidence = parsed.confidence;
  if (reasons.length) confidence = Math.min(confidence, Math.max(0, reviewThreshold - 0.01));

  return {
    docType: parsed.docType,
    departments: deptIds,
    priority: parsed.priority,
    summary: { en: parsed.summaryEn.map((s) => s.trim()), ml: parsed.summaryMl.map((s) => s.trim()) },
    tags: [...new Set(parsed.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))],
    deadlines,
    confidence: Math.round(confidence * 100) / 100,
    needsReview: confidence < reviewThreshold,
    reviewReasons: [...new Set(reasons)],
  };
}

module.exports = { analysisSchema, buildAnalysis, quoteAppearsIn, normalize, PRIORITIES };
