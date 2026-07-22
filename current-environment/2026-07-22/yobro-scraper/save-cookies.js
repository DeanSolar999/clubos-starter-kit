const { chromium } = require('playwright');
const path = require('path');

const STATE_PATH = path.join(__dirname, 'browser-state.json');

async function main() {
  console.log('開啟瀏覽器，請登入 YoBro...');
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('https://solar.yobro.com.tw/player_sessions', { waitUntil: 'load', timeout: 60000 });

  console.log('等待登入完成（頁面標題出現「查看場次」）...');
  for (let i = 0; i < 60; i++) {
    await new Promise(r => setTimeout(r, 2000));
    try {
      const title = await page.title();
      if (title.includes('查看場次')) {
        console.log('登入成功，等待頁面穩定...');
        await new Promise(r => setTimeout(r, 3000));
        break;
      }
    } catch {
      // 頁面導向中，繼續等待
    }
    if (i === 59) {
      console.error('登入逾時（2 分鐘），請重試');
      await browser.close();
      process.exit(1);
    }
  }

  await context.storageState({ path: STATE_PATH });
  console.log(`✓ 瀏覽器狀態已儲存（${STATE_PATH}）`);

  await browser.close();
  console.log('完成！');
}

main().catch(err => {
  console.error('錯誤：', err.message);
  process.exit(1);
});
