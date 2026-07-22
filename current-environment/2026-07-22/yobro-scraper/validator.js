const fs = require('fs');

const VALID_PRICES = [0, 200, 230, 250, 300, 350, 400, 450, 500];

function validateSessions(sessions, previousPath) {
  const errors = [];
  const warnings = [];

  for (const s of sessions) {
    const { venue, label, date, capacity, registered, price } = s;
    const tag = `${label} ${date}`;

    if (capacity > 100 || capacity < 1) {
      errors.push(`${tag}: capacity 異常 (${capacity})`);
    }

    if (registered > capacity * 3) {
      errors.push(`${tag}: 報名人數異常 (${registered}/${capacity})`);
    }

    if (!VALID_PRICES.includes(price)) {
      errors.push(`${tag}: 費用異常 (＄${price})`);
    }

    if (registered > capacity) {
      warnings.push(`${tag}: 超額報名 (${registered}/${capacity})`);
    }

    if (registered === 0) {
      warnings.push(`${tag}: 無人報名`);
    }
  }

  try {
    const raw = fs.readFileSync(previousPath, 'utf8');
    const previous = JSON.parse(raw);
    const prev = previous.length;
    const curr = sessions.length;
    const diff = prev - curr;

    if (diff >= 3) {
      errors.push(`場次數量驟降 (${prev} → ${curr})`);
    } else if (diff >= 1) {
      warnings.push(`場次數量減少 (${prev} → ${curr})`);
    }
  } catch (_) {}

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

module.exports = { validateSessions };
