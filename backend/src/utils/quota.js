import db from '../db.js';

export const FREE_DAILY_LIMIT = 3;

function getTodayUtcDate() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function getNextMidnightUtcIso() {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  );
  return next.toISOString();
}

/**
 * Resolves the quota subject key:
 * - Authenticated users are tracked strictly by `user:<id>`
 * - Guests are tracked by `X-Client-Id` header or fallback IP address
 */
export function getSubjectKey(req) {
  if (req.user?.id) {
    return `user:${req.user.id}`;
  }
  const clientId = String(req.headers['x-client-id'] || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);

  if (clientId) {
    return `guest:${clientId}`;
  }

  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = (forwarded || req.ip || 'anonymous').replace(/[^a-zA-Z0-9.:_-]/g, '').slice(0, 64);
  return `ip:${ip}`;
}

export function getQuotaStatusForSubject(subjectKey) {
  const today = getTodayUtcDate();
  const row = db
    .prepare('SELECT checks_used FROM daily_usage WHERE subject_key = ? AND usage_date = ?')
    .get(subjectKey, today);

  const usedToday = row ? row.checks_used : 0;
  const remainingToday = Math.max(0, FREE_DAILY_LIMIT - usedToday);

  return {
    plan: 'free',
    dailyLimit: FREE_DAILY_LIMIT,
    usedToday,
    remainingToday,
    resetAt: getNextMidnightUtcIso(),
  };
}

export function getQuotaStatus(req) {
  return getQuotaStatusForSubject(getSubjectKey(req));
}

export function consumeCheckQuota(req) {
  const subjectKey = getSubjectKey(req);
  const today = getTodayUtcDate();

  db.prepare(
    `INSERT INTO daily_usage (subject_key, usage_date, checks_used, updated_at)
     VALUES (?, ?, 1, datetime('now'))
     ON CONFLICT(subject_key, usage_date)
     DO UPDATE SET checks_used = checks_used + 1, updated_at = datetime('now')`
  ).run(subjectKey, today);

  return getQuotaStatusForSubject(subjectKey);
}
