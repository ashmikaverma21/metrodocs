// Polls an IMAP inbox (Gmail) for unread mail and imports the attachments through the
// same ingest path as web uploads. A message is marked read only once it is handled,
// so a temporary failure (storage or database down) is simply retried on the next poll.
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { ingestFile } = require('@metrodocs/shared');
const { pickAttachments, isAllowedSender, titleFor } = require('./attachments');

function createPoller({ imap, storage, logger, allowList }) {
  let running = false;

  async function pollOnce() {
    if (running) return;
    running = true;
    const client = new ImapFlow({ ...imap, logger: false });
    const handled = [];
    try {
      await client.connect();
      const lock = await client.getMailboxLock('INBOX');
      try {
        for await (const msg of client.fetch({ seen: false }, { uid: true, source: true })) {
          const parsed = await simpleParser(msg.source);
          const from = parsed.from && parsed.from.value[0] ? parsed.from.value[0].address : '';
          const ref = parsed.messageId || `uid:${msg.uid}`;
          const log = { from, subject: parsed.subject, messageId: ref };

          if (!isAllowedSender(from, allowList)) {
            logger.warn(log, 'Sender not allowed, ignoring email');
            handled.push(msg.uid);
            continue;
          }

          const { accepted, skipped } = pickAttachments(parsed);
          if (skipped.length) logger.info({ ...log, skipped }, 'Some attachments skipped');
          if (!accepted.length) {
            logger.info(log, 'No usable attachments');
            handled.push(msg.uid);
            continue;
          }

          try {
            for (const att of accepted) {
              const { document, duplicate } = await ingestFile({
                storage, buffer: att.buffer, originalName: att.filename, mimeType: att.mimeType,
                title: titleFor(parsed.subject, att.filename, accepted.length), source: 'email', sourceRef: ref,
              });
              logger.info({ ...log, file: att.filename, documentId: document._id.toString(), duplicate }, duplicate ? 'Already imported' : 'Imported from email');
            }
            handled.push(msg.uid);
          } catch (err) {
            logger.error({ ...log, err: err.message }, 'Import failed, will retry on next poll');
          }
        }
        if (handled.length) await client.messageFlagsAdd(handled, ['\\Seen'], { uid: true });
      } finally {
        lock.release();
      }
      await client.logout();
    } catch (err) {
      // imapflow's message is just "Command failed"; the server's own answer says why.
      logger.error({
        err: err.message,
        server: err.responseText || null,
        code: err.serverResponseCode || err.code || null,
        authFailed: Boolean(err.authenticationFailed),
        hint: err.authenticationFailed
          ? 'Gmail rejected the login: check IMAP_USER and the 16-letter app password (2-Step Verification must be on)'
          : undefined,
      }, 'Mailbox poll failed');
      try { await client.logout(); } catch { /* already closed */ }
    } finally {
      running = false;
    }
  }

  return { pollOnce };
}

module.exports = { createPoller };
