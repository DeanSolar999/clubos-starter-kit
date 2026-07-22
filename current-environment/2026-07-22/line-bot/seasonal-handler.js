const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(__dirname, 'data', '季繳名單.json');

function getSeasonalContext() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    let text = `\n\n【${raw.season} 季繳名單】更新：${raw.updatedAt}\n`;
    for (const v of raw.venues) {
      text += `${v.label}（${v.members.length}人）：${v.members.join('、')}\n`;
    }
    const total = raw.venues.reduce((s, v) => s + v.members.length, 0);
    text += `季繳總人數：${total} 人\n`;
    text += `\n查詢季繳時直接列出該場名單，不用再問使用者。若問「某人有沒有季繳」，比對所有場次回答。`;
    return text;
  } catch {
    return '';
  }
}

module.exports = { getSeasonalContext };
