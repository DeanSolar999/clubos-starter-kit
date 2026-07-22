const fs = require('fs');
const path = require('path');
const { notifyAdmin } = require('./notify');

const HB_PATH = path.join(__dirname, 'logs', 'heartbeat.json');

function writeHeartbeat() {
  const now = new Date();
  const data = {
    lastRun: now.toISOString(),
    taipeiTime: now.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }),
  };
  fs.writeFileSync(HB_PATH, JSON.stringify(data, null, 2));
}

async function checkHeartbeat() {
  if (!fs.existsSync(HB_PATH)) {
    await notifyAdmin('⚠️ 排程監控：heartbeat 檔案不存在，排程可能從未成功執行。').catch(() => {});
    return false;
  }
  const data = JSON.parse(fs.readFileSync(HB_PATH, 'utf8'));
  const last = new Date(data.lastRun);
  const hours = (Date.now() - last.getTime()) / 3600000;
  if (hours > 25) {
    await notifyAdmin(
      `⚠️ 排程監控：上次成功執行在 ${data.taipeiTime}（${Math.floor(hours)} 小時前），可能排程中斷。`
    ).catch(() => {});
    return false;
  }
  return true;
}

module.exports = { writeHeartbeat, checkHeartbeat };
