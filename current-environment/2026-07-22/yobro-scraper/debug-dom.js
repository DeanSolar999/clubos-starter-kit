const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { loadCookies, loadStorage } = require('./cookie-manager');

class CookieExpiredError extends Error {
  constructor() { super('CookieExpired：登入已過期，請重新登入 YoBro'); }
}

async function debugDom() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();

  const cookies = loadCookies();
  if (cookies) await context.addCookies(cookies);

  const page = await context.newPage();

  // 先載入頁面以注入 localStorage（用短 timeout，不等 network）
  await page.goto('https://solar.yobro.com.tw/', { waitUntil: 'commit', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2000);
  const storageData = loadStorage();
  if (storageData) {
    await page.evaluate((data) => {
      for (const [key, value] of Object.entries(data)) {
        localStorage.setItem(key, value);
      }
    }, storageData);
  }

  // 重新載入完整頁面（用 load 而非 networkidle，避免 timeout）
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

  console.log('✓ 頁面載入成功，開始展開 h2 按鈕...');

  // 展開所有場次
  await page.evaluate(() => {
    document.querySelectorAll('h2 button').forEach(btn => {
      if (!btn.getAttribute('aria-expanded') || btn.getAttribute('aria-expanded') === 'false') btn.click();
    });
  });
  await page.waitForTimeout(1500);

  console.log('✓ 所有 h2 按鈕已展開，開始擷取 DOM...');

  // 擷取 session list 區域 HTML
  const sessionListHtml = await page.evaluate(() => {
    // 找主要容器（通常是包含所有 h2 的最小父容器）
    const h2s = document.querySelectorAll('h2');
    if (h2s.length === 0) return '';

    let container = h2s[0].closest('div');
    while (container && container.querySelectorAll('h2').length !== h2s.length) {
      container = container.parentElement;
    }

    return container ? container.outerHTML : '';
  });

  // 擷取 h2 結構信息
  const h2Structures = await page.evaluate(() => {
    const results = [];
    const h2s = document.querySelectorAll('h2');

    h2s.forEach((h2, idx) => {
      const textContent = h2.textContent;

      // 往上 3 層找父容器
      let parent = h2.parentElement;
      for (let i = 0; i < 2; i++) {
        if (parent) parent = parent.parentElement;
      }

      const parentHtmlSnippet = parent ? parent.outerHTML.substring(0, 500) : '';

      results.push({
        index: idx,
        h2TextContent: textContent.replace(/\s+/g, ' ').trim(),
        parentContainerSnippet: parentHtmlSnippet,
        parentTagName: parent ? parent.tagName : 'N/A'
      });
    });

    return results;
  });

  // 寫檔
  const outDir = __dirname;

  fs.writeFileSync(
    path.join(outDir, 'debug-dom.html'),
    sessionListHtml
  );

  fs.writeFileSync(
    path.join(outDir, 'debug-h2-structure.json'),
    JSON.stringify(h2Structures, null, 2)
  );

  await browser.close();

  console.log(`✓ 擷取完成`);
  console.log(`  - debug-dom.html: ${(sessionListHtml.length / 1024).toFixed(2)} KB`);
  console.log(`  - debug-h2-structure.json: ${h2Structures.length} 個 h2 元素`);

  return { sessionListHtml, h2Structures };
}

if (require.main === module) {
  debugDom()
    .then(() => {
      console.log('\n輸出檔案路徑：');
      console.log(`  ${path.join(__dirname, 'debug-dom.html')}`);
      console.log(`  ${path.join(__dirname, 'debug-h2-structure.json')}`);
    })
    .catch(err => {
      console.error(err.message);
      process.exit(1);
    });
}

module.exports = { debugDom };
