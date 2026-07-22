const config = require('./config');

const callTimestamps = new Map(); // { key: [timestamp1, timestamp2, ...] }
const cooldowns = new Map(); // { groupId: expiryTime }

function getCount(key, windowMs) {
  const now = Date.now();
  const timestamps = callTimestamps.get(key) || [];
  const valid = timestamps.filter(ts => now - ts < windowMs);
  callTimestamps.set(key, valid);
  return valid.length;
}

function recordCall(userId, groupId) {
  const now = Date.now();
  const keys = [
    `user:${userId}:min`, `user:${userId}:hour`,
    `group:${groupId}:min`, `group:${groupId}:hour`,
  ];
  for (const key of keys) {
    const timestamps = callTimestamps.get(key) || [];
    timestamps.push(now);
    callTimestamps.set(key, timestamps);
  }
}

function checkRateLimit(userId, groupId) {
  const limits = config.RATE_LIMITS;

  if (getCount(`user:${userId}:min`, 60000) >= limits.perUserPerMin)
    return { allowed: false, reason: 'user_min' };
  if (getCount(`user:${userId}:hour`, 3600000) >= limits.perUserPerHour)
    return { allowed: false, reason: 'user_hour' };
  if (getCount(`group:${groupId}:min`, 60000) >= limits.perGroupPerMin)
    return { allowed: false, reason: 'group_min' };
  if (getCount(`group:${groupId}:hour`, 3600000) >= limits.perGroupPerHour)
    return { allowed: false, reason: 'group_hour' };

  recordCall(userId, groupId);
  return { allowed: true };
}

function setCooldown(groupId, minutes) {
  const expiryTime = Date.now() + minutes * 60 * 1000;
  cooldowns.set(groupId, expiryTime);
}

function isCoolingDown(groupId) {
  const expiryTime = cooldowns.get(groupId);
  if (!expiryTime) return false;
  if (Date.now() > expiryTime) {
    cooldowns.delete(groupId);
    return false;
  }
  return true;
}

function clearCooldown(groupId) {
  cooldowns.delete(groupId);
}

module.exports = {
  checkRateLimit,
  setCooldown,
  isCoolingDown,
  clearCooldown,
};
