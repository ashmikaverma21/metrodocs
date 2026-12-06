const { pickAttachments, isAllowedSender, titleFor } = require('../../workers/email-ingest/src/attachments');

test('keeps PDFs (even mislabelled ones) and images, skips the rest', () => {
  const { accepted, skipped } = pickAttachments({
    attachments: [
      { filename: 'notice.pdf', contentType: 'application/octet-stream', size: 1000, content: Buffer.from('x') },
      { filename: 'scan.jpg', contentType: 'image/jpeg', size: 1000, content: Buffer.from('x') },
      { filename: 'logo.png', contentType: 'image/png', size: 100, content: Buffer.from('x'), related: true },
      { filename: 'data.zip', contentType: 'application/zip', size: 100, content: Buffer.from('x') },
      { filename: 'huge.pdf', contentType: 'application/pdf', size: 30 * 1024 * 1024, content: Buffer.from('x') },
    ],
  });
  expect(accepted.map((a) => [a.filename, a.mimeType])).toEqual([['notice.pdf', 'application/pdf'], ['scan.jpg', 'image/jpeg']]);
  expect(skipped).toHaveLength(2);
});

test('sender allow-list supports addresses and @domains', () => {
  expect(isAllowedSender('clerk@kmrl.co.in', ['@kmrl.co.in'])).toBe(true);
  expect(isAllowedSender('someone@gmail.com', ['@kmrl.co.in'])).toBe(false);
  expect(isAllowedSender('someone@gmail.com', [])).toBe(true);
});

test('titles come from the subject, or the file name', () => {
  expect(titleFor('CMRS notice', 'a.pdf', 1)).toBe('CMRS notice');
  expect(titleFor('', 'notice.pdf', 1)).toBe('notice');
  expect(titleFor('Batch', 'a.pdf', 2)).toBe('Batch - a');
});
