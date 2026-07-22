const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launchPersistentContext(
    '/Users/dean/Library/Application Support/Google/Chrome/Default',
    { headless: false, channel: 'chrome', args: ['--no-first-run'] }
  );

  const page = await browser.newPage();
  await page.goto('https://mail.google.com');
  await page.waitForTimeout(4000);

  // 搜尋 2025 以前的信件
  await page.goto('https://mail.google.com/mail/u/0/#search/in%3Ainbox+before%3A2025%2F01%2F01');
  await page.waitForTimeout(4000);

  let totalDeleted = 0;

  for (let round = 0; round < 100; round++) {
    await page.waitForTimeout(2000);

    // 截圖除錯
    if (round === 0) await page.screenshot({ path: '/tmp/gmail_debug.png' });

    // 點選「全選」checkbox（Gmail toolbar 第一個 checkbox）
    const checkbox = await page.$('div.oZ-jc.T-Jo-auh');
    if (!checkbox) {
      // 嘗試備用選擇器
      const cb2 = await page.$('span.wT.V3 .T-Jo-auh');
      if (!cb2) {
        console.log(`Round ${round}: 找不到全選按鈕，結束`);
        break;
      }
      await cb2.click();
    } else {
      await checkbox.click();
    }
    await page.waitForTimeout(1500);

    // 點「選取所有符合搜尋條件的對話」
    const selectAllLink = await page.$('span.zu');
    if (selectAllLink) {
      await selectAllLink.click();
      await page.waitForTimeout(1000);
    }

    // 刪除 — 嘗試多種選擇器
    let deleted = false;
    for (const sel of ['div[data-tooltip="刪除"]', 'div[aria-label="刪除"]', 'div[act="10"]']) {
      const btn = await page.$(sel);
      if (btn) { await btn.click(); deleted = true; break; }
    }

    if (!deleted) {
      console.log(`Round ${round}: 找不到刪除按鈕`);
      break;
    }

    await page.waitForTimeout(3000);
    totalDeleted += 50;
    console.log(`已刪除約 ${totalDeleted} 封...`);

    // 確認對話框（如果有）
    const confirm = await page.$('button[data-action-index="1"]');
    if (confirm) await confirm.click();
    await page.waitForTimeout(2000);
  }

  console.log(`完成，共處理約 ${totalDeleted} 封`);
  await browser.close();
})();
