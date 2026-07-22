const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbweUCqvH02gp-ck_skwD4FT-z7fbpWZqoqJ5qOzkC2ZfM8V-3Q-iJJCkKxGPer6XFjL/exec';

async function getTournamentStatus() {
  const res = await fetch(`${APPS_SCRIPT_URL}?type=tournament`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Apps Script HTTP ${res.status}`);
  const json = await res.json();
  return json.tournament || [];
}

function teamLine(r) {
  const c = r.comp    >= 4 ? `${r.comp}/4✅`    : `${r.comp}/4`;
  const l = r.leisure >= 6 ? `${r.leisure}/6✅` : `${r.leisure}/6`;
  let line = `【${r.name}】競${c} 閒${l}`;
  if (r.reserve > 0) line += ` 補${r.reserve}`;
  return line;
}

function formatStatusText(results) {
  const now  = new Date(Date.now() + 8 * 3600000);
  const time = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  let totalComp = 0, totalLeisure = 0, inviteTotal = 0, inviteMax = 8;
  for (const r of results) {
    if (r.error) continue;
    if (r.invite !== undefined) { inviteTotal = r.invite; inviteMax = r.inviteMax || 8; continue; }
    totalComp    += r.comp    || 0;
    totalLeisure += r.leisure || 0;
  }

  const compBar    = totalComp    >= 40 ? `${totalComp}/40 🔥` : `${totalComp}/40`;
  const leisureBar = totalLeisure >= 60 ? `${totalLeisure}/60 🔥` : `${totalLeisure}/60`;

  const lines = [
    `🏸 曜日盃 TWO 報名狀態`,
    `更新：${time}`,
    `─────────────────`,
    `競技組 ${compBar} 隊`,
    `休閒組 ${leisureBar} 隊`,
    `曜請組 ${inviteTotal}/${inviteMax} 隊（邀請制）`,
    `─────────────────`,
    `各球團明細`,
  ];

  for (const r of results) {
    if (r.error)             { lines.push(`  ${r.name}：讀取失敗`); continue; }
    if (r.invite !== undefined) continue;
    lines.push(teamLine(r));
  }

  return lines.join('\n');
}

function formatStatusFlex(results) {
  const now = new Date(Date.now() + 8 * 3600000);
  const time = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  let totalComp = 0, totalLeisure = 0, inviteTotal = 0, inviteMax = 8;
  const clubs = [];
  for (const r of results) {
    if (r.error) continue;
    if (r.invite !== undefined) { inviteTotal = r.invite; inviteMax = r.inviteMax || 8; continue; }
    totalComp += r.comp || 0;
    totalLeisure += r.leisure || 0;
    clubs.push(r);
  }

  const fullClubs    = clubs.filter(r => r.comp >= 4 && r.leisure >= 6);
  const pendingClubs = clubs.filter(r => r.comp < 4 || r.leisure < 6);

  const bar = (filled, total, color) => ({
    type: 'box', layout: 'horizontal', height: '6px',
    contents: [
      { type: 'box', layout: 'vertical', contents: [], backgroundColor: color, flex: filled, cornerRadius: '3px' },
      { type: 'box', layout: 'vertical', contents: [], backgroundColor: '#e8e8e8', flex: Math.max(total - filled, 1) },
    ],
  });

  const progressRow = (icon, label, filled, total, color) => ({
    type: 'box', layout: 'vertical', spacing: 'xs',
    contents: [
      {
        type: 'box', layout: 'horizontal',
        contents: [
          { type: 'text', text: `${icon} ${label}`, size: 'sm', color: '#555555', flex: 2 },
          { type: 'text', text: `${filled} / ${total}`, size: 'sm', color, weight: 'bold', flex: 1, align: 'end' },
        ],
      },
      bar(filled, total, color),
    ],
  });

  // 已額滿：名字用 wrap 排排站
  const fullNameBadges = fullClubs.map(r => ({
    type: 'text', text: r.name, size: 'xs', color: '#27ae60', weight: 'bold',
    flex: 0, margin: 'sm',
  }));

  // 待補強：逐行列出缺額
  const pendingRows = pendingClubs.map(r => {
    const compStr    = r.comp    >= 4 ? `競✅` : `競 ${r.comp}/4`;
    const leisureStr = r.leisure >= 6 ? `閒✅` : `閒 ${r.leisure}/6`;
    const reserveStr = (r.reserve || 0) > 0 ? `  補${r.reserve}` : '';
    return {
      type: 'box', layout: 'horizontal', paddingTop: '3px', paddingBottom: '3px',
      contents: [
        { type: 'text', text: r.name, size: 'sm', color: '#333333', flex: 2, weight: 'bold' },
        { type: 'text', text: `${compStr}  ${leisureStr}${reserveStr}`, size: 'sm', color: '#c0392b', flex: 3, align: 'end' },
      ],
    };
  });

  const bodyContents = [
    progressRow('⚔️', '競技', totalComp,    40,        totalComp    >= 40 ? '#e74c3c' : '#27ae60'),
    progressRow('🌸', '休閒', totalLeisure, 60,        totalLeisure >= 60 ? '#e74c3c' : '#3498db'),
    progressRow('📩', '曜請', inviteTotal,  inviteMax, inviteTotal  >= inviteMax ? '#e74c3c' : '#9b59b6'),
  ];

  if (fullClubs.length > 0) {
    bodyContents.push({ type: 'separator' });
    bodyContents.push({
      type: 'box', layout: 'vertical', spacing: 'sm',
      contents: [
        { type: 'text', text: `✅ 已額滿（${fullClubs.length} 隊）`, size: 'sm', weight: 'bold', color: '#27ae60' },
        { type: 'box', layout: 'baseline', contents: fullNameBadges, flexWrap: true },
      ],
    });
  }

  if (pendingClubs.length > 0) {
    bodyContents.push({ type: 'separator' });
    bodyContents.push({
      type: 'box', layout: 'vertical', spacing: 'none',
      contents: [
        { type: 'text', text: '⏳ 待補強', size: 'sm', weight: 'bold', color: '#c0392b', margin: 'none' },
        ...pendingRows,
      ],
    });
  }

  const bubble = {
    type: 'bubble', size: 'kilo',
    header: {
      type: 'box', layout: 'vertical',
      backgroundColor: '#1a1a2e', paddingAll: '16px',
      contents: [
        { type: 'text', text: '🏸 曜日盃 TWO', weight: 'bold', size: 'lg', color: '#ffffff' },
        { type: 'text', text: `報名狀態 · 更新 ${time}`, size: 'xs', color: '#aaaacc' },
      ],
    },
    body: {
      type: 'box', layout: 'vertical', paddingAll: '16px', spacing: 'md',
      contents: bodyContents,
    },
  };

  return {
    type: 'flex',
    altText: `🏸 曜日盃 TWO 報名狀態 競${totalComp}/40 閒${totalLeisure}/60`,
    contents: bubble,
  };
}

module.exports = { getTournamentStatus, formatStatusText, formatStatusFlex };
