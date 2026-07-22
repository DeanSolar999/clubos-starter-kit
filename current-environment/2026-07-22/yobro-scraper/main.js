require('dotenv').config();

const https = require('https');
const path = require('path');
const { scrape } = require('./scraper');
const { notifyAdmin } = require('./notify');
const { schedulePreOpeningScrapes } = require('./pre-opening-scheduler');
const { writeToSheets } = require('./sheets-writer');
const { validateSessions } = require('./validator');
const { writeHeartbeat, checkHeartbeat } = require('./heartbeat');

const BOT_URL = 'https://clubos-line-bot.onrender.com/api/sessions';
const BOT_API_TOKEN = process.env.BOT_API_TOKEN || '';

function pushToBot(sessions) {
  if (!BOT_API_TOKEN) return Promise.resolve();
  const timestamp = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
  const body = JSON.stringify({ sessions, timestamp });
  return new Promise((resolve) => {
    const url = new URL(BOT_URL);
    const req = https.request({
      hostname: url.hostname, path: url.pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Token': BOT_API_TOKEN }
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode === 200) console.log('LINE Bot 場次資料已更新');
        else console.error('LINE Bot 推送失敗：', data);
        resolve();
      });
    });
    req.on('error', err => { console.error('LINE Bot 推送錯誤：', err.message); resolve(); });
    req.write(body);
    req.end();
  });
}

async function main() {
  const now = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
  console.log(`[${now}] 開始擷取 YoBro 資料...`);
  await checkHeartbeat();

  try {
    // 先讀取上次資料供驗證比對（scrape() 會覆寫 latest.json）
    const previousPath = path.join(__dirname, 'latest-previous.json');
    const latestPath = path.join(__dirname, 'latest.json');
    try {
      const fs = require('fs');
      if (fs.existsSync(latestPath)) fs.copyFileSync(latestPath, previousPath);
    } catch (_) {}

    const data = await scrape();
    console.log(`擷取完成，共 ${data.length} 場次`);
    const totalPlayers = data.reduce((sum, s) => sum + s.regulars.length + s.waitlist.length, 0);
    console.log(`總報名人次：${totalPlayers}`);

    // 驗證資料
    const validation = validateSessions(data, previousPath);
    if (validation.warnings.length > 0) {
      console.log('⚠ 資料警告：');
      validation.warnings.forEach(w => console.log(`  - ${w}`));
    }
    if (!validation.valid) {
      console.error('❌ 資料驗證失敗，暫不推送：');
      validation.errors.forEach(e => console.error(`  - ${e}`));
      await notifyAdmin(
        '❌ YoBro 爬蟲資料異常\n\n' +
        validation.errors.map(e => `• ${e}`).join('\n') +
        (validation.warnings.length > 0 ? '\n\n⚠ 警告：\n' + validation.warnings.map(w => `• ${w}`).join('\n') : '')
      ).catch(() => {});
      process.exit(1);
    }

    await writeToSheets(data).catch(err => console.error('Sheets 寫入失敗：', err.message));
    await pushToBot(data).catch(err => console.error('Bot 推送失敗：', err.message));
    writeHeartbeat();
    schedulePreOpeningScrapes();
  } catch (err) {
    if (err.message.includes('CookieExpired') || err.message.includes('登入')) {
      console.error('Cookie 過期，通知團長...');
      await notifyAdmin(
        '⚠️ YoBro 登入已過期\n\n' +
        '請在 Mac 上重新登入：\n' +
        'cd ~/Downloads/Dean\\ agent/yobro-scraper\n' +
        'npm run save-cookies\n\n' +
        '登入後 Cookie 會自動更新，下次排程將恢復正常。'
      ).catch(() => {});
    } else {
      console.error('爬蟲執行失敗：', err.message);
      await notifyAdmin(
        `❌ YoBro 爬蟲執行失敗\n\n錯誤：${err.message}`
      ).catch(() => {});
    }
    process.exit(1);
  }
}

main();
