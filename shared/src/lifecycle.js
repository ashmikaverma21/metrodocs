// Graceful shutdown for workers: stop taking messages, finish, then disconnect.
const { mongoose } = require('./db');

function onShutdown(logger, rabbit) {
  let stopping = false;
  const stop = async (signal) => {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Shutting down');
    try { if (rabbit) await rabbit.close(); } catch { /* already closed */ }
    try { await mongoose.disconnect(); } catch { /* already closed */ }
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

// Today's date in India as YYYY-MM-DD (the AI resolves "within 14 days" from it).
function todayInIndia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

module.exports = { onShutdown, todayInIndia };
