const fs = require('fs');
const path = require('path');

const RULES_PATH = path.join(__dirname, 'data', '關鍵字回覆.json');

function loadRules() {
  try {
    return JSON.parse(fs.readFileSync(RULES_PATH, 'utf8'));
  } catch {
    return [];
  }
}

function detectKeywordReply(message) {
  const rules = loadRules();
  for (const rule of rules) {
    if (rule.keywords.some(k => message.includes(k))) {
      return rule;
    }
  }
  return null;
}

function buildReplyMessage(rule) {
  return { type: 'text', text: rule.text };
}

module.exports = { detectKeywordReply, buildReplyMessage };
