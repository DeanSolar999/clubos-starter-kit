const https = require('https');

const COMPETITION_SHEETS = {
  '歡樂': '1f68H-0PfP4zDNamFSEx4J9r9O-v9thlb5rjKWOuyoe8',
  '小羽宙': '1A8BXwuP9MBVABNEwfmAg7rASquKa72PhvBdyKAjWSSA',
  '魄力': '1c-gK_nQataLo-O3WfxzYlwMBOxSDL_KEMsC2pHRPIok',
  '大船': '1Yf4Q9oXe23HYULMSLirxRCb02SAdHnppvD09sa7ogEo',
  '狸貓拳': '1L3IjbWlhcnUYkadGH-czNi0d-enyYc9o_FVY_jQ8ErQ',
  '蕩蕩': '1vWqUGM-pUtzqSECLr-pOTX3d6ApKqN2jA0i7QqNikj4',
  '羽光': '10V-LHJeXMRcQC5ZhXLLY9sUS7sgeFYJft9kSXIExb1U',
  '曜日': '18lrQRmXnbhwnLeGOYktUgzKbDCCNE4MTqlZnXItwzMU',
  'OPEN': '1DB46YF4gAkPydHPJ5yX2W7SmRvTWuRWc0pe823TLEZc',
};

const YAOQING_SHEET_ID = '1pXkXaFt4zd6NOyY7r-Qk4IG5IjJJE5-gCdNw6TlQTS8';

const EVENT_DATE = new Date('2026-08-15T09:00:00+08:00');
const EVENT_INFO = {
  name: '曜日盃 TWO',
  date: '2026.08.15（六）',
  venue: '臺北市大安運動中心（10 面羽球場）',
  checkIn: '08:30',
  start: '09:00',
  fee: '$1,380',
  ball: '黑摩亞 MS85',
  competitiveTarget: 40,
  leisureTarget: 60,
  totalTarget: 100,
};

const PENDING_ITEMS = [
  { id: 1, item: '賽制細節定稿（分組邏輯、晉級規則、每場局數）', severity: '❌', status: '方向已定（分組循環＋單淘汰），細則待確認' },
  { id: 2, item: '時間流程表（100 隊 10 面場全天排程）', severity: '⚠️', status: '待補' },
  { id: 3, item: '簡章 v2.0 重製', severity: '⚠️', status: '待製作' },
  { id: 4, item: '裁判規範（自裁/大會派裁、爭議處理）', severity: '⚠️', status: '待補' },
  { id: 5, item: '退賽/棄權規範（罰則、遞補機制）', severity: '⚠️', status: '待補' },
  { id: 6, item: '安全預案（醫護站、急救流程、保險）', severity: '⚠️', status: '待補' },
  { id: 7, item: '贊助商接洽', severity: '⚠️', status: '待補' },
];

const SCORING = {
  base: { '青銅': 0, '白銀': 100, '黃金': 200, '白金': 300 },
  bonus: { '冠軍': 80, '亞軍': 60, '季軍': 40, '六強': 30, '次輪': 20 },
  competitiveExtra: 20,
};

let cachedData = null;
let cachedYaoQing = null;
let lastUpdated = null;
const CACHE_TTL = 30 * 60 * 1000;

function fetchCSV(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      if (res.statusCode === 302 || res.statusCode === 301 || res.statusCode === 307) {
        return fetchCSV(res.headers.location).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve(data));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy(new Error('請求逾時（15s）'));
    });
  });
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuote = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuote) {
      if (ch === '"' && next === '"') { field += '"'; i++; }
      else if (ch === '"') { inQuote = false; }
      else { field += ch; }
    } else {
      if (ch === '"') { inQuote = true; }
      else if (ch === ',') { row.push(field.trim()); field = ''; }
      else if (ch === '\n') { row.push(field.trim()); rows.push(row); row = []; field = ''; }
      else if (ch === '\r') { /* skip */ }
      else { field += ch; }
    }
  }
  if (field || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  return rows;
}

function parseTeamBlock(rows, colOffset) {
  const teams = [];
  let currentTeam = null;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length <= colOffset + 4) continue;

    const seq = (row[colOffset + 1] || '').trim();
    const category = (row[colOffset + 2] || '').trim();
    const teamName = (row[colOffset + 3] || '').trim();
    const player = (row[colOffset + 4] || '').trim();
    const phone = (row[colOffset + 5] || '').trim();
    const email = (row[colOffset + 6] || '').trim();

    if (!player || player === '—' || player === '-') continue;
    if (player.includes('選手') || player.includes('王大明')) continue;

    if (seq && category) {
      const isCompetitive = category.includes('競技');
      const isLeisure = category.includes('休閒') && !category.includes('候補');
      const isWaitlist = category.includes('候補');

      if (!isCompetitive && !isLeisure && !isWaitlist) continue;

      currentTeam = {
        seq,
        category: isCompetitive ? '競技組' : isWaitlist ? '候補' : '休閒組',
        teamName,
        players: [{ name: player, phone, email }],
      };
      teams.push(currentTeam);
    } else if (currentTeam && player) {
      currentTeam.players.push({ name: player, phone, email });
    }
  }
  return teams;
}

function parseTeams(rows) {
  // 左側資料（所有表格共用）
  const leftTeams = parseTeamBlock(rows, 0);

  // 檢查是否有右側資料（曜日的左右並排格式：col 8=seq, 9=組別, 10=隊名...）
  const hasRightSide = rows.some(r => r.length > 12 && (r[8] || '').trim() !== '' && (r[9] || '').trim().includes('組'));
  if (hasRightSide) {
    const rightTeams = parseTeamBlock(rows, 7);
    return [...leftTeams, ...rightTeams];
  }

  return leftTeams;
}

function parseYaoQingTeams(rows) {
  const teams = [];
  let currentTeam = null;
  const SKIP = ['王大明', '李小華', '選手', '隊名五個字'];

  for (const row of rows) {
    const seq = (row[0] || '').trim();
    const teamName = (row[1] || '').trim();
    const player = (row[2] || '').trim();

    if (!player) continue;
    if (SKIP.some(s => player.includes(s))) continue;
    if (seq.includes('候補') || seq.includes('※')) continue;
    if (player === '（待確認）' || player === '(待確認)') continue;

    const seqNum = parseInt(seq);
    if (!isNaN(seqNum) && seqNum >= 1) {
      currentTeam = {
        seq: String(seqNum),
        category: '曜請組',
        teamName: teamName || '（未填）',
        players: [{ name: player }],
      };
      teams.push(currentTeam);
    } else if (!seq && currentTeam && player) {
      currentTeam.players.push({ name: player });
    }
  }
  return teams;
}

async function fetchYaoQingData() {
  const url = `https://docs.google.com/spreadsheets/d/${YAOQING_SHEET_ID}/gviz/tq?tqx=out:csv`;
  try {
    const csv = await fetchCSV(url);
    const rows = parseCSV(csv);
    const teams = parseYaoQingTeams(rows);
    return { club: '曜請組', total: teams.length, teams };
  } catch (err) {
    console.error(`[competition] 曜請組 讀取失敗：${err.message}`);
    return { club: '曜請組', total: 0, teams: [], error: err.message };
  }
}

async function fetchClubData(clubName, sheetId) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
  try {
    const csv = await fetchCSV(url);
    const rows = parseCSV(csv);
    const teams = parseTeams(rows);

    const competitive = teams.filter(t => t.category === '競技組');
    const leisure = teams.filter(t => t.category === '休閒組');
    const waitlist = teams.filter(t => t.category === '候補');

    return {
      club: clubName,
      competitive: competitive.length,
      leisure: leisure.length,
      waitlist: waitlist.length,
      total: competitive.length + leisure.length + waitlist.length,
      teams,
    };
  } catch (err) {
    console.error(`[competition] ${clubName} 讀取失敗：${err.message}`);
    return {
      club: clubName,
      competitive: 0,
      leisure: 0,
      waitlist: 0,
      total: 0,
      teams: [],
      error: err.message,
    };
  }
}

async function refreshCompetitionData() {
  const [results, yaoQing] = await Promise.all([
    Promise.allSettled(
      Object.entries(COMPETITION_SHEETS).map(([name, id]) => fetchClubData(name, id))
    ),
    fetchYaoQingData(),
  ]);

  const data = results.map(r => r.status === 'fulfilled' ? r.value : { club: '未知', competitive: 0, leisure: 0, waitlist: 0, total: 0, teams: [], error: r.reason?.message });
  cachedData = data;
  cachedYaoQing = yaoQing;
  lastUpdated = new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' });
  console.log(`[competition] 報名資料更新完成：${lastUpdated}（${data.length} 球團 + 曜請組 ${yaoQing.total} 隊）`);
  return data;
}

async function getCompetitionData(forceRefresh = false) {
  if (forceRefresh || !cachedData || (Date.now() - new Date(lastUpdated).getTime() > CACHE_TTL)) {
    return refreshCompetitionData();
  }
  return cachedData;
}

function getDaysUntilEvent() {
  const now = new Date();
  const diff = EVENT_DATE - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

async function getRegistrationSummary(forceRefresh = false) {
  const data = await getCompetitionData(forceRefresh);
  const totalComp = data.reduce((s, d) => s + d.competitive, 0);
  const totalLeis = data.reduce((s, d) => s + d.leisure, 0);
  const totalWait = data.reduce((s, d) => s + d.waitlist, 0);
  const totalAll = totalComp + totalLeis;
  const yq = cachedYaoQing || { total: 0 };
  const grandTotal = totalAll + yq.total;
  const days = getDaysUntilEvent();

  let lines = [
    `🏆 曜日盃 TWO 報名進度`,
    `📅 ${EVENT_INFO.date}｜⏰ 距賽事 ${days} 天`,
    `📍 ${EVENT_INFO.venue}`,
    '',
    `📊 總計：${grandTotal} 隊`,
    `⚔️ 競技組：${totalComp} / ${EVENT_INFO.competitiveTarget}`,
    `🏸 休閒組：${totalLeis} / ${EVENT_INFO.leisureTarget}`,
    `🌱 曜請組（新手）：${yq.total} 隊`,
    totalWait > 0 ? `⏳ 候補：${totalWait} 隊` : '',
    '',
    '── 各球團明細 ──',
  ];

  for (const d of data) {
    if (d.club === 'OPEN') {
      lines.push(`🌐 自由組：競技 ${d.competitive} / 休閒 ${d.leisure}（不計積分）`);
    } else {
      const waitText = d.waitlist > 0 ? ` / 候補 ${d.waitlist}` : '';
      lines.push(`${d.club}：競技 ${d.competitive} / 休閒 ${d.leisure}${waitText} = ${d.total} 隊`);
    }
    if (d.error) lines.push(`  ⚠️ 讀取異常：${d.error}`);
  }

  if (yq.total > 0 || yq.error) {
    lines.push(`🌱 曜請組：${yq.total} 隊（獨立新手組）`);
    if (yq.error) lines.push(`  ⚠️ 讀取異常：${yq.error}`);
  }

  lines.push('');
  lines.push(`🕐 資料更新：${lastUpdated}`);

  return lines.filter(l => l !== undefined).join('\n');
}

async function searchPlayer(keyword) {
  const data = await getCompetitionData();
  const results = [];

  for (const club of data) {
    for (const team of club.teams) {
      for (const player of team.players) {
        if (player.name.includes(keyword)) {
          results.push({
            club: club.club,
            category: team.category,
            teamName: team.teamName,
            playerName: player.name,
            teammates: team.players.filter(p => p.name !== player.name).map(p => p.name),
          });
        }
      }
    }
  }

  if (results.length === 0) {
    return `🔍 查無「${keyword}」的報名紀錄。\n可能尚未報名，或暱稱不同。`;
  }

  let lines = [`🔍 搜尋「${keyword}」結果：${results.length} 筆`, ''];
  for (const r of results) {
    const mate = r.teammates.length > 0 ? `（搭檔：${r.teammates.join('、')}）` : '';
    lines.push(`📌 ${r.club}｜${r.category}｜${r.teamName}${mate}`);
  }

  return lines.join('\n');
}

function getCountdown() {
  const days = getDaysUntilEvent();
  const lines = [
    `🏆 曜日盃 TWO 倒數`,
    '',
    `📅 賽事日期：${EVENT_INFO.date}`,
    `📍 場地：${EVENT_INFO.venue}`,
    `⏰ 報到 ${EVENT_INFO.checkIn}｜開賽 ${EVENT_INFO.start}`,
    `💰 報名費：${EVENT_INFO.fee}`,
    `🏸 指定用球：${EVENT_INFO.ball}`,
    '',
    `組別：⚔️ 競技組｜🏸 休閒組｜🌱 曜請組（新手）`,
    `報名截止：2026-06-15 23:59`,
    '',
    `⏳ 距離開賽還有 ${days} 天`,
  ];

  if (days <= 30) lines.push('🔥 倒數一個月，該衝刺了！');
  if (days <= 7) lines.push('⚡ 最後一週！確認所有準備工作！');
  if (days <= 0) lines.push('🎯 今天就是決戰日！');

  return lines.join('\n');
}

function getPendingItems() {
  const days = getDaysUntilEvent();
  let lines = [
    `📋 曜日盃 TWO 待補強項目`,
    `⏳ 距賽事 ${days} 天`,
    '',
  ];

  for (const item of PENDING_ITEMS) {
    lines.push(`${item.severity} #${item.id} ${item.item}`);
    lines.push(`   狀態：${item.status}`);
  }

  lines.push('');
  lines.push('📋 建議優先序：2 → 3 → 4 → 1 → 5 → 6 → 7');

  return lines.join('\n');
}

function getScoreSimulation(clubName) {
  if (!cachedData) return '⚠️ 尚未載入報名資料，請先執行 /報名進度';

  const targetClub = clubName ? cachedData.find(d => d.club.includes(clubName)) : null;

  if (clubName && !targetClub) {
    return `⚠️ 找不到球團「${clubName}」\n可用球團：${cachedData.map(d => d.club).join('、')}`;
  }

  const clubs = targetClub ? [targetClub] : cachedData.filter(d => d.club !== 'OPEN');

  let lines = ['🧮 曜日盃 TWO 積分試算', ''];
  lines.push('計算方式：基底分 + 戰果加成 + 競技組 BONUS');
  lines.push(`基底分：青銅 0 / 白銀 100 / 黃金 200 / 白金 300`);
  lines.push(`競技組額外 +20 BASE`);
  lines.push('');

  for (const club of clubs) {
    const compTeams = club.competitive;
    const leisTeams = club.leisure;
    const minScore = leisTeams * SCORING.base['青銅'] + compTeams * (SCORING.base['黃金'] + SCORING.competitiveExtra);
    const maxScore = leisTeams * SCORING.base['白銀'] + compTeams * (SCORING.base['白金'] + SCORING.competitiveExtra);

    lines.push(`📌 ${club.club}（競技 ${compTeams} / 休閒 ${leisTeams}）`);
    lines.push(`   基底分範圍：${minScore} ~ ${maxScore} pts`);
    lines.push(`   （不含戰果加成）`);
  }

  return lines.join('\n');
}

const TOURNAMENT_WEBSITE = 'https://deansolar999.github.io/solarcup-info/solar-cup-two.html';

function getCompetitionContext() {
  const days = getDaysUntilEvent();

  const webSection = `\n\n【🏆 曜日盃 TWO 賽事資料】
日期：${EVENT_INFO.date}（距今 ${days} 天）
場地：${EVENT_INFO.venue}

【🌐 即時賽況官方網站】
${TOURNAMENT_WEBSITE}
各分頁用途：
- 首頁：賽事總覽（組別說明、積分制度、獎金）
- 戰情看板：比賽進行中的整體狀態
- 終端：即時比分（看現在幾比幾）
- 初賽分流：各組分組名單與賽程（看自己在幾組）
- 階級淘汰樹：競技組淘汰賽對陣表
- 曜請全循環：曜請組全循環賽程（共 28 場）
- 戰績查詢：輸入姓名查個人/隊伍戰績
- 力場排行：積分排名榜
- 球團徽記：各球團圖標

【⚠️ 曜日盃 TWO 問題回覆守則】
以下情境必須導向官網，不可自行猜測或編造：
- 問「幾比幾」「比分」「結果」「誰贏了」→ 回覆：「即時比分請看網站的『終端』分頁」+ 給出上方網址
- 問「我在幾組」「分組結果」「對手是誰」→ 回覆：「分組請看網站的『初賽分流』分頁」+ 給出網址
- 問「積分幾分」「排行第幾」「力場排名」→ 回覆：「請看網站的『力場排行』分頁」+ 給出網址
- 問「我贏了嗎」「打進決賽了嗎」「晉級了嗎」→ 回覆：「淘汰賽結果請看網站的『階級淘汰樹』分頁」+ 給出網址
- 問「我的成績」「戰績」「場次紀錄」→ 回覆：「請到網站的『戰績查詢』分頁輸入姓名查詢」+ 給出網址
- 賽事尚未開始（距今 ${days} 天）→ 提醒「比賽尚未開始，網站屆時才有即時資料」`;

  if (!cachedData) return webSection;

  const totalComp = cachedData.reduce((s, d) => s + d.competitive, 0);
  const totalLeis = cachedData.reduce((s, d) => s + d.leisure, 0);
  const yqTotal = cachedYaoQing ? cachedYaoQing.total : 0;

  return `${webSection}

報名進度：競技組 ${totalComp}/${EVENT_INFO.competitiveTarget} / 休閒組 ${totalLeis}/${EVENT_INFO.leisureTarget} / 曜請組 ${yqTotal} 隊
各球團：${cachedData.map(d => `${d.club} ${d.competitive + d.leisure}`).join('、')}
資料更新：${lastUpdated || '尚未載入'}`;
}

module.exports = {
  refreshCompetitionData,
  getCompetitionData,
  getRegistrationSummary,
  searchPlayer,
  getCountdown,
  getPendingItems,
  getScoreSimulation,
  getCompetitionContext,
  getDaysUntilEvent,
  COMPETITION_SHEETS,
  YAOQING_SHEET_ID,
  EVENT_INFO,
  getCachedYaoQing: () => cachedYaoQing,
};
