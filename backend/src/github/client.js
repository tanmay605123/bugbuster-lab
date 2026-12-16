import db from '../db.js';

const GITHUB_API_BASE = 'https://api.github.com';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10-minute cache

function getServerToken(tokenOverride) {
  if (tokenOverride && typeof tokenOverride === 'string' && tokenOverride.trim()) {
    return tokenOverride.trim();
  }
  const envTok = (process.env.GITHUB_TOKEN || '').trim();
  if (!envTok || envTok.includes('replace_with')) return '';
  return envTok;
}

function buildCacheKey(url, token) {
  // Never store tokens in cache keys — differentiate authenticated private scope vs public
  const scope = token ? 'auth' : 'pub';
  return `${scope}:${url}`;
}

export class GitHubApiError extends Error {
  constructor(message, { status = 500, code = 'GITHUB_ERROR', retryAfterSeconds = null, suggestions = [] } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.suggestions = suggestions;
  }
}

/**
 * Fetches from GitHub REST API with 10-minute SQLite caching and ETag conditional requests.
 * Never exposes tokens to callers or logs.
 */
export async function githubFetchJson(pathOrUrl, { tokenOverride = '', skipCache = false, timeoutMs = 6500 } = {}) {
  const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl}`;
  const token = getServerToken(tokenOverride);
  const cacheKey = buildCacheKey(url, token);
  const now = Date.now();

  let cached = null;
  if (!skipCache) {
    try {
      cached = db
        .prepare('SELECT etag, payload, status_code, expires_at FROM github_cache WHERE cache_key = ?')
        .get(cacheKey);
      if (cached && cached.expires_at > now) {
        return { data: JSON.parse(cached.payload), fromCache: true, status: cached.status_code };
      }
    } catch {
      cached = null;
    }
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'BugBusterLab-GitHubDoctor/1.0',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(url, { headers, signal: controller.signal });
  } catch (err) {
    clearTimeout(timer);
    if (cached?.payload) {
      return { data: JSON.parse(cached.payload), fromCache: true, stale: true, status: cached.status_code };
    }
    throw new GitHubApiError(
      err?.name === 'AbortError'
        ? 'GitHub API timed out. Please retry in a few seconds.'
        : 'Could not reach GitHub API due to a network error.',
      { status: 503, code: 'NETWORK_ERROR' }
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 304 && cached?.payload) {
    try {
      db.prepare('UPDATE github_cache SET cached_at = ?, expires_at = ? WHERE cache_key = ?').run(
        now,
        now + CACHE_TTL_MS,
        cacheKey
      );
    } catch {
      // Ignore cache refresh write error
    }
    return { data: JSON.parse(cached.payload), fromCache: true, status: cached.status_code };
  }

  if (res.status === 404) {
    throw new GitHubApiError('GitHub account or resource not found.', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }

  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    const resetEpoch = Number(res.headers.get('x-ratelimit-reset') || 0);
    const retryHeader = Number(res.headers.get('retry-after') || 0);
    const isRateLimit = remaining === '0' || res.status === 429 || retryHeader > 0;

    if (isRateLimit) {
      const waitSec =
        retryHeader > 0
          ? retryHeader
          : resetEpoch > 0
            ? Math.max(15, resetEpoch - Math.floor(now / 1000))
            : 60;
      const mins = Math.ceil(waitSec / 60);
      throw new GitHubApiError(
        `GitHub API rate limit reached. Please retry in ~${mins} minute${mins === 1 ? '' : 's'} (or connect GitHub OAuth / configure GITHUB_TOKEN for 5,000 req/hr).`,
        {
          status: 429,
          code: 'RATE_LIMITED',
          retryAfterSeconds: waitSec,
        }
      );
    }

    throw new GitHubApiError(
      'Access to this GitHub resource is restricted or the account may be suspended/private.',
      { status: 403, code: 'FORBIDDEN' }
    );
  }

  if (!res.ok) {
    throw new GitHubApiError(`GitHub API responded with status ${res.status}.`, {
      status: res.status,
      code: 'GITHUB_HTTP_ERROR',
    });
  }

  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  if (!skipCache) {
    const etag = res.headers.get('etag') || null;
    try {
      db.prepare(
        `INSERT INTO github_cache (cache_key, etag, payload, status_code, cached_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           etag = excluded.etag,
           payload = excluded.payload,
           status_code = excluded.status_code,
           cached_at = excluded.cached_at,
           expires_at = excluded.expires_at`
      ).run(cacheKey, etag, JSON.stringify(data), res.status, now, now + CACHE_TTL_MS);
    } catch {
      // Non-fatal cache write failure
    }
  }

  return { data, fromCache: false, status: res.status };
}

/**
 * Fetches raw file text (e.g. README.md, package.json, requirements.txt) via GitHub Contents API
 * with base64 decoding.
 */
export async function githubFetchFileText(owner, repo, filePath, opts = {}) {
  try {
    const res = await githubFetchJson(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath.split('/').map(encodeURIComponent).join('/')}`,
      opts
    );
    if (res.data?.content && res.data?.encoding === 'base64') {
      return {
        text: Buffer.from(res.data.content, 'base64').toString('utf8'),
        sha: res.data.sha,
        size: res.data.size,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Queries GitHub GraphQL API when a token is available to retrieve pinned repos,
 * 90-day contribution calendar, user status, social accounts, and verified commit ratio.
 */
export async function githubFetchGraphQL(query, variables = {}, { tokenOverride = '', timeoutMs = 6500 } = {}) {
  const token = getServerToken(tokenOverride);
  if (!token) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${GITHUB_API_BASE}/graphql`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'BugBusterLab-GitHubDoctor/1.0',
      },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json.errors && !json.data) return null;
    return json.data || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function hasGitHubTokenConfigured(tokenOverride = '') {
  return Boolean(getServerToken(tokenOverride));
}
