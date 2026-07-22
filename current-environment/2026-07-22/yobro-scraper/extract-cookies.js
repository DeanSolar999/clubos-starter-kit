const { chromium } = require('playwright');
const { saveCookies } = require('./cookie-manager');

async function main() {
  console.log('嘗試使用 Chrome 現有登入狀態...');
  
  const browser = await chromium.launchPersistentContext(
    '/Users/dean/Library/Application Support/Google/Chrome/Default',
    {
      headless: false,
      channel: 'chrome',
      args: ['--disable-blink-features=AutomationControlled']
    }
  );
  
  const page = await browser.newPage();
  await page.goto('https://solar.yobro.com.tw/player_sessions', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);
  
  const title = await page.title();
  console.log('頁面標題：', title);
  
  if (title.includes('查看場次')) {
    const cookies = await browser.cookies();
    saveCookies(cookies);
    console.log(`成功儲存 ${cookies.length} 個 cookies`);
  } else {
    console.error('未登入，需要手動登入');
  }
  
  await browser.close();
}

main().catch(err => { console.error(err.message); process.exit(1); });
