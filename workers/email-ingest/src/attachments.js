// Decides which email attachments become documents. Pure functions, easy to test.
const { ALLOWED_TYPES, MAX_BYTES } = require('@metrodocs/shared');

const EXT_TYPES = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

// Some mail clients send PDFs as application/octet-stream; trust the extension then.
function resolveType(att) {
  if (ALLOWED_TYPES[att.contentType]) return att.contentType;
  const name = (att.filename || '').toLowerCase();
  const ext = Object.keys(EXT_TYPES).find((e) => name.endsWith(e));
  return ext ? EXT_TYPES[ext] : null;
}

function pickAttachments(parsed) {
  const accepted = [];
  const skipped = [];
  for (const att of parsed.attachments || []) {
    const type = resolveType(att);
    if (att.related) continue; // inline images such as signatures and logos
    if (!type) { skipped.push(`${att.filename || 'unnamed'}: unsupported type`); continue; }
    if (att.size > MAX_BYTES) { skipped.push(`${att.filename}: larger than 20 MB`); continue; }
    accepted.push({ buffer: att.content, filename: att.filename || `attachment.${ALLOWED_TYPES[type]}`, mimeType: type });
  }
  return { accepted, skipped };
}

function isAllowedSender(fromAddress, allowList) {
  if (!allowList.length) return true;
  const from = (fromAddress || '').toLowerCase();
  return allowList.some((a) => (a.startsWith('@') ? from.endsWith(a) : from === a));
}

function titleFor(subject, filename, total) {
  const s = (subject || '').trim();
  const base = filename.replace(/\.[^.]+$/, '');
  if (!s) return base;
  return total > 1 ? `${s} - ${base}` : s;
}

module.exports = { pickAttachments, isAllowedSender, titleFor, resolveType };
