const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const MARKER = '# yobro-pre-opening';

function schedulePreOpeningScrapes() {
  const dataPath = path.join(__dirname, 'latest.json');
  if (!fs.existsSync(dataPath)) {
    console.log('latest.json 不存在，跳過開場前排程');
    return;
  }

  const sessions = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const now = new Date();

  // 用台北時間
  const nowTaipei = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const todayMonth = nowTaipei.getMonth() + 1;
  const todayDay = nowTaipei.getDate();

  // 讀取當前 crontab（允許空 crontab）
  let currentCrontab = '';
  try {
    currentCrontab = execSync('crontab -l 2>/dev/null', { encoding: 'utf8' });
  } catch (_) {}

  // 移除舊的 yobro 開場前排程，保留其他項目
  const lines = currentCrontab.split('\n').filter(l => !l.includes(MARKER));

  // 找當日場次，計算開場前 2 小時的 crontab entry
  const scriptDir = __dirname;
  const newEntries = [];

  for (const session of sessions) {
    // 從 date 提取月/日，格式如 "4/27 (一)"
    const dateMatch = session.date.match(/(\d+)\/(\d+)/);
    if (!dateMatch) continue;

    const month = parseInt(dateMatch[1]);
    const day = parseInt(dateMatch[2]);

    // 只排今天的場次
    if (month !== todayMonth || day !== todayDay) continue;

    // 從 time 提取開始時間，格式如 "20:00~22:00"
    const timeMatch = session.time.match(/(\d+):(\d+)/);
    if (!timeMatch) continue;

    let triggerHour = parseInt(timeMatch[1]) - 2;
    const triggerMin = parseInt(timeMatch[2]);
    if (triggerHour < 0) triggerHour += 24;

    // 如果觸發時間已過，跳過
    const triggerTime = new Date(
      nowTaipei.getFullYear(), nowTaipei.getMonth(), nowTaipei.getDate(),
      triggerHour, triggerMin
    );
    if (triggerTime <= nowTaipei) {
      console.log(`${session.venue} ${session.time} — 開場前確認時間已過，跳過`);
      continue;
    }

    // crontab entry：到期後自動執行 run.sh，並透過 MARKER 標記方便後續清理
    const entry = `${triggerMin} ${triggerHour} ${todayDay} ${todayMonth} * cd "${scriptDir}" && /bin/bash run.sh >> "${scriptDir}/logs/cron.log" 2>&1 ${MARKER}`;
    newEntries.push(entry);
    console.log(`✓ 已排程：${session.venue} ${session.date} ${session.time} → ${String(triggerHour).padStart(2, '0')}:${String(triggerMin).padStart(2, '0')} 開場前最終確認名單`);
  }

  if (newEntries.length === 0 && lines.join('').trim() === currentCrontab.trim()) {
    console.log('無新排程需要寫入，crontab 保持不變');
    return;
  }

  // 用暫存檔寫回 crontab，避免路徑含空格時 echo pipe 出錯
  const finalLines = [...lines.filter(Boolean), ...newEntries];
  const finalCrontab = finalLines.join('\n') + '\n';
  const tmpFile = path.join(os.tmpdir(), `yobro-crontab-${Date.now()}.txt`);

  try {
    fs.writeFileSync(tmpFile, finalCrontab, 'utf8');
    execSync(`crontab "${tmpFile}"`, { encoding: 'utf8' });
    console.log(`crontab 更新完成（${newEntries.length} 筆新排程）`);
  } catch (err) {
    console.error('crontab 寫入失敗：', err.message);
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (_) {}
  }
}

if (require.main === module) {
  schedulePreOpeningScrapes();
}

module.exports = { schedulePreOpeningScrapes };
