const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launchPersistentContext(
    '/Users/dean/Library/Application Support/Google/Chrome/Default',
    { headless: false, channel: 'chrome', args: ['--no-first-run'] }
  );

  const page = await browser.newPage();
  await page.goto('https://mail.google.com/mail/u/0/#search/in%3Ainbox+before%3A2025%2F01%2F01');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: '/tmp/gmail_debug.png', fullPage: false });

  // 列出所有可見按鈕
  const buttons = await page.$$eval('[role="button"], [role="checkbox"], div[data-tooltip]', 
    els => els.slice(0, 20).map(e => ({
      tag: e.tagName,
      role: e.getAttribute('role'),
      tooltip: e.getAttribute('data-tooltip'),
      label: e.getAttribute('aria-label'),
      class: e.className.substring(0, 60)
    }))
  );
  console.log(JSON.stringify(buttons, null, 2));

  await browser.close();
})();
