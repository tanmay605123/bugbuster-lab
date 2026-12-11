import { getStore } from '../store/index.js';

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

function buildQuotaPayload(usedToday) {
  const safeUsed = Math.max(0, Number(usedToday) || 0);
  return {
    plan: 'free',
    dailyLimit: FREE_DAILY_LIMIT,
    usedToday: safeUsed,
    remainingToday: Math.max(0, FREE_DAILY_LIMIT - safeUsed),
    resetAt: getNextMidnightUtcIso(),
  };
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

export async function getQuotaStatusForSubject(subjectKey) {
  const today = getTodayUtcDate();
  const store = await getStore();
  const usedToday = await store.getQuotaUsedToday(subjectKey, today);
  return buildQuotaPayload(usedToday);
}

export async function getQuotaStatus(req) {
  return getQuotaStatusForSubject(getSubjectKey(req));
}

export async function consumeCheckQuota(req) {
  const subjectKey = getSubjectKey(req);
  const today = getTodayUtcDate();
  const store = await getStore();
  const usedToday = await store.consumeDailyCheck(subjectKey, today);
  return buildQuotaPayload(usedToday);
}
