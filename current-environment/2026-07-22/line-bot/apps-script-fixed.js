// ========= 曜日盃 TWO × 財務 — Apps Script =========
// 部署設定：以我身分執行 / 任何人可存取

const CLUBS = [
  { name: '歡樂',  sheetId: '1f68H-0PfP4zDNamFSEx4J9r9O-v9thlb5rjKWOuyoe8' },
  { name: '小羽宙', sheetId: '1A8BXwuP9MBVABNEwfmAg7rASquKa72PhvBdyKAjWSSA' },
  { name: '魄力',  sheetId: '1c-gK_nQataLo-O3WfxzYlwMBOxSDL_KEMsC2pHRPIok' },
  { name: '大船',  sheetId: '1Yf4Q9oXe23HYULMSLirxRCb02SAdHnppvD09sa7ogEo' },
  { name: '狸貓拳', sheetId: '1L3IjbWlhcnUYkadGH-czNi0d-enyYc9o_FVY_jQ8ErQ' },
  { name: '蕩蕩',  sheetId: '1vWqUGM-pUtzqSECLr-pOTX3d6ApKqN2jA0i7QqNikj4' },
  { name: '羽光',  sheetId: '10V-LHJeXMRcQC5ZhXLLY9sUS7sgeFYJft9kSXIExb1U' },
  { name: '自由組', sheetId: '1DB46YF4gAkPydHPJ5yX2W7SmRvTWuRWc0pe823TLEZc' },
];
const YOBI_SHEET_ID   = '18lrQRmXnbhwnLeGOYktUgzKbDCCNE4MTqlZnXItwzMU';
const INVITE_SHEET_ID = '1pXkXaFt4zd6NOyY7r-Qk4IG5IjJJE5-gCdNw6TlQTS8';
const INVITE_MAX      = 8;
const FINANCE_ID      = '1dKFxLnzY7CtTc-B_VHvUky4W3N8KeWsLIhK-DDiMZtU';

const VENUE_SHEETS = ['月曜中壢','月曜南港','火曜太平','水曜二重','水曜77','木曜大同','土曜興雅','日曜中正'];

function doGet(e) {
  const type = (e.parameter.type || 'all').toLowerCase();
  const out  = {};
  if (type === 'debug') {
    const ss   = SpreadsheetApp.openById(CLUBS[0].sheetId);
    const sh   = ss.getSheets()[0];
    const data = sh.getDataRange().getValues();
    out.sheetName  = sh.getName();
    out.totalRows  = data.length;
    out.first8rows = data.slice(0, 8).map(r => r.slice(0, 5).map(v => ({ v, t: typeof v })));
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
  }
  if (type === 'all' || type === 'tournament') out.tournament = getTournamentData();
  if (type === 'all' || type === 'finance')    out.finance    = getFinanceData();
  if (type === 'all' || type === 'monthly')    out.monthly    = getMonthlyData();
  if (type === 'invitelist')                   out.inviteList = getInviteListData();
  if (type === 'allteams')                     out.allTeams   = getAllTeamsData();
  return ContentService
    .createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─── 賽事 ───

function getTournamentData() {
  const results = [];
  for (const club of CLUBS) {
    try {
      const data = SpreadsheetApp.openById(club.sheetId).getSheets()[0].getDataRange().getValues();
      results.push({ name: club.name, ...countRows(data, 0, 1) });
    } catch (e) {
      results.push({ name: club.name, comp: 0, leisure: 0, reserve: 0, error: e.message });
    }
  }
  try {
    const data = SpreadsheetApp.openById(YOBI_SHEET_ID).getSheets()[0].getDataRange().getValues();
    results.push({ name: '曜日①', ...countRows(data, 0, 1) });
    results.push({ name: '曜日②', ...countRows(data, 6, 7) });
  } catch (e) {
    results.push({ name: '曜日①', comp: 0, leisure: 0, reserve: 0, error: e.message });
    results.push({ name: '曜日②', comp: 0, leisure: 0, reserve: 0, error: e.message });
  }
  try {
    results.push({ name: '曜請組', invite: countInviteSheet(INVITE_SHEET_ID), inviteMax: INVITE_MAX });
  } catch (e) {
    results.push({ name: '曜請組', invite: 0, inviteMax: INVITE_MAX, error: e.message });
  }
  return results;
}

function detectNumCol(data, hint) {
  for (const row of data) {
    for (let c = hint; c <= hint + 2 && c < row.length; c++) {
      if (typeof row[c] === 'number' && Number.isInteger(row[c]) && row[c] >= 1 && row[c] <= 500) {
        return c;
      }
    }
  }
  return hint;
}

function countRows(data, hintNum, hintCat) {
  const numCol = detectNumCol(data, hintNum);
  const catCol = hintCat + (numCol - hintNum);
  let comp = 0, leisure = 0, reserve = 0;
  for (const row of data) {
    const num = row[numCol];
    if (typeof num !== 'number' || !Number.isInteger(num) || num < 1) continue;
    const cat = String(row[catCol] || '').trim();
    const hasData = String(row[catCol + 1] || '').trim() || String(row[catCol + 2] || '').trim();
    if (!hasData) continue;
    if      (cat.includes('候補')) reserve++;
    else if (cat.includes('競技')) comp++;
    else if (cat.includes('休閒')) leisure++;
  }
  return { comp, leisure, reserve };
}

function countInviteSheet(sheetId) {
  const data = SpreadsheetApp.openById(sheetId).getSheets()[0].getDataRange().getValues();
  const numCol = detectNumCol(data, 0);
  let count = 0;
  for (const row of data) {
    const num = row[numCol];
    if (typeof num !== 'number' || !Number.isInteger(num) || num < 1) continue;
    const hasData = String(row[numCol + 1] || '').trim() || String(row[numCol + 2] || '').trim();
    if (hasData) count++;
  }
  return count;
}

// ─── 各球團完整隊伍名單 ───

function getTeamsFromData(data, hintNum, hintCat) {
  const numCol = detectNumCol(data, hintNum);
  const catCol = hintCat + (numCol - hintNum);
  const teams = [];
  for (const row of data) {
    const num = row[numCol];
    if (typeof num !== 'number' || !Number.isInteger(num) || num < 1) continue;
    const cat     = String(row[catCol]     || '').trim();
    const name    = String(row[catCol + 1] || '').trim();
    const players = String(row[catCol + 2] || '').trim();
    if (!name && !players) continue;
    teams.push({ num, cat, name, players });
  }
  return teams;
}

function getAllTeamsData() {
  const result = [];
  for (const club of CLUBS) {
    try {
      const data = SpreadsheetApp.openById(club.sheetId).getSheets()[0].getDataRange().getValues();
      result.push({ club: club.name, teams: getTeamsFromData(data, 0, 1) });
    } catch (e) {
      result.push({ club: club.name, teams: [], error: e.message });
    }
  }
  try {
    const data = SpreadsheetApp.openById(YOBI_SHEET_ID).getSheets()[0].getDataRange().getValues();
    result.push({ club: '曜日①', teams: getTeamsFromData(data, 0, 1) });
    result.push({ club: '曜日②', teams: getTeamsFromData(data, 6, 7) });
  } catch (e) {
    result.push({ club: '曜日①', teams: [], error: e.message });
    result.push({ club: '曜日②', teams: [], error: e.message });
  }
  return result;
}

// ─── 曜請組名單 ───

function getInviteListData() {
  try {
    const data = SpreadsheetApp.openById(INVITE_SHEET_ID).getSheets()[0].getDataRange().getValues();
    const numCol = detectNumCol(data, 0);
    const teams = [];
    for (const row of data) {
      const num = row[numCol];
      if (typeof num !== 'number' || !Number.isInteger(num) || num < 1) continue;
      const group   = String(row[numCol + 1] || '').trim();
      const name    = String(row[numCol + 2] || '').trim();
      const players = String(row[numCol + 3] || '').trim();
      if (!name && !players) continue;
      teams.push({ num, group, name, players });
    }
    return { teams, total: teams.length, max: INVITE_MAX };
  } catch (e) {
    return { error: e.message };
  }
}

// ─── 月度財務 ───

function getMonthlyData() {
  const ss = SpreadsheetApp.openById(FINANCE_ID);
  const result = [];
  const parseN = v => {
    const n = Number(String(v).replace(/,/g, '').replace(/^--/, '-'));
    return isNaN(n) ? 0 : n;
  };
  for (const name of VENUE_SHEETS) {
    try {
      const sh = ss.getSheetByName(name);
      if (!sh) { result.push({ name, error: '找不到分頁' }); continue; }
      const data = sh.getDataRange().getValues();
      let netRow = null;
      for (const row of data) {
        if (String(row[0]).includes('月度淨額')) { netRow = row; break; }
      }
      if (!netRow) { result.push({ name, error: '找不到月度淨額' }); continue; }
      result.push({
        name,
        jan: parseN(netRow[1]),
        feb: parseN(netRow[2]),
        mar: parseN(netRow[3]),
        q1:  parseN(netRow[4]),
        apr: parseN(netRow[5]),
        may: parseN(netRow[6]),
        jun: parseN(netRow[7]),
      });
    } catch (e) {
      result.push({ name, error: e.message });
    }
  }
  return result;
}

// ─── 季度財務彙整 ───

function getFinanceData() {
  try {
    const ss    = SpreadsheetApp.openById(FINANCE_ID);
    const sheet = ss.getSheetByName('彙整總表') || ss.getSheets()[0];
    const data  = sheet.getDataRange().getValues();
    const venues = [], totals = [];
    let inTotals = false;

    const fmt = v => {
      const n = Number(String(v).replace(/,/g, '').replace(/^--/, '-'));
      return isNaN(n) ? '$0' : (n < 0 ? '-$' + Math.abs(n).toLocaleString() : '+$' + n.toLocaleString());
    };
    const fmtHalf = v => {
      const n = Number(String(v).replace(/,/g, '').replace(/^--/, '-'));
      return isNaN(n) ? '$0' : (n < 0 ? '-$' + Math.abs(n).toLocaleString() : '$' + n.toLocaleString());
    };

    for (const row of data) {
      if (!row[0]) continue;
      const label = String(row[0]).trim();
      if (label.includes('年度總計'))    { inTotals = true; continue; }
      if (label.includes('資料說明'))    break;
      if (['場地', '場地小計'].includes(label) || label.includes('數據') || label.includes('月份')) continue;

      if (inTotals) {
        if (row[1] !== '' && row[1] !== undefined) {
          const n = Number(String(row[1]).replace(/,/g, '').replace(/^--/, '-'));
          const val = isNaN(n) ? '$0' : (n < 0 ? '-$' + Math.abs(n).toLocaleString() : '$' + n.toLocaleString());
          totals.push({ label, value: val });
        }
      } else {
        venues.push({
          name:    label,
          s1Net:   fmt(row[8]  || 0),
          s2Net:   fmt(row[16] || 0),
          halfNet: fmtHalf(row[17] || 0),
          note:    String(row[18] || '').trim(),
        });
      }
    }
    return { venues, totals };
  } catch (e) {
    return { error: e.message };
  }
}
