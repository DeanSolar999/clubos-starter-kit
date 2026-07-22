const { refreshFinance } = require('./finance-handler');

const TZ_OFFSET = 8;

function getTaipeiHour() {
  const now = new Date();
  const utcHour = now.getUTCHours();
  const utcDay = now.getUTCDay();
  const taipeiHour = (utcHour + TZ_OFFSET) % 24;
  const dayShift = (utcHour + TZ_OFFSET) >= 24 ? 1 : 0;
  const taipeiDay = (utcDay + dayShift) % 7;
  return { hour: taipeiHour, minute: now.getUTCMinutes(), day: taipeiDay };
}

let lastFinanceRefresh = null;

function weekKey() {
  const now = new Date();
  const year = now.getFullYear();
  const oneJan = new Date(year, 0, 1);
  const week = Math.ceil(((now - oneJan) / 86400000 + oneJan.getDay() + 1) / 7);
  return `${year}-W${week}`;
}

async function check() {
  const { hour, minute, day } = getTaipeiHour();

  if (day === 1 && hour === 11 && minute < 5 && lastFinanceRefresh !== weekKey()) {
    lastFinanceRefresh = weekKey();
    console.log('[排程] 週一 11:00 財務資料更新');
    try {
      await refreshFinance();
      console.log('[排程] 財務資料更新完成');
    } catch (err) {
      console.error('[排程] 財務資料更新失敗：', err.message);
    }
  }
}

function start() {
  console.log('[排程] 排程器啟動 — 每週一 11:00 財務更新 / 場地資料由本地爬蟲 11:00 推送');
  setInterval(check, 60 * 1000);
}

module.exports = { start };
