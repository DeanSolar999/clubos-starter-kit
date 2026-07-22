const config = require('./config');
const { isModeratorId } = require('./moderator-store');

function getRole(userId) {
  if (userId === config.ADMIN_USER_ID) return 'ADMIN';
  if (config.MODERATOR_IDS.includes(userId) || isModeratorId(userId)) return 'MODERATOR';
  return 'MEMBER';
}

function canUseCommand(role, command) {
  if (config.PUBLIC_COMMANDS.includes(command)) return true;
  if (config.MOD_COMMANDS.includes(command) && (role === 'ADMIN' || role === 'MODERATOR')) return true;
  if (config.GROUP_COMMANDS.includes(command) && role !== 'GUEST') return true;
  if (config.ADMIN_COMMANDS.includes(command) && role === 'ADMIN') return true;
  if (config.MODE_COMMANDS.includes(command) && role === 'ADMIN') return true;
  return false;
}

module.exports = { getRole, canUseCommand };
