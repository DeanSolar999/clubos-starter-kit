const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data/對話紀錄');
const MAX_MESSAGES = 20;
const EXPIRY_MS = 30 * 60 * 1000;

function getFilePath(userId) {
  return path.join(DATA_DIR, `${userId}.json`);
}

function readStore(userId) {
  const filePath = getFilePath(userId);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeStore(userId, data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(getFilePath(userId), JSON.stringify(data), 'utf8');
}

function isExpired(store) {
  return Date.now() - store.updatedAt > EXPIRY_MS;
}

function getHistory(userId) {
  const store = readStore(userId);
  if (!store || isExpired(store)) return [];
  return store.messages;
}

function addMessage(userId, role, content) {
  let store = readStore(userId);
  if (!store || isExpired(store)) {
    store = { messages: [], updatedAt: Date.now() };
  }
  store.messages.push({ role, content });
  if (store.messages.length > MAX_MESSAGES) {
    store.messages = store.messages.slice(-MAX_MESSAGES);
  }
  store.updatedAt = Date.now();
  writeStore(userId, store);
}

function clearHistory(userId) {
  const filePath = getFilePath(userId);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

module.exports = { getHistory, addMessage, clearHistory };
