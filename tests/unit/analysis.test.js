// The AI output guard: nothing the model says is stored without these checks.
const { ai } = require('@metrodocs/shared');

const departments = [
  { _id: 'M1', code: 'MNT' },
  { _id: 'S1', code: 'SAF' },
];
const text = 'A compliance report with inspection records shall be submitted to this office on or before 28.12.2026.';
const good = () => ({
  docType: 'regulatory_notice',
  departmentCodes: ['MNT', 'saf'],
  priority: 'critical',
  summaryEn: ['Brake wear found'],
  summaryMl: ['ബ്രേക്ക്'],
  tags: ['Brakes', 'brakes', 'TS07'],
  deadlines: [{ obligation: 'Submit compliance report', dueDate: '2026-12-28', departmentCode: 'MNT', sourceQuote: text }],
  confidence: 0.92,
});

describe('buildAnalysis', () => {
  test('accepts a clean answer and keeps confidence', () => {
    const r = ai.buildAnalysis(good(), departments, text);
    expect(r.departments).toEqual(['M1', 'S1']);
    expect(r.tags).toEqual(['brakes', 'ts07']);
    expect(r.deadlines[0].verified).toBe(true);
    expect(r.needsReview).toBe(false);
    expect(r.confidence).toBe(0.92);
  });

  test('a quote that is not in the text is flagged and sent to review', () => {
    const raw = good();
    raw.deadlines[0].sourceQuote = 'Report due by 28 December.';
    const r = ai.buildAnalysis(raw, departments, text);
    expect(r.deadlines[0].verified).toBe(false);
    expect(r.needsReview).toBe(true);
    expect(r.confidence).toBeLessThan(0.7);
  });

  test('quote matching ignores spacing and case differences', () => {
    const raw = good();
    raw.deadlines[0].sourceQuote = `  ${text.toUpperCase().replace(/ /g, '   ')} `;
    expect(ai.buildAnalysis(raw, departments, text).deadlines[0].verified).toBe(true);
  });

  test('impossible dates are dropped', () => {
    const raw = good();
    raw.deadlines[0].dueDate = '2026-02-30';
    const r = ai.buildAnalysis(raw, departments, text);
    expect(r.deadlines).toHaveLength(0);
    expect(r.needsReview).toBe(true);
  });

  test('unknown departments are ignored; none known means review', () => {
    const raw = good();
    raw.departmentCodes = ['XYZ'];
    raw.deadlines[0].departmentCode = 'XYZ';
    const r = ai.buildAnalysis(raw, departments, text);
    expect(r.departments).toEqual([]);
    expect(r.needsReview).toBe(true);
  });

  test('wrong shapes are rejected by zod', () => {
    expect(() => ai.buildAnalysis({ ...good(), docType: 'memo' }, departments, text)).toThrow();
    expect(() => ai.buildAnalysis({ ...good(), priority: 'urgent' }, departments, text)).toThrow();
    const raw = good();
    raw.deadlines[0].dueDate = '28.12.2026';
    expect(() => ai.buildAnalysis(raw, departments, text)).toThrow();
  });
});

describe('detectLanguage', () => {
  test('English, Malayalam and mixed', () => {
    expect(ai.detectLanguage('Brake inspection report')).toBe('en');
    expect(ai.detectLanguage('ബ്രേക്ക് പരിശോധന റിപ്പോർട്ട്')).toBe('ml');
    expect(ai.detectLanguage('Ref 114 ബ്രേക്ക് inspection report due date')).toBe('mixed');
  });
});
