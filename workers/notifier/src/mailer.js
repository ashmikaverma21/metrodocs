// Email sending. Optional: without SMTP settings the system still works with in-app
// notifications only. EMAIL_OVERRIDE_TO sends every email to one inbox, which is how
// the demo works (the seeded users have made-up @metrodocs.dev addresses).
const nodemailer = require('nodemailer');

function createMailer(config, logger) {
  // EMAIL_ENABLED=false pauses emails (for example during a bulk evaluation run)
  // without removing the SMTP settings. In-app notifications continue as usual.
  if (config.optional('EMAIL_ENABLED', 'true') === 'false') {
    logger.info('Email paused (EMAIL_ENABLED=false): in-app notifications only');
    return { enabled: false, send: async () => {} };
  }
  const host = config.optional('SMTP_HOST', '') || 'smtp.gmail.com';
  const user = config.optional('SMTP_USER', '');
  const pass = (config.optional('SMTP_PASS', '') || '').replace(/\s+/g, ''); // app passwords are shown with spaces
  if (!user || !pass) {
    const missing = [!user && 'SMTP_USER', !pass && 'SMTP_PASS'].filter(Boolean).join(' and ');
    logger.info(`Email disabled (${missing} not set in .env): in-app notifications only`);
    return { enabled: false, send: async () => {} };
  }

  const port = Number(config.optional('SMTP_PORT', 465));
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const from = config.optional('EMAIL_FROM', `MetroDocs <${user}>`);
  const override = config.optional('EMAIL_OVERRIDE_TO', '');
  logger.info({ host, override: override || null }, 'Email enabled');

  async function send({ to, subject, html, text }) {
    const actualTo = override || to;
    const note = override && override !== to ? `<p style="color:#888;font-size:12px">Demo mode: originally addressed to ${to}</p>` : '';
    await transport.sendMail({ from, to: actualTo, subject, text, html: html + note });
  }

  return { enabled: true, send };
}

module.exports = { createMailer };
