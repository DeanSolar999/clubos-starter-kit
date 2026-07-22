'use strict';
const https = require('https');

const API_BASE = process.env.CHILLBOT_API_BASE || 'https://linechillbot-official.azurewebsites.net';
const API_TOKEN = process.env.CHILLBOT_API_TOKEN || '';
const CHANNEL_ID = '2006740882';

const EXACT_MAP = {
  '召喚-月曜中壢': '月曜中壢',
  '召喚-月曜南港': '月曜南港',
  '召喚-水曜二重': '水曜二重',
  '召喚-水曜77':   '水曜77',
  '召喚-火曜延平': '火曜延平',
  '召喚-日曜中正': '日曜中正',
  '召喚-日曜':     '日曜中正',
  '召喚-土曜2H':   '土曜興雅2H',
};

const PREFIX_MAP = {
  '火曜': '火曜日羽球',
  '木曜': '木曜日羽球',
  '土曜': '土曜日羽球',
  '日曜': '日曜日羽球',
};

const WEEKDAY_NUM = {
  '月曜': 1, '火曜': 2, '水曜': 3,
  '木曜': 4, '土曜': 6, '日曜': 0,
};

const TIER_BADGE = {
  BLUE:   '🔵',
  YELLOW: '🟡',
  RED:    '🔴',
  GREEN:  '🟢',
};

const CIRCLE = ['⓪','①','②','③','④','⑤','⑥','⑦','⑧','⑨'];
const BOLD   = ['𝟬','𝟭','𝟮','𝟯','𝟰','𝟱','𝟲','𝟳','𝟴','𝟵'];
const KEYCAP = {'0':'0️⃣','1':'1️⃣','2':'2️⃣','3':'3️⃣','4':'4️⃣','5':'5️⃣','6':'6️⃣','7':'7️⃣','8':'8️⃣','9':'9️⃣'};

// 一般臨打：全程圈圈
function formatNum(n) {
  return String(n).split('').map(d => CIRCLE[+d]).join('');
}

// 季繳成員：全程 keycap emoji
function formatSeasonalNum(n) {
  return String(n).split('').map(d => KEYCAP[d]).join('');
}

function formatWaitNum(n) {
  return String(n).split('').map(d => BOLD[+d]).join('');
}

function detectSummon(msg) {
  if (!msg.startsWith('召喚-')) return null;
  if (EXACT_MAP[msg]) return EXACT_MAP[msg];
  const prefix = msg.slice(3, 5);
  return PREFIX_MAP[prefix] || null;
}

function getNextDate(groupName) {
  const prefix = groupName.slice(0, 2);
  const weekdayNum = WEEKDAY_NUM[prefix];
  if (weekdayNum === undefined) return null;
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
  const today = now.getDay();
  let diff = weekdayNum - today;
  if (diff < 0) diff += 7;
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  return target.toISOString().slice(0, 10);
}

function fetchDetail(groupName, playDate) {
  return new Promise((resolve, reject) => {
    const path = `/session/session_detail?channel_id=${CHANNEL_ID}&group_name=${encodeURIComponent(groupName)}&play_date=${playDate}`;
    const req = https.request({
      hostname: API_BASE.replace(/^https?:\/\//, ''),
      path,
      method: 'GET',
      headers: { Authorization: `Bearer ${API_TOKEN}` },
    }, (res) => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.setTimeout(10000, () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
    req.end();
  });
}

const WEEKDAY_ZH = ['日','一','二','三','四','五','六'];

function formatReply(raw, groupName, playDate) {
  const d = new Date(playDate + 'T12:00:00+08:00');
  const wd = WEEKDAY_ZH[d.getDay()];

  const allPlayers = raw.signedup_players || [];
  const quota = raw.players_quota || 0;
  const main = allPlayers.slice(0, quota);
  const wait = allPlayers.slice(quota);
  const cancelled = raw.cancel_history || [];

  const startTime = (raw.start_time || '').slice(0, 5);
  const endTime   = (raw.end_time   || '').slice(0, 5);
  const isFull = main.length >= quota;

  let msg = `🔸${groupName}\n\n▪▪▪▪\n\n`;
  msg += `🔹${raw.location || ''}\n`;
  msg += `🗓️${playDate}（${wd}）\n`;
  msg += `⌚${startTime} ~ ${endTime}\n`;
  if (raw.session_memo) msg += `${raw.session_memo.trim()}\n`;
  msg += `${isFull ? '🈵' : '📋'}${main.length}/${quota}\n`;

  msg += `\n▫▫▫▫\n\n`;

  main.forEach((p, i) => {
    const badge = TIER_BADGE[p.rank_score_color] || '⚪';
    const binding = p.binding_player ? ` (${p.binding_player})` : '';
    const num = p.role === 'season' ? formatSeasonalNum(i + 1) : formatNum(i + 1);
    msg += `${num} ${p.nickname} ${badge}${binding}\n`;
  });

  if (wait.length > 0) {
    msg += `\n🦦臨打候補🔸\n\n`;
    wait.forEach((p, i) => {
      const badge = TIER_BADGE[p.rank_score_color] || '⚪';
      const binding = p.binding_player ? ` (${p.binding_player})` : '';
      msg += `${formatWaitNum(quota + i + 1)} ${p.nickname} ${badge}${binding}\n`;
    });
  }

  if (cancelled.length > 0) {
    msg += `\n❌取消紀錄🔸\n\n`;
    cancelled.forEach(c => {
      const seasonal = c.ori_role === 'season' ? '(季) ' : '';
      msg += `${seasonal}${c.ori_nickname}\n`;
    });
  }

  if (main.length > 0) {
    const tierCounts = {};
    main.forEach(p => {
      const c = p.rank_score_color || 'UNKNOWN';
      tierCounts[c] = (tierCounts[c] || 0) + 1;
    });
    const tierLines = ['BLUE','YELLOW','RED','GREEN']
      .filter(t => tierCounts[t])
      .map(t => `${TIER_BADGE[t]} ${tierCounts[t]}人 (${Math.round(tierCounts[t] / main.length * 100)}%)`);
    if (tierLines.length > 0) {
      msg += `\n▪▪▪▪\n\n${tierLines.join('\n')}\n`;
    }
  }

  return msg.trim();
}

async function getSummonReply(groupName) {
  const playDate = getNextDate(groupName);
  if (!playDate) return '目前查無名單';
  try {
    const json = await fetchDetail(groupName, playDate);
    if (!json.success || !Array.isArray(json.data) || json.data.length === 0) return '目前查無名單';
    return formatReply(json.data[0], groupName, playDate);
  } catch (err) {
    console.error('[summon] API error:', err.message);
    return '目前查無名單';
  }
}

module.exports = { detectSummon, getSummonReply };
