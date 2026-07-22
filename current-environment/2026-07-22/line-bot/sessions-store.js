// 場次資料快取：定時從 LineChillBot API 拉取

const { fetchAllSessions } = require('./api-reader');

let sessions = null;
let updatedAt = null;
let fetchingPromise = null;

function setSessions(data, timestamp) {
  sessions = data;
  updatedAt = timestamp || new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
}

function getSessions() {
  return { sessions, updatedAt };
}

async function refreshFromAPI() {
  if (fetchingPromise) return fetchingPromise;
  fetchingPromise = fetchAllSessions()
    .then(({ sessions: s, updatedAt: t }) => {
      sessions = s;
      updatedAt = t;
      console.log(`[sessions-store] API 拉取成功，共 ${s.length} 場次，更新時間：${t}`);
    })
    .catch(err => {
      console.error('[sessions-store] API 拉取失敗：', err.message);
    })
    .finally(() => {
      fetchingPromise = null;
    });
  return fetchingPromise;
}

async function getSessionsContext() {
  if (!sessions || sessions.length === 0) {
    try { await refreshFromAPI(); } catch {}
  }
  if (!sessions || sessions.length === 0) return '';
  return buildContext();
}

function buildContext() {
  const lines = sessions.map(s => {
    const waitInfo = s.waitCount > 0 ? `\n⏳ 備取：${s.waitCount} 人（${s.waitlist.join('、')}）` : '';
    const allRegulars = s.regulars.map(name => {
      const p = s.players.find(x => x.nickname === name);
      return p ? `${p.badge}${name}` : name;
    }).join('、');
    const regularsPreview = allRegulars || '尚無';
    const cancelInfo = s.cancelHistory.length > 0
      ? `\n❌ 近期取消：${s.cancelHistory.slice(-3).map(c => `${c.nickname}${c.replacedBy ? '→' + c.replacedBy : ''}`).join('、')}`
      : '';
    return `🏸 ${s.label}\n📍 ${s.venue}\n📅 ${s.date}　⏰ ${s.time}\n💰 $${s.price}　👥 ${s.registered}/${s.capacity} 人${waitInfo}${cancelInfo}\n📋 ${regularsPreview}`;
  });
  return `\n\n【📊 即時報名狀態】\n🕐 更新時間：${updatedAt}\n\n${lines.join('\n\n')}`;
}

module.exports = { setSessions, getSessions, getSessionsContext, refreshFromAPI };
