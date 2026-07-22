const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { parseRoster, sessionsToMarkdown } = require('./parser');

const STATE_PATH = path.join(__dirname, 'browser-state.json');

class CookieExpiredError extends Error {
  constructor() { super('CookieExpired：登入已過期，請重新登入 YoBro'); }
}

async function scrape(options = {}) {
  const { dryRun = false } = options;
  const browser = await chromium.launch({ headless: false });

  const contextOptions = {};
  if (fs.existsSync(STATE_PATH)) {
    contextOptions.storageState = STATE_PATH;
  }
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();

  await page.goto('https://solar.yobro.com.tw/player_sessions', { waitUntil: 'load', timeout: 60000 });
  // 等待 LIFF 認證完成
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(2000);
    const title = await page.title();
    if (title.includes('查看場次')) break;
  }

  const title = await page.title();
  if (!title.includes('查看場次')) {
    await browser.close();
    throw new CookieExpiredError();
  }

  if (dryRun) {
    console.log('Cookie 有效，dry-run 完成');
    await browser.close();
    return [];
  }

  // 展開所有場次
  await page.evaluate(() => {
    document.querySelectorAll('h2 button').forEach(btn => {
      if (!btn.getAttribute('aria-expanded') || btn.getAttribute('aria-expanded') === 'false') btn.click();
    });
  });
  await page.waitForTimeout(1000);

  // 擷取場次概覽（label + count + price）
  const overviews = await page.evaluate(() => {
    const results = [];
    const containers = document.querySelectorAll('h2');
    containers.forEach(h2 => {
      const parent = h2.closest('div')?.parentElement;
      const grandParent = parent?.parentElement;
      let label = '', count = '';
      if (grandParent) {
        const labelEl = grandParent.querySelector('div');
        if (labelEl) {
          const allText = grandParent.innerText;
          const labelMatch = allText.match(/(月曜|火曜|水曜|木曜|金曜|土曜|日曜)[^\n]*/);
          if (labelMatch) label = labelMatch[0].trim();
          const countMatch = allText.match(/(\d+)\s*\/\s*(\d+)/);
          if (countMatch) count = countMatch[0];
        }
      }
      const btnText = h2.textContent.replace(/\s+/g, ' ').trim();
      const priceMatch = btnText.match(/＄(\d{3,4})(?!\d)/);
      results.push({ btnText, label, count, price: priceMatch ? parseInt(priceMatch[1]) : 0 });
    });
    return results;
  });

  if (process.env.DEBUG) {
    fs.writeFileSync(path.join(__dirname, 'debug-overviews.json'), JSON.stringify(overviews, null, 2));
    const h2Debug = await page.evaluate(() => {
      const h2s = document.querySelectorAll('h2');
      return Array.from(h2s).map((h2, i) => ({
        index: i,
        btnText: h2.textContent.replace(/\s+/g, ' ').trim(),
        parent1Text: (h2.parentElement?.innerText || '').substring(0, 300),
      }));
    });
    fs.writeFileSync(path.join(__dirname, 'debug-h2-structure.json'), JSON.stringify(h2Debug, null, 2));
    console.log(`[DEBUG] overviews ${overviews.length} 筆 / h2 ${h2Debug.length} 筆`);
  }

  // 逐一點開名單
  const rosters = [];
  const listBtnCount = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button')).filter(b => b.textContent.trim() === '目前名單').length
  );

  for (let i = 0; i < listBtnCount; i++) {
    // 取得對應場地名稱（從 overview btnText 提取）
    const expectedVenue = overviews[i]
      ? (overviews[i].btnText.match(/^(.+?)＄/) || [])[1] || ''
      : '';

    await page.evaluate((idx) => {
      const btns = Array.from(document.querySelectorAll('button')).filter(b => b.textContent.trim() === '目前名單');
      if (btns[idx]) btns[idx].click();
    }, i);

    // 等待彈窗載入：輪詢直到出現「地點：」+「正取：」或逾時
    let content = '';
    for (let wait = 0; wait < 8; wait++) {
      await page.waitForTimeout(500);
      content = await page.evaluate(() => {
        const divs = document.querySelectorAll('div');
        let best = '';
        for (const div of divs) {
          const t = div.innerText || '';
          if (t.includes('地點：') && t.includes('正取：') && t.length > 50) {
            if (!best || t.length < best.length) best = t;
          }
        }
        return best;
      });
      if (content) break;
    }

    // 驗證：彈窗內容的場地應包含預期場地名稱
    if (content && expectedVenue && !content.includes(expectedVenue)) {
      console.warn(`[警告] 第 ${i} 筆彈窗場地不符：預期「${expectedVenue}」，重試一次`);
      await page.waitForTimeout(1500);
      content = await page.evaluate(() => {
        const divs = document.querySelectorAll('div');
        let best = '';
        for (const div of divs) {
          const t = div.innerText || '';
          if (t.includes('地點：') && t.includes('正取：') && t.length > 50) {
            if (!best || t.length < best.length) best = t;
          }
        }
        return best;
      });
    }

    rosters.push(content || '');

    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '關閉');
      if (btn) btn.click();
    });
    // 等關閉動畫完成再點下一個
    await page.waitForTimeout(1000);
  }

  // DEBUG: 存原始 roster 文字
  if (process.env.DEBUG) {
    fs.writeFileSync(path.join(__dirname, 'debug-rosters.json'), JSON.stringify(rosters, null, 2));
  }

  // 儲存瀏覽器狀態（Cookie + localStorage）
  await context.storageState({ path: STATE_PATH });
  await browser.close();

  // 解析
  const VENUE_LABELS = {
    '南港運動中心': '月曜南港',
    '中壢國民運動中心': '月曜中壢',
    '太平國小': '火曜太平',
    '二重國小': '水曜二重',
    '77羽球坊': '水曜77',
    '大同運動中心': '木曜大同',
    '興雅國小': '土曜興雅',
    '中正運動中心': '日曜中正',
  };

  const sessions = rosters.map((raw, i) => {
    if (!raw) return null;
    const parsed = parseRoster(raw);
    const overview = overviews[i] || {};
    const oPriceMatch = (overview.btnText || '').match(/＄(\d{3})/);
    const oCapMatch = (overview.label || '').match(/名額：(\d+)/);
    const oCountMatch = (overview.count || '').match(/(\d+)\s*\/\s*(\d+)/);
    const cap = oCapMatch ? parseInt(oCapMatch[1])
      : oCountMatch ? parseInt(oCountMatch[2])
      : (parsed.capacity || 0);
    return {
      venue: parsed.venue,
      label: VENUE_LABELS[parsed.venue]
        || VENUE_LABELS[Object.keys(VENUE_LABELS).find(k => parsed.venue.includes(k))]
        || parsed.venue,
      date: parsed.date,
      time: parsed.time,
      price: oPriceMatch ? parseInt(oPriceMatch[1]) : (parsed.price || 0),
      capacity: cap,
      registered: parsed.regulars.length + parsed.waitlist.length,
      regulars: parsed.regulars,
      waitlist: parsed.waitlist
    };
  }).filter(Boolean);

  // 存檔
  const outDir = __dirname;
  fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(sessions, null, 2));
  fs.writeFileSync(path.join(outDir, 'latest.md'), sessionsToMarkdown(sessions));

  // 同步到曜日羽球團資料夾
  const clubDir = path.join(__dirname, '..', '曜日羽球團');
  if (fs.existsSync(clubDir)) {
    const dateStr = new Date().toISOString().split('T')[0];
    fs.writeFileSync(path.join(clubDir, `YoBro_場次報名_${dateStr}.md`), sessionsToMarkdown(sessions));
  }

  return sessions;
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  scrape({ dryRun }).then(data => {
    console.log(`完成，共 ${data.length} 場次`);
  }).catch(err => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { scrape, CookieExpiredError };
