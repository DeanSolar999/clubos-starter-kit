const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(__dirname, 'data', '報名系統指南.md');

function getRegistrationGuide() {
  try {
    const content = fs.readFileSync(DATA_PATH, 'utf8');
    return `\n\n【報名系統操作指南】\n${content}\n查詢報名、暱稱、強度等問題時根據以上資料回答。`;
  } catch {
    return '';
  }
}

module.exports = { getRegistrationGuide };
