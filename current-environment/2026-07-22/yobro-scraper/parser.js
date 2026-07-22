function parseRoster(rawText) {
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
  let venue = '', date = '', time = '';
  const regulars = [];
  const waitlist = [];
  let section = null;

  for (const line of lines) {
    if (line.startsWith('地點：')) {
      venue = line.replace('地點：', '').trim();
    } else if (line.startsWith('時間：')) {
      const m = line.replace('時間：', '').trim();
      const parts = m.match(/^(.+?)\s+(\d+:\d+~\d+:\d+)$/);
      if (parts) { date = parts[1]; time = parts[2]; }
      else { date = m; }
    } else if (line === '正取：') {
      section = 'regular';
    } else if (line === '備取：') {
      section = 'waitlist';
    } else if (line === '關閉' || line === '目前名單') {
      continue;
    } else {
      const nameMatch = line.match(/^\d+\.\s*(.+)$/);
      if (nameMatch && section === 'regular') regulars.push(nameMatch[1].trim());
      else if (nameMatch && section === 'waitlist') waitlist.push(nameMatch[1].trim());
    }
  }
  // 提取 capacity：支援「名額：16」、「徵求名額：16」、「徵求\n名額：16」
  let capacity = 0;
  const capacityMatch = rawText.match(/名額：(\d+)/);
  if (capacityMatch) capacity = parseInt(capacityMatch[1], 10);

  // 提取 price：全形「＄」後的數字，(?![\/\d]) 確保後面不接斜線或數字
  // fallback：若 ＄2305/4 這類日期黏連格式，改取前 3 位
  let price = 0;
  let priceMatch = rawText.match(/＄(\d{3,4})(?![\/\d])/);
  if (!priceMatch) {
    priceMatch = rawText.match(/＄(\d{3})/);
  }
  if (priceMatch) {
    price = parseInt(priceMatch[1], 10);
  }

  return { venue, date, time, regulars, waitlist, capacity, price };
}

function sessionsToMarkdown(sessions) {
  const dayOrder = ['一', '二', '三', '四', '五', '六', '日'];
  const dayLabel = { '一': '週一', '二': '週二', '三': '週三', '四': '週四', '五': '週五', '六': '週六', '日': '週日' };
  const grouped = {};
  for (const s of sessions) {
    const dayMatch = s.date.match(/\((.)\)/);
    const day = dayMatch ? dayMatch[1] : '?';
    if (!grouped[day]) grouped[day] = [];
    grouped[day].push(s);
  }

  const now = new Date().toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei' });
  let md = `# YoBro 場次報名資料\n\n> 擷取時間：${now}\n> 資料來源：solar.yobro.com.tw\n\n---\n`;

  for (const day of dayOrder) {
    if (!grouped[day]) continue;
    md += `\n## ${dayLabel[day]}\n`;
    for (const s of grouped[day]) {
      md += `\n### ${s.label || s.venue}\n`;
      md += `- 場地：${s.venue}\n`;
      md += `- 日期：${s.date} ${s.time}\n`;
      md += `- 費用：$${s.price || '?'}\n`;
      md += `- 報名：${s.registered || s.regulars.length}/${s.capacity || '?'}\n\n`;
      md += `**正取（${s.regulars.length} 人）：**\n`;
      s.regulars.forEach((name, i) => { md += `${i + 1}. ${name}\n`; });
      if (s.waitlist.length > 0) {
        md += `\n**備取（${s.waitlist.length} 人）：**\n`;
        s.waitlist.forEach((name, i) => { md += `${i + 1}. ${name}\n`; });
      }
      md += '\n---\n';
    }
  }
  return md;
}

module.exports = { parseRoster, sessionsToMarkdown };
