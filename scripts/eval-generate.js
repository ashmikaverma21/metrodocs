// Writes the 30 evaluation PDFs and labels.json into eval/dataset/.
// Usage: npm run eval:generate
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const docs = require('../eval/documents');

const out = path.join(__dirname, '..', 'eval', 'dataset');
fs.mkdirSync(out, { recursive: true });

function write(file, lines) {
  return new Promise((resolve) => {
    const pdf = new PDFDocument({ size: 'A4', margin: 56 });
    const stream = fs.createWriteStream(file);
    pdf.pipe(stream);
    pdf.font('Helvetica-Bold').fontSize(9).fillColor('#999').text('SAMPLE DOCUMENT FOR EVALUATION - FICTIONAL').moveDown();
    pdf.font('Helvetica').fontSize(11).fillColor('#000');
    for (const line of lines) pdf.text(line).moveDown(0.6);
    pdf.end();
    stream.on('finish', resolve);
  });
}

(async () => {
  const labels = [];
  for (const d of docs) {
    const file = `${d.id}.pdf`;
    await write(path.join(out, file), d.lines);
    labels.push({ id: d.id, file, docType: d.docType, departments: d.departments, deadlines: d.deadlines });
  }
  fs.writeFileSync(path.join(out, 'labels.json'), `${JSON.stringify(labels, null, 2)}\n`);
  console.log(`Wrote ${docs.length} PDFs and labels.json to eval/dataset/`);
})();
