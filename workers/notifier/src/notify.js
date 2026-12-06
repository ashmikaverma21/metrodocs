// Creates in-app notifications, rings the bell live, and sends the email copy.
// Safe to repeat: a dedupe key stops duplicate notifications, and emailedAt is claimed
// atomically before sending, so an event delivered twice never emails twice.
const { models, EVENTS } = require('@metrodocs/shared');

const { Notification } = models;

const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function serialize(n) {
  return {
    id: n._id.toString(), type: n.type, title: n.title, body: n.body || '',
    documentId: n.document ? n.document.toString() : null, deadlineId: n.deadline ? n.deadline.toString() : null,
    read: n.read, createdAt: n.createdAt,
  };
}

function emailHtml({ title, body, link, points = [] }) {
  const list = points.length ? `<ul>${points.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : '';
  return `<div style="font-family:Arial,sans-serif;max-width:560px">
    <h2 style="margin:0 0 8px">${escapeHtml(title)}</h2>
    <p style="margin:0 0 12px;color:#333">${escapeHtml(body)}</p>${list}
    ${link ? `<p><a href="${link}" style="background:#0a5cff;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Open in MetroDocs</a></p>` : ''}
    <p style="color:#888;font-size:12px">MetroDocs, document intelligence for Kochi Metro Rail</p></div>`;
}

function createNotifier({ rabbit, mailer, logger, webOrigin }) {
  // users: [{ _id, email, name }]; dedupeBase must be unique per event (e.g. "<docId>:processed")
  async function notifyUsers({ users, type, title, body, document, deadline, dedupeBase, points }) {
    const seen = new Set();
    let created = 0;
    let emailed = 0;
    for (const user of users) {
      const userId = user._id.toString();
      if (seen.has(userId)) continue;
      seen.add(userId);

      const dedupeKey = `${dedupeBase}:${userId}`;
      let n;
      let isNew = false;
      try {
        n = await Notification.create({ user: user._id, type, title, body, document, deadline, dedupeKey });
        isNew = true;
      } catch (err) {
        if (err.code !== 11000) throw err;
        n = await Notification.findOne({ dedupeKey }); // already created by an earlier delivery
      }

      if (isNew) {
        created++;
        await rabbit.publish(EVENTS.NOTIFICATION_CREATED, { userId, notification: serialize(n) });
      }

      if (mailer.enabled && user.email) {
        const claimed = await Notification.findOneAndUpdate(
          { _id: n._id, emailedAt: { $exists: false } }, { $set: { emailedAt: new Date() } }
        );
        if (claimed) {
          const link = document ? `${webOrigin}/documents/${document}` : `${webOrigin}/`;
          try {
            await mailer.send({ to: user.email, subject: title, text: `${title}\n\n${body}\n\n${link}`, html: emailHtml({ title, body, link, points }) });
            emailed++;
          } catch (err) {
            await Notification.updateOne({ _id: n._id }, { $unset: { emailedAt: 1 } }); // let the retry send it
            throw err;
          }
        }
      }
    }
    logger.info({ type, dedupeBase, recipients: seen.size, created, emailed }, 'Notified');
  }

  return { notifyUsers };
}

module.exports = { createNotifier, serialize };
