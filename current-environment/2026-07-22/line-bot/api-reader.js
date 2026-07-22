// 從 LineChillBot API 讀取場次資料，取代 Google Sheets CSV 來源

const https = require('https');

const API_BASE = process.env.CHILLBOT_API_BASE || 'https://linechillbot-official.azurewebsites.net';
const API_TOKEN = process.env.CHILLBOT_API_TOKEN || '';
const CHANNEL_ID = '2006740882';

const GROUPS = [
  { name: '月曜中壢', weekday: 1 },
  { name: '月曜南港', weekday: 1 },
  { name: '火曜日羽球', weekday: 2 },
  { name: '水曜二重', weekday: 3 },
  { name: '水曜77', weekday: 3 },
  { name: '木曜日羽球', weekday: 4 },
  { name: '土曜日羽球', weekday: 6 },
  { name: '日曜日羽球', weekday: 0 },
];

const TIER_MAP = {
  BLUE:   { tier: '白金', badge: '🔵' },
  YELLOW: { tier: '黃金', badge: '🟡' },
  RED:    { tier: '白銀', badge: '🔴' },
  GREEN:  { tier: '青銅', badge: '🟢' },
};

function getSessionDate(weekday) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const todayWeekday = now.getDay();
  let diff = weekday - todayWeekday;
  if (diff < 0) diff += 7;
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  return target.toISOString().slice(0, 10);
}

function fetchSessionDetail(groupName, playDate) {
  return new Promise((resolve, reject) => {
    const path = `/session/session_detail?channel_id=${CHANNEL_ID}&group_name=${encodeURIComponent(groupName)}&play_date=${playDate}`;
    const options = {
      hostname: API_BASE.replace(/^https?:\/\//, ''),
      path,
      method: 'GET',
      headers: {
        Authorization: `Bearer ${API_TOKEN}`,
      },
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode} for ${groupName}`));
        }
        try {
          const json = JSON.parse(body);
          resolve(json);
        } catch (e) {
          reject(new Error(`JSON parse error for ${groupName}: ${e.message}`));
        }
      });
    });

    req.setTimeout(10000, () => {
      req.destroy(new Error(`Timeout for ${groupName}`));
    });

    req.on('error', reject);
    req.end();
  });
}

function buildSession(raw) {
  const quota = raw.players_quota || 0;
  const allPlayers = (raw.signedup_players || []).map(p => {
    const tierInfo = TIER_MAP[p.rank_score_color] || { tier: '未知', badge: '⚪' };
    return {
      nickname: p.nickname,
      score: p.rank_score ?? null,
      color: p.rank_score_color || null,
      tier: tierInfo.tier,
      badge: tierInfo.badge,
      binding: p.binding_player || null,
    };
  });

  const regulars = allPlayers.slice(0, quota).map(p => p.nickname);
  const waitlist = allPlayers.slice(quota).map(p => p.nickname);

  const cancelHistory = (raw.cancel_history || []).map(c => ({
    nickname: c.ori_nickname,
    time: c.update_datetime,
    operator: c.operator,
    replacedBy: c.new_nickname || null,
  }));

  const startTime = raw.start_time ? raw.start_time.slice(0, 5) : '';
  const endTime = raw.end_time ? raw.end_time.slice(0, 5) : '';
  const timeRange = startTime && endTime ? `${startTime}–${endTime}` : '';

  return {
    label: raw.group_name,
    venue: raw.location || '',
    address: raw.address || '',
    date: raw.play_date || '',
    time: timeRange,
    price: raw.fee || 0,
    capacity: quota,
    registered: regulars.length,
    waitCount: waitlist.length,
    regulars,
    waitlist,
    players: allPlayers,
    cancelHistory,
  };
}

async function fetchAllSessions() {
  const requests = GROUPS.map(group => {
    const playDate = getSessionDate(group.weekday);
    return fetchSessionDetail(group.name, playDate)
      .then(json => {
        if (!json.success || !Array.isArray(json.data) || json.data.length === 0) return null;
        return buildSession(json.data[0]);
      })
      .catch(() => null);
  });

  const results = await Promise.all(requests);
  const sessions = results.filter(Boolean);

  return {
    sessions,
    updatedAt: new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }),
  };
}

module.exports = { fetchAllSessions };
