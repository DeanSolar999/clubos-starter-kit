const { execFile } = require('child_process');

const CLAUDE_PATH = '/Users/dean/.local/bin/claude';

function dispatch(agent, task) {
  return new Promise((resolve) => {
    const args = ['-p', task, '--agent', agent.name];

    execFile(
      CLAUDE_PATH,
      args,
      {
        timeout: 25000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` }
      },
      (error, stdout) => {
        if (error) {
          if (error.killed) {
            resolve({ success: false, error: '任務超時（25 秒），建議拆分任務或簡化指令' });
          } else {
            console.error(`Agent [${agent.name}] error:`, error.message);
            resolve({ success: false, error: error.message });
          }
          return;
        }
        const result = stdout.trim();
        if (!result) {
          resolve({ success: false, error: 'Agent 回傳空白內容' });
          return;
        }
        resolve({ success: true, result });
      }
    );
  });
}

module.exports = { dispatch };
