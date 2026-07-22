const fs = require('fs');
const path = require('path');

const DATA_PATH = path.join(__dirname, 'data', '羽球規則.json');

function getRulesContext() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    let text = `\n\n【BWF 羽球規則】${raw.note}\n`;
    for (const cat of raw.categories) {
      text += `\n＝${cat.name}＝\n`;
      for (const r of cat.rules) {
        text += `• ${r.title}：${r.content}\n`;
      }
    }
    text += `\n查詢規則時根據以上資料回答，用球員聽得懂的白話說明。若問題超出資料範圍，建議查閱 BWF 官網。`;
    return text;
  } catch {
    return '';
  }
}

module.exports = { getRulesContext };
