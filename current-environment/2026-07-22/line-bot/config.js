module.exports = {
  ADMIN_USER_ID: process.env.ADMIN_USER_ID || '',

  AGENTS: {
    '酷拉皮卡': { name: 'kurapika', model: 'opus', color: '🔴', desc: '戰術參謀 + 品質審查官' },
    'kurapika': { name: 'kurapika', model: 'opus', color: '🔴', desc: '戰術參謀 + 品質審查官' },
    '雷歐力': { name: 'leorio', model: 'sonnet', color: '🔵', desc: '文案編輯 + 資料分析師' },
    'leorio': { name: 'leorio', model: 'sonnet', color: '🔵', desc: '文案編輯 + 資料分析師' },
    '奇犽': { name: 'killua', model: 'haiku', color: '🟡', desc: '跑腿小弟' },
    'killua': { name: 'killua', model: 'haiku', color: '🟡', desc: '跑腿小弟' },
    '小傑': { name: 'gon', model: 'sonnet', color: '🟢', desc: '時間與排程總管' },
    'gon': { name: 'gon', model: 'sonnet', color: '🟢', desc: '時間與排程總管' },
  },

  MEMORY: {
    MAX_ROUNDS: 10,
    EXPIRE_MS: 30 * 60 * 1000,
  },

  MODERATOR_IDS: (process.env.MODERATOR_IDS || '').split(',').filter(Boolean),
  GROUP_ID: process.env.GROUP_ID || '',

  PUBLIC_COMMANDS: ['/積分', '/排程', '/出席', '/等級', '/help', '/myid'],
  ADMIN_COMMANDS: ['/派遣', '/狀態', '/報表', '/廣播', '/財務', '/繳費', '/設定幹部', '/移除幹部', '/幹部名單'],

  GROUP_COMMANDS: ['/排行榜', '/點名', '/提醒', '/戰報', '/隨機配對', '/今日運勢'],
  MOD_COMMANDS: ['/點名', '/提醒', '/戰報', '/報名進度', '/查選手', '/賽事倒數', '/待補強', '/積分試算'],
  MODE_COMMANDS: ['/模式', '/冷卻'],

  RATE_LIMITS: {
    perUserPerMin: 3,
    perUserPerHour: 20,
    perGroupPerMin: 10,
    perGroupPerHour: 60,
    cooldownMinutes: 15,
    dmPerUserPerMin: 5,
    dmPerUserPerHour: 30,
  },
};
