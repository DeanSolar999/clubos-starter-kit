const fs = require('fs');
const path = require('path');
const https = require('https');
const XLSX = require('xlsx');

const CLASP_RC = path.join(process.env.HOME, '.clasprc.json');
const SHEET_ID = process.env.SESSIONS_SHEET_ID || '';

function getTokens() {
  const raw = JSON.parse(fs.readFileSync(CLASP_RC, 'utf8'));
  return raw.tokens?.default || raw.token;
}

function refreshAccessToken(tokens) {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams({
      client_id: tokens.client_id,
      client_secret: tokens.client_secret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token'
    }).toString();

    const req = https.request({
      hostname: 'oauth2.googleapis.com', path: '/token', method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode === 200) {
          const result = JSON.parse(data);
          const raw = JSON.parse(fs.readFileSync(CLASP_RC, 'utf8'));
          raw.tokens.default.access_token = result.access_token;
          fs.writeFileSync(CLASP_RC, JSON.stringify(raw, null, 2));
          resolve(result.access_token);
        } else reject(new Error(`Token refresh failed: ${data}`));
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function apiRequest(method, urlPath, token, body, contentType) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'www.googleapis.com', path: urlPath, method,
      headers: { 'Authorization': `Bearer ${token}` }
    };
    if (body) {
      opts.headers['Content-Type'] = contentType || 'application/json';
      opts.headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = https.request(opts, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode === 200) resolve(buf);
        else reject(new Error(`API ${res.statusCode}: ${buf.toString().substring(0, 300)}`));
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function cleanLabel(label) {
  if (!label) return '';
  const m = label.match(/^[月火水木金土日]曜[\u4e00-\u9fff\w]+/);
  return m ? m[0] : label.split(/\s/)[0];
}

async function writeToSheets(sessions) {
  if (!sessions || sessions.length === 0) {
    console.log('無場次資料，跳過 Sheets 寫入');
    return;
  }
  if (!SHEET_ID) {
    console.warn('未設定 SESSIONS_SHEET_ID 環境變數，跳過 Sheets 寫入');
    return;
  }
  if (!fs.existsSync(CLASP_RC)) {
    console.log('未設定 Google OAuth（~/.clasprc.json），跳過 Sheets 寫入');
    return;
  }

  const tokens = getTokens();
  let token = tokens.access_token;

  // 下載現有資料（保留歷史紀錄）
  let existingHistory = [];
  try {
    const xlsxBuf = await apiRequest(
      'GET',
      `/drive/v3/files/${SHEET_ID}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
      token
    ).catch(async (err) => {
      if (err.message.includes('401')) {
        token = await refreshAccessToken(tokens);
        return apiRequest('GET', `/drive/v3/files/${SHEET_ID}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, token);
      }
      throw err;
    });

    const wb = XLSX.read(xlsxBuf, { type: 'buffer' });
    const histSheet = wb.Sheets['歷史紀錄'];
    if (histSheet) {
      const rows = XLSX.utils.sheet_to_json(histSheet, { header: 1 });
      if (rows.length > 1) existingHistory = rows.slice(1).filter(r => r.some(c => c !== undefined && c !== null && c !== ''));
    }
  } catch (err) {
    console.log('無法讀取既有歷史，將建立新的：', err.message.substring(0, 100));
  }

  const timestamp = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });

  // 每週場次
  const currentHeader = ['場次名稱', '場地', '日期', '時間', '費用', '報名/上限', '正取人數', '備取人數', '正取名單', '備取名單', '更新時間'];
  const currentRows = sessions.map(s => [
    cleanLabel(s.label), s.venue, s.date, s.time, s.price,
    `${s.registered}/${s.capacity}`, s.regulars.length, s.waitlist.length,
    s.regulars.join(', '), s.waitlist.join(', '), timestamp
  ]);

  // 歷史紀錄（累積）
  const historyHeader = ['擷取時間', '場次名稱', '場地', '日期', '時間', '費用', '報名/上限', '正取人數', '備取人數', '正取名單', '備取名單'];
  const newHistoryRows = sessions.map(s => [
    timestamp, cleanLabel(s.label), s.venue, s.date, s.time, s.price,
    `${s.registered}/${s.capacity}`, s.regulars.length, s.waitlist.length,
    s.regulars.join(', '), s.waitlist.join(', ')
  ]);
  const allHistory = [...existingHistory, ...newHistoryRows];

  // 產生 XLSX
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([currentHeader, ...currentRows]), '每週場次');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([historyHeader, ...allHistory]), '歷史紀錄');
  const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  // 上傳
  try {
    await apiRequest(
      'PATCH',
      `/upload/drive/v3/files/${SHEET_ID}?uploadType=media`,
      token, xlsxBuf,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  } catch (err) {
    if (err.message.includes('401')) {
      token = await refreshAccessToken(tokens);
      await apiRequest('PATCH', `/upload/drive/v3/files/${SHEET_ID}?uploadType=media`, token, xlsxBuf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } else throw err;
  }

  console.log(`Google Sheets 寫入成功，共 ${sessions.length} 場次（歷史累積 ${allHistory.length} 筆）`);
}

module.exports = { writeToSheets };
