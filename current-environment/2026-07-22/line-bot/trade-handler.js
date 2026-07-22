const https = require('https');
const { URL } = require('url');
const Anthropic = require('@anthropic-ai/sdk');

const anthropic = new Anthropic();

// GitHub Repo 設定（庫存快照仍用 GitHub）
const GITHUB_OWNER    = 'DeanSolar999';
const GITHUB_REPO     = 'clubos-line-bot';
const PORTFOLIO_PATH  = 'data/投資快照.jsonl';
const GITHUB_API_HOST = 'api.github.com';

// ─── Vision Prompt（符合開發規格 §3）─────────────────
const VISION_PROMPT = `你是台股券商成交截圖的解析器。

任務：讀取截圖，抽出所有交易，只輸出 JSON，不含任何說明文字或 Markdown 標記。

若是「成交紀錄（交易紀錄）」頁面，輸出：
{"success":true,"transactions":[{"date":"YYYY/MM/DD","type":"買進","code":"股票代號（文字格式，保留前導0）","shares":數字,"price":數字,"fee":數字或null,"tax":數字或null,"note":""}],"warning":""}

若是「台股庫存」頁面，輸出：
{"type":"portfolio","total_value":總市值數字,"total_pnl":總損益數字,"return_rate":報酬率百分比數字,"holdings":[{"stock_name":"名稱","stock_code":"代號","shares":股數,"current_value":現值數字,"pnl_pct":報酬率百分比數字}]}

規則：
- type 正規化為五種之一：買進／賣出／配息／入金／出金
- 截圖只有月日則補當年
- fee/tax 看不到就填 null
- 看不清楚的欄位寫進 warning
- 非券商截圖或無法解讀則輸出 {"success":false,"transactions":[],"warning":"非券商截圖或無法解讀"}`;

// ─── LINE 圖片下載 ────────────────────────────────────
function downloadLineImage(messageId, token) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api-data.line.me',
      path: `/v2/bot/message/${messageId}/content`,
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    };
    const req = https.request(options, (res) => {
      if (res.statusCode !== 200) return reject(new Error(`LINE 圖片下載失敗 HTTP ${res.statusCode}`));
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error('LINE 圖片下載逾時')));
    req.end();
  });
}

// ─── Claude Vision 解讀 ──────────────────────────────
async function parseTradeWithVision(imageBuffer) {
  const base64 = imageBuffer.toString('base64');
  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
        { type: 'text', text: VISION_PROMPT },
      ],
    }],
  });
  const text = response.content?.[0]?.text || '';
  const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`Vision 回傳無法解析為 JSON：${cleaned.substring(0, 200)}`);
  }
}

// ─── Apps Script 呼叫 ────────────────────────────────
function postToAppsScript(action, payload) {
  const url    = process.env.APPS_SCRIPT_URL;
  const secret = process.env.APPS_SCRIPT_SECRET || '';
  if (!url) throw new Error('未設定 APPS_SCRIPT_URL 環境變數');

  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ token: secret, action, ...payload });
    let urlObj;
    try { urlObj = new URL(url); } catch { return reject(new Error('APPS_SCRIPT_URL 格式錯誤')); }

    const options = {
      hostname: urlObj.hostname,
      path:     urlObj.pathname + urlObj.search,
      method:   'POST',
      headers: {
        'Content-Type':   'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve({ raw: data }); }
      });
    });
    req.on('error', reject);
    req.setTimeout(25000, () => req.destroy(new Error('Apps Script 請求逾時（25s）')));
    req.write(body);
    req.end();
  });
}

// ─── GitHub API 工具（庫存快照用）────────────────────
function githubRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const token = process.env.GITHUB_TOKEN;
    if (!token) return reject(new Error('未設定 GITHUB_TOKEN 環境變數'));
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: GITHUB_API_HOST,
      path,
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'clubos-line-bot',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    };
    if (payload) {
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = https.request(options, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(data)); } catch { resolve(data); }
        } else {
          reject(new Error(`GitHub API ${method} ${path} HTTP ${res.statusCode}：${data.substring(0, 200)}`));
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(20000, () => req.destroy(new Error('GitHub API 請求逾時')));
    if (payload) req.write(payload);
    req.end();
  });
}

async function getPortfolioFile() {
  const path = `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${PORTFOLIO_PATH}`;
  try {
    const data = await githubRequest('GET', path);
    const content = Buffer.from(data.content || '', 'base64').toString('utf8');
    return { sha: data.sha, content };
  } catch (err) {
    if (err.message && err.message.includes('HTTP 404')) return { sha: null, content: '' };
    throw err;
  }
}

async function putPortfolioFile(content, sha, commitMessage) {
  const path = `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${PORTFOLIO_PATH}`;
  const body = { message: commitMessage, content: Buffer.from(content, 'utf8').toString('base64') };
  if (sha) body.sha = sha;
  return githubRequest('PUT', path, body);
}

async function savePortfolioSnapshot(portfolioData) {
  const { sha, content } = await getPortfolioFile();
  const record = { ...portfolioData, snapshot_at: new Date().toISOString() };
  const line = JSON.stringify(record);
  const newContent = content.endsWith('\n') || content === '' ? content + line + '\n' : content + '\n' + line + '\n';
  const todayTpe = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  await putPortfolioFile(newContent, sha, `portfolio: snapshot ${todayTpe}`);
}

// ─── 持倉同步（庫存截圖 → 補入 Apps Script）─────────
async function syncPortfolioToTrades(holdings) {
  if (!process.env.APPS_SCRIPT_URL) return 0;
  try {
    const result = await postToAppsScript('query_holdings', {});
    const openCodes = new Set((result.holdings || []).map(h => h.code));
    const toAdd = holdings.filter(h => h.stock_code && !openCodes.has(h.stock_code));
    if (toAdd.length === 0) return 0;

    const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '/');
    const transactions = toAdd.map(h => ({
      date:   today,
      type:   '買進',
      code:   h.stock_code,
      shares: Number(h.shares) || 0,
      price:  h.shares > 0 && h.current_value ? Math.round(h.current_value / h.shares * 100) / 100 : null,
      fee:    null,
      tax:    0,
      note:   '由庫存截圖自動補入',
    }));
    await postToAppsScript('append', { transactions });
    return toAdd.length;
  } catch (err) {
    console.error('syncPortfolioToTrades 失敗：', err.message);
    return 0;
  }
}

// ─── 庫存摘要格式（每行 ≤22 字）────────────────────
function formatPortfolioReply(portfolioData, syncedCount) {
  const { total_value, total_pnl, return_rate, holdings } = portfolioData;
  const lines = ['📊 庫存快照', '━━━━━━━━━━━'];
  if (total_value) lines.push(`總市值 ${Number(total_value).toLocaleString()} 元`);
  if (return_rate != null) {
    const r = Number(return_rate);
    lines.push(`報酬率 ${r >= 0 ? '+' : ''}${r}%`);
  }
  if (total_pnl != null) {
    const p = Number(total_pnl);
    lines.push(`損益 ${p >= 0 ? '+' : ''}${p.toLocaleString()} 元`);
  }
  if (holdings && holdings.length > 0) {
    for (const h of holdings) {
      lines.push('━━━━━━━━━━━');
      lines.push(`${h.stock_code} ${h.stock_name || ''}`.slice(0, 22));
      const pct = h.pnl_pct != null ? `${Number(h.pnl_pct) >= 0 ? '+' : ''}${h.pnl_pct}%` : '';
      lines.push(`${h.shares} 股｜${pct}`.slice(0, 22));
    }
  }
  lines.push('━━━━━━━━━━━');
  lines.push(syncedCount > 0 ? `已補入 ${syncedCount} 筆倉位紀錄` : '✅ 倉位已是最新');
  return lines.join('\n');
}

// ─── 查詢持倉 ────────────────────────────────────────
async function getOpenTrades() {
  if (!process.env.APPS_SCRIPT_URL) return '⚠️ 尚未設定 APPS_SCRIPT_URL';
  let result;
  try {
    result = await postToAppsScript('query_holdings', {});
  } catch (err) {
    return `⚠️ 查詢失敗：${err.message}`;
  }
  const holdings = result.holdings || [];
  if (holdings.length === 0) return '目前沒有進行中的部位';
  const lines = ['📊 進行中部位'];
  for (const h of holdings) {
    lines.push('');
    lines.push(`${h.name || '—'} ${h.code}`);
    lines.push(`持有 ${h.shares} 股 @ 均價 ${h.avgCost ? h.avgCost.toFixed(2) : '—'} 元`);
    if (h.returnRate != null) {
      const r = (h.returnRate * 100).toFixed(2);
      lines.push(`報酬率 ${Number(r) >= 0 ? '+' : ''}${r}%`);
    }
  }
  return lines.join('\n');
}

// ─── 更新進場理由 ────────────────────────────────────
async function updateLastReason(reason) {
  if (!process.env.APPS_SCRIPT_URL) throw new Error('未設定 APPS_SCRIPT_URL');
  const result = await postToAppsScript('update_reason', { reason });
  if (!result.updated) throw new Error('找不到可更新理由的進場記錄');
  return result;
}

// ─── 主流程 ──────────────────────────────────────────
async function processTradeImage(messageId, lineToken) {
  const buffer = await downloadLineImage(messageId, lineToken);
  const parsed = await parseTradeWithVision(buffer);

  // 庫存截圖路由
  if (parsed && parsed.type === 'portfolio') {
    try {
      const [syncedCount] = await Promise.all([
        syncPortfolioToTrades(parsed.holdings || []),
        savePortfolioSnapshot(parsed),
      ]);
      return formatPortfolioReply(parsed, syncedCount);
    } catch (err) {
      console.error('Portfolio 儲存失敗：', err.message);
      return formatPortfolioReply(parsed, 0) + '\n⚠️ 快照儲存失敗，請稍後再試';
    }
  }

  // 交易截圖路由
  if (!parsed || parsed.success === false) {
    return '？ 讀不出交易資料，請確認是「成交紀錄」頁面。';
  }

  const txs = parsed.transactions || [];
  if (txs.length === 0) return '？ 截圖未偵測到成交紀錄。';

  let result;
  try {
    result = await postToAppsScript('append', { transactions: txs });
  } catch (err) {
    return `⚠️ 記帳失敗：${err.message}`;
  }

  const lines = [];
  for (const tx of txs) {
    lines.push(`${tx.type === '買進' ? '✅' : '📤'} ${tx.type} ${tx.code}`);
    lines.push(`${tx.date} @ ${tx.price} 元 × ${tx.shares} 股`);
  }
  lines.push(`💾 已記 ${result.written || txs.length} 筆`);
  if (result.warnings) lines.push(`⚠️ ${result.warnings}`);
  return lines.join('\n');
}

module.exports = {
  downloadLineImage,
  parseTradeWithVision,
  processTradeImage,
  updateLastReason,
  getOpenTrades,
  savePortfolioSnapshot,
  syncPortfolioToTrades,
};
