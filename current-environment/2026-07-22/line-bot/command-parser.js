const config = require('./config');
const { getRole, canUseCommand } = require('./permission');

function parseCommand(message, userId) {
  if (!message || !message.startsWith('/')) return { isCommand: false };

  const spaceIdx = message.indexOf(' ');
  const command = spaceIdx === -1 ? message : message.slice(0, spaceIdx);
  const args = spaceIdx === -1 ? '' : message.slice(spaceIdx + 1).trim();
  const role = getRole(userId);
  const authorized = canUseCommand(role, command);

  return { isCommand: true, command, args, role, authorized };
}

function parseDispatch(args) {
  const spaceIdx = args.indexOf(' ');
  if (spaceIdx === -1) return { agent: null, task: args };

  const agentName = args.slice(0, spaceIdx);
  const task = args.slice(spaceIdx + 1).trim();
  const agent = config.AGENTS[agentName] || null;

  return { agent, task: agent ? task : args };
}

function getHelpText(role) {
  const lines = ['📋 可用指令：', ...config.PUBLIC_COMMANDS.map(c => `  ${c}`)];
  if (role === 'MODERATOR' || role === 'ADMIN') {
    lines.push('🔧 幹部專屬：', ...config.MOD_COMMANDS.map(c => `  ${c}`));
  }
  if (role === 'ADMIN') {
    lines.push('🔐 團長專屬：', ...config.ADMIN_COMMANDS.map(c => `  ${c}`));
    lines.push(...config.MODE_COMMANDS.map(c => `  ${c}`));
  }
  return lines.join('\n');
}

module.exports = { parseCommand, parseDispatch, getHelpText };
