const { getSessions, refreshFromAPI } = require('./sessions-store');

const TIER_BADGES = {
  '青銅': '🟢',
  '白銀': '🔴',
  '黃金': '🟡',
  '白金': '🔵',
};

const TIER_LABELS = {
  '青銅': '初階',
  '白銀': '中階',
  '黃金': '進階',
  '白金': '高階',
};

const KEYWORD_TIERS = [
  { keywords: ['初階', '初學', '新手', '入門', '基礎', '初街', '偏初階', '剛學', '剛開始打'], tier: '青銅' },
  { keywords: ['中階', '普通', '一般', '中間程度', '不強不弱'], tier: '白銀' },
  { keywords: ['進階', '高手', '有程度', '打很久'], tier: '黃金' },
  { keywords: ['頂尖', '菁英', '競技', '高階', '大神', '很強', '超強', '厲害', '老手', '強手'], tier: '白金' },
];

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣'];

function detectTierKeyword(message) {
  for (const { keywords, tier } of KEYWORD_TIERS) {
    if (keywords.some(k => message.includes(k))) return tier;
  }
  return null;
}

async function getIntensityRecommendation(tier) {
  let { sessions } = getSessions();
  if (!sessions || sessions.length === 0) {
    try { await refreshFromAPI(); } catch {}
    sessions = getSessions().sessions;
  }
  if (!sessions || sessions.length === 0) return null;

  const badge = TIER_BADGES[tier];
  const label = TIER_LABELS[tier];

  const ranked = sessions
    .filter(s => s.registered > 0 && s.capacity > 0)
    .map(s => {
      const tierCount = s.players.slice(0, s.capacity).filter(p => p.badge === badge).length;
      const ratio = tierCount / s.registered;
      return { ...s, tierCount, ratio };
    })
    .sort((a, b) => b.ratio !== a.ratio ? b.ratio - a.ratio : a.price - b.price)
    .slice(0, 3);

  if (ranked.length === 0) return null;

  const lines = [`🎯 適合${label}的場次\n`];
  for (let i = 0; i < ranked.length; i++) {
    const s = ranked[i];
    const pct = Math.round(s.ratio * 100);
    const fullTag = s.registered >= s.capacity ? '（已額滿）' : '';
    lines.push(
      `${NUMBER_EMOJIS[i]} ${s.label}${fullTag}`,
      `   ${badge} ${tier} ${s.tierCount}/${s.registered}（${pct}%）`,
      `   📅 ${s.date} ${s.time}`,
      `   💰 $${s.price}`,
      ''
    );
  }

  return lines.join('\n').trim();
}

module.exports = { detectTierKeyword, getIntensityRecommendation };
