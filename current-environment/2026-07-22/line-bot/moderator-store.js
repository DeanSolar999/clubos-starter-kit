const fs = require('fs');
const path = require('path');

const FILE_PATH = path.join(__dirname, 'data', '幹部名單.json');

// 讀取幹部資料，檔案不存在時回傳空名單
function load() {
  if (!fs.existsSync(FILE_PATH)) {
    return { moderators: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(FILE_PATH, 'utf8'));
  } catch {
    return { moderators: [] };
  }
}

// 寫入幹部資料
function save(data) {
  fs.writeFileSync(FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

// 回傳所有幹部陣列
function getModerators() {
  return load().moderators;
}

// 新增幹部（userId 已存在則跳過）
function addModerator(userId, name) {
  const data = load();
  const exists = data.moderators.some(m => m.userId === userId);
  if (exists) {
    return { success: false, message: `${name} 已在幹部名單中` };
  }
  data.moderators.push({
    userId,
    name,
    addedAt: new Date().toISOString().slice(0, 10)
  });
  save(data);
  return { success: true, message: `已將 ${name} 加入幹部名單` };
}

// 用暱稱移除幹部（支援模糊比對）
function removeModerator(keyword) {
  const data = load();
  const index = data.moderators.findIndex(
    m => m.name === keyword || m.name.includes(keyword)
  );
  if (index === -1) {
    return { success: false, message: `找不到暱稱包含「${keyword}」的幹部`, removed: null };
  }
  const [removed] = data.moderators.splice(index, 1);
  save(data);
  return { success: true, message: `已移除幹部 ${removed.name}`, removed };
}

// 判斷某 userId 是否為幹部
function isModeratorId(userId) {
  return load().moderators.some(m => m.userId === userId);
}

// 回傳格式化名單文字，用於 LINE 回覆
function getModeratorList() {
  const moderators = getModerators();
  if (moderators.length === 0) {
    return '目前沒有設定幹部';
  }
  const lines = moderators.map((m, i) => `${i + 1}. ${m.name}`).join('\n');
  return `📋 幹部名單（${moderators.length} 人）\n\n${lines}`;
}

module.exports = {
  getModerators,
  addModerator,
  removeModerator,
  isModeratorId,
  getModeratorList
};
