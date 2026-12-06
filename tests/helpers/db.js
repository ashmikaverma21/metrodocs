// In-memory MongoDB replica set for API tests (transactions need a replica set).
// The first run downloads a MongoDB binary (~70 MB) once; later runs are fast.
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { mongoose } = require('@metrodocs/shared');

let replSet;

async function startDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replSet.getUri('metrodocs-test'));
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
}

async function clearDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

async function stopDb() {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
}

const silentLogger = { info() {}, warn() {}, error() {}, debug() {}, fatal() {} };

module.exports = { startDb, clearDb, stopDb, silentLogger };
