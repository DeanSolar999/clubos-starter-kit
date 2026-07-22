const { chromium } = require('playwright');
const { saveCookies, saveStorage } = require('./cookie-manager');

async function main() {
  console.log('開啟瀏覽器，請用手機 LINE 掃描 QR code 登入...');

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('https://solar.yobro.com.tw/player_sessions');

  console.log('等待登入中（最多 120 秒）...');
  let success = false;
  for (let i = 0; i < 60; i++) {
    await page.waitForTimeout(2000);
    const title = await page.title();
    if (title.includes('查看場次')) {
      success = true;
      break;
    }
  }

  if (success) {
    const cookies = await context.cookies();
    saveCookies(cookies);
    console.log(`已儲存 ${cookies.length} 個 cookies`);

    const storageData = await page.evaluate(() => {
      const data = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        data[key] = localStorage.getItem(key);
      }
      return data;
    });
    saveStorage(storageData);
    console.log(`已儲存 ${Object.keys(storageData).length} 個 localStorage 項目`);
  } else {
    console.error('登入逾時（120 秒）');
  }

  await browser.close();
}

main().catch(err => { console.error(err.message); process.exit(1); });
