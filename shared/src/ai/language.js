// Detects English vs Malayalam by counting Malayalam script letters (U+0D00 to U+0D7F).
function detectLanguage(text) {
  const letters = (text.match(/\p{L}/gu) || []).length;
  if (!letters) return 'en';
  const malayalam = (text.match(/[ഀ-ൿ]/g) || []).length;
  const ratio = malayalam / letters;
  if (ratio > 0.5) return 'ml';
  if (ratio > 0.05) return 'mixed';
  return 'en';
}

module.exports = { detectLanguage };
