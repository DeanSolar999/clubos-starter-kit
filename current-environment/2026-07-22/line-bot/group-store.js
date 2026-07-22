const path = require('path');
const fs = require('fs');

const GROUPS_FILE = path.join(__dirname, 'data', 'groups.json');

function loadGroups() {
  try {
    return JSON.parse(fs.readFileSync(GROUPS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function getGroupId(name) {
  return loadGroups()[name] || null;
}

function getAllGroups() {
  return loadGroups();
}

module.exports = { getGroupId, getAllGroups };
