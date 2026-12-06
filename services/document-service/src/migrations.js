// One-off fixes applied at startup. Each must be safe to run every time.
const { models } = require('@metrodocs/shared');

// The first search index used MongoDB's default language field, which broke saving
// Malayalam documents ("language override unsupported: ml"). Replace it if present.
async function fixSearchIndex(logger) {
  const collection = models.Document.collection;
  let indexes = [];
  try {
    indexes = await collection.indexes();
  } catch (err) {
    if (err.codeName === 'NamespaceNotFound') return; // no documents yet
    throw err;
  }
  for (const idx of indexes) {
    const isText = idx.key && idx.key._fts === 'text';
    if (isText && idx.language_override !== 'searchLanguage') {
      await collection.dropIndex(idx.name);
      logger.info({ index: idx.name }, 'Dropped old search index');
    }
  }
  await models.Document.createIndexes();
}

async function runMigrations(logger) {
  await fixSearchIndex(logger);
}

module.exports = { runMigrations };
