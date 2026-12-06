// Reads the text layer of a digital PDF (free and instant). Scanned PDFs have no
// text layer, so they come back nearly empty and go to the vision model instead.
async function extractPdfText(buffer) {
  const { getDocumentProxy, extractText } = await import('unpdf'); // unpdf is an ES module
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { totalPages, text } = await extractText(pdf, { mergePages: true });
  return { text: (text || '').trim(), pageCount: totalPages };
}

// Characters that are not whitespace: a fair measure of "is there real text here".
const meaningfulLength = (text) => (text || '').replace(/\s/g, '').length;

// Enough text per page that this PDF is digital, not a scan.
function hasTextLayer(text, pageCount) {
  return meaningfulLength(text) >= Math.max(100, 40 * (pageCount || 1));
}

module.exports = { extractPdfText, meaningfulLength, hasTextLayer };
