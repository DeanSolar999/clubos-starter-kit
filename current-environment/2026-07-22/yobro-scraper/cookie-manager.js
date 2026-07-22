const fs = require('fs');
const path = require('path');

const COOKIE_PATH = path.join(__dirname, 'cookies.json');
const STORAGE_PATH = path.join(__dirname, 'localstorage.json');

function loadCookies() {
  if (!fs.existsSync(COOKIE_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(COOKIE_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function saveCookies(cookies) {
  fs.writeFileSync(COOKIE_PATH, JSON.stringify(cookies, null, 2));
}

function loadStorage() {
  if (!fs.existsSync(STORAGE_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(STORAGE_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function saveStorage(storageData) {
  fs.writeFileSync(STORAGE_PATH, JSON.stringify(storageData, null, 2));
}

function isCookieValid() {
  const cookies = loadCookies();
  if (!cookies || cookies.length === 0) return false;
  const now = Date.now() / 1000;
  const expired = cookies.filter(c => c.expires && c.expires > 0 && c.expires < now);
  return expired.length < cookies.length / 2;
}

module.exports = { loadCookies, saveCookies, loadStorage, saveStorage, isCookieValid };
