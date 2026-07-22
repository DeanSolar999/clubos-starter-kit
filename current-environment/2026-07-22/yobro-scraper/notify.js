const https = require('https');

function notifyAdmin(message) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const userId = process.env.ADMIN_USER_ID;

  if (!token || !userId) {
    console.warn('LINE 通知設定不完整，跳過通知');
    return Promise.resolve();
  }

  const body = JSON.stringify({
    to: userId,
    messages: [{ type: 'text', text: message }]
  });

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.line.me',
      path: '/v2/bot/message/push',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Content-Length': Buffer.byteLength(body)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          console.log('LINE 通知已發送');
          resolve();
        } else {
          console.error(`LINE 通知失敗 (${res.statusCode})：${data}`);
          reject(new Error(`LINE API ${res.statusCode}`));
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = { notifyAdmin };
