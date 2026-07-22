const https = require('https');

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbweUCqvH02gp-ck_skwD4FT-z7fbpWZqoqJ5qOzkC2ZfM8V-3Q-iJJCkKxGPer6XFjL/exec';
const SHEET_ID = process.env.FINANCE_SHEET_ID || '';
const CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=0`;

const FALLBACK_SUMMARY = `【2026 上半年財務摘要】
場地收支：
月曜中壢：上半年淨 $4,606（S1 +$3,226 / S2 +$1,380）
月曜南港：上半年淨 -$5,402（S1 -$2,802 / S2 -$2,600）
火曜太平：上半年淨 $17,853（S1 +$17,473 / S2 +$380）
水曜二重：上半年淨 -$3,003（S1 +$25,247 / S2 -$28,250）※S2 場地費為全季估算 $90,000
水曜77：上半年淨 $5,162（S1 +$11,442 / S2 -$6,280）
木曜大同：上半年淨 $224（S1 -$444 / S2 +$668）
土曜興雅：上半年淨 $69,452（S1 +$60,242 / S2 +$9,210）
日曜中正：上半年淨 -$10,657（S1 -$3,617 / S2 -$7,040）※S2 季費待補

年度總計：
S1 總收入 $508,488 / S1 總支出 $385,551 / S1 淨收支 +$122,937
S2 季繳總收入 $329,198 / S2 場地支出 $361,730 / S2 淨收支 -$32,532
上半年總淨收支 +$90,405

季繳成員數：
月曜中壢 S1:25人 S2:20人 | 月曜南港 S1:9人 S2:11人 | 火曜太平 S1:18人 S2:18人
水曜二重 S1:20人 S2:20人 | 水曜77 S1:13人 S2:12人 | 木曜大同 S1:26人 S2:28人
土曜興雅 S1:26人 S2:29人 | 日曜中正 S1:7人 S2:10人
全團 S2 季繳：148 人（台北 128 人 / 桃園 32 人）`;

let currentSummary = FALLBACK_SUMMARY;
let lastUpdated = null;
let currentMonthly = null;
let monthlyUpdated = null;

function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      if (res.statusCode === 302 || res.statusCode === 301) {
        return fetchCSV(res.headers.location).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`財務 CSV 回傳 HTTP ${res.statusCode}`));
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy(new Error('財務 CSV 請求逾時（15s）'));
    });
  });
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuote = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuote) {
      if (ch === '"' && next === '"') { field += '"'; i++; }
      else if (ch === '"') { inQuote = false; }
      else { field += ch; }
    } else {
      if (ch === '"') { inQuote = true; }
      else if (ch === ',') { row.push(field.trim()); field = ''; }
      else if (ch === '\n') { row.push(field.trim()); rows.push(row); row = []; field = ''; }
      else if (ch === '\r') { /* skip */ }
      else { field += ch; }
    }
  }
  if (field || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
}

function buildSummary(rows) {
  const lines = ['【2026 財務摘要（自動更新）'];
  const updated = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
  lines.push(`更新時間：${updated}`);
  lines.push('');
  lines.push('場地收支：');

  for (const row of rows) {
    if (!row[0]) continue;
    const venue = row[0];
    if (venue === '場地' || venue.includes('年度') || venue.includes('數據') || venue === '場地小計') continue;
    if (venue.includes('其他') || venue.includes('月份') || venue.includes('年度總計') || venue.includes('資料說明')) break;

    const s1Net = row[8] || '0';
    const s2Net = row[16] || '0';
    const halfNet = row[17] || '0';
    const note = row[18] || '';

    const fmt = v => {
      const n = Number(String(v).replace(/,/g, '').replace(/^--/, '-'));
      return n < 0 ? '-$' + Math.abs(n).toLocaleString() : '+$' + n.toLocaleString();
    };
    const fmtHalf = v => {
      const n = Number(String(v).replace(/,/g, '').replace(/^--/, '-'));
      return n < 0 ? '-$' + Math.abs(n).toLocaleString() : '$' + n.toLocaleString();
    };
    lines.push(`${venue}：上半年淨 ${fmtHalf(halfNet)}（S1 ${fmt(s1Net)} / S2 ${fmt(s2Net)}）${note ? '※' + note : ''}`);
  }

  const totalsStart = rows.findIndex(r => r[0] && r[0].includes('年度總計'));
  if (totalsStart >= 0) {
    lines.push('');
    lines.push('年度總計：');
    for (let i = totalsStart + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r[0] || r[0].includes('資料說明')) break;
      if (r[1]) {
        const n = Number(String(r[1]).replace(/,/g, '').replace(/^--/, '-'));
        const val = n < 0 ? '-$' + Math.abs(n).toLocaleString() : '$' + n.toLocaleString();
        lines.push(`${r[0]}：${val}`);
      }
    }
  }

  return lines.join('\n');
}

function buildSummaryFromScript(data) {
  const lines = ['【2026 財務摘要（自動更新）】'];
  const updated = new Date(Date.now() + 8 * 3600000).toLocaleString('zh-TW');
  lines.push(`更新時間：${updated}`, '', '場地收支：');
  for (const v of (data.venues || [])) {
    if (!v.name) continue;
    lines.push(`${v.name}：上半年淨 ${v.halfNet}（S1 ${v.s1Net} / S2 ${v.s2Net}）${v.note ? '※' + v.note : ''}`);
  }
  if ((data.totals || []).length > 0) {
    lines.push('', '年度總計：');
    for (const t of data.totals) lines.push(`${t.label}：${t.value}`);
  }
  return lines.join('\n');
}

async function refreshFinance() {
  // 優先從 Apps Script 取（免 Google auth）
  try {
    const res = await fetch(`${APPS_SCRIPT_URL}?type=finance`, { redirect: 'follow' });
    if (res.ok) {
      const json = await res.json();
      if (json.finance && !json.finance.error) {
        currentSummary = buildSummaryFromScript(json.finance);
        lastUpdated = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
        console.log(`[finance] Apps Script 財務更新完成：${lastUpdated}`);
        return currentSummary;
      }
    }
  } catch (e) {
    console.warn('[finance] Apps Script 讀取失敗，fallback 到 CSV：', e.message);
  }

  // Fallback：原本的 CSV 方式
  if (!SHEET_ID) {
    console.warn('未設定 FINANCE_SHEET_ID 環境變數，使用預設財務摘要');
    return currentSummary;
  }
  const csv = await fetchCSV(CSV_URL);
  const rows = parseCSV(csv);
  if (rows.length < 5) {
    throw new Error('財務 CSV 資料不足，可能是格式異常或權限問題');
  }
  currentSummary = buildSummary(rows);
  lastUpdated = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
  console.log(`[finance] CSV 財務資料更新完成：${lastUpdated}`);
  return currentSummary;
}

function getFinanceSummary() {
  return currentSummary;
}

function getFinanceStatus() {
  return { lastUpdated, isLive: lastUpdated !== null };
}

// ─── 月報 ───

const MONTH_KEYS   = ['jan','feb','mar','apr','may','jun'];
const MONTH_LABELS = ['1月','2月','3月','4月','5月','6月'];

function fmtNet(n) {
  return n >= 0 ? `+$${n.toLocaleString()}` : `-$${Math.abs(n).toLocaleString()}`;
}

async function refreshMonthlyFinance() {
  try {
    const res = await fetch(`${APPS_SCRIPT_URL}?type=monthly`, { redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.monthly && Array.isArray(json.monthly)) {
      currentMonthly = json.monthly;
      monthlyUpdated = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
      console.log(`[finance] 月報更新完成：${monthlyUpdated}`);
      return currentMonthly;
    }
  } catch (e) {
    console.warn('[finance] 月報讀取失敗：', e.message);
  }
  return null;
}

// 回傳指定月份（1-6）的臨打淨額速報
function getMonthlyForMonth(month) {
  if (!currentMonthly) return null;
  const idx = month - 1;
  if (idx < 0 || idx > 5) return null;
  const key = MONTH_KEYS[idx];
  const lines = [`【${month}月財務速報（臨打淨額）】`, ''];
  let total = 0;
  for (const v of currentMonthly) {
    if (v.error) continue;
    const val = v[key] || 0;
    if (val === 0) continue;
    total += val;
    lines.push(`${v.name}：${fmtNet(val)}`);
  }
  if (lines.length <= 2) return `${month} 月份尚無臨打資料。`;
  lines.push('', `合計：${fmtNet(total)}`);
  lines.push('（臨打淨額 = 臨打收入 − 球費，不含季繳與場地費）');
  return lines.join('\n');
}

// 注入 Claude prompt 的簡潔月報 context
function getMonthlyContext() {
  if (!currentMonthly) return '';
  const lines = ['【月度臨打淨額（可依月份查詢，例：「4月財務」）】'];
  for (const v of currentMonthly) {
    if (v.error) continue;
    const parts = MONTH_KEYS
      .map((k, i) => (v[k] !== 0 ? `${MONTH_LABELS[i]}:${fmtNet(v[k])}` : null))
      .filter(Boolean);
    if (parts.length > 0) lines.push(`${v.name}：${parts.join(' / ')}`);
  }
  if (monthlyUpdated) lines.push(`（更新：${monthlyUpdated}）`);
  return lines.join('\n');
}

module.exports = {
  getFinanceSummary, refreshFinance, getFinanceStatus,
  refreshMonthlyFinance, getMonthlyForMonth, getMonthlyContext,
};
