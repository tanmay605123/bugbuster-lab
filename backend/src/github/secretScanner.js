import crypto from 'node:crypto';

/**
 * Masks any secret string so the full value is NEVER stored, logged, or displayed.
 * Example: "AKIAIOSFODNN7EXAMPLE" -> "AKIA****MPLE"
 */
export function maskSecret(raw) {
  if (typeof raw !== 'string') return '****';
  const clean = raw.trim();
  if (clean.length <= 8) return `${clean.slice(0, 2)}****`;
  return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
}

export const RESCUE_STEP_TITLES = [
  'Rotate or revoke the key now',
  'Check usage logs',
  'Remove the secret from the code',
  'Clean the git history',
  'Prevent it from happening again',
  'Verify with a fresh scan',
];

const SECRET_PATTERNS = [
  {
    type: 'AWS Access Key ID',
    provider: 'AWS',
    ruleName: 'aws-access-key-id',
    severity: 'Critical',
    regex: /\b(AKIA[0-9A-Z]{16})\b/g,
  },
  {
    type: 'Google / Firebase API Key',
    provider: 'Google Cloud',
    ruleName: 'gcp-firebase-api-key',
    severity: 'Critical',
    regex: /\b(AIza[0-9A-Za-z\-_]{35})\b/g,
  },
  {
    type: 'Stripe Live Secret Key',
    provider: 'Stripe',
    ruleName: 'stripe-live-secret',
    severity: 'Critical',
    regex: /\b(sk_live_[0-9a-zA-Z]{16,})\b/g,
  },
  {
    type: 'Stripe Restricted Key',
    provider: 'Stripe',
    ruleName: 'stripe-restricted-key',
    severity: 'Critical',
    regex: /\b(rk_live_[0-9a-zA-Z]{16,})\b/g,
  },
  {
    type: 'GitHub Personal Access Token',
    provider: 'GitHub',
    ruleName: 'github-pat-token',
    severity: 'Critical',
    regex: /\b(gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/g,
  },
  {
    type: 'Anthropic API Key',
    provider: 'Anthropic',
    ruleName: 'anthropic-secret-key',
    severity: 'Critical',
    regex: /\b(sk-ant-[A-Za-z0-9\-_]{20,})\b/g,
  },
  {
    type: 'OpenAI API Key',
    provider: 'OpenAI',
    ruleName: 'openai-api-key',
    severity: 'Critical',
    regex: /\b(sk-(?:proj-)?[A-Za-z0-9\-_]{24,})\b/g,
  },
  {
    type: 'Twilio API Key / SID Secret',
    provider: 'Twilio',
    ruleName: 'twilio-api-key',
    severity: 'Critical',
    regex: /\b(SK[0-9a-fA-F]{32})\b/g,
  },
  {
    type: 'SendGrid API Key',
    provider: 'SendGrid',
    ruleName: 'sendgrid-api-key',
    severity: 'Critical',
    regex: /\b(SG\.[A-Za-z0-9\-_]{16,}\.[A-Za-z0-9\-_]{16,})\b/g,
  },
  {
    type: 'Cloudinary URL Secret',
    provider: 'Cloudinary',
    ruleName: 'cloudinary-url',
    severity: 'Critical',
    regex: /\b(cloudinary:\/\/[0-9]+:[A-Za-z0-9\-_]+@[A-Za-z0-9\-_]+)\b/g,
  },
  {
    type: 'Supabase Service Role Key',
    provider: 'Supabase',
    ruleName: 'supabase-service-key',
    severity: 'Critical',
    regex: /\b(sbp_[a-f0-9]{32,}|sb_secret_[A-Za-z0-9_\-]{20,})\b/g,
  },
  {
    type: 'Private Key Block',
    provider: 'Generic',
    ruleName: 'pem-private-key-header',
    severity: 'Critical',
    regex: /(-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----)/g,
  },
  {
    type: 'MongoDB Connection URI',
    provider: 'MongoDB Atlas',
    ruleName: 'mongodb-connection-uri',
    severity: 'Critical',
    regex: /\b(mongodb(?:\+srv)?:\/\/[^:\s'"`]+:[^@\s'"`]+@[^\s'"`]+)/gi,
  },
  {
    type: 'Database URI with Credentials',
    provider: 'Generic',
    ruleName: 'database-uri-credentials',
    severity: 'Critical',
    regex: /\b((?:postgres(?:ql)?|mysql|redis):\/\/[^:\s'"`]+:[^@\s'"`]+@[^\s'"`]+)/gi,
  },
  {
    type: 'JSON Web Token (JWT)',
    provider: 'Generic',
    ruleName: 'jwt-bearer-token',
    severity: 'High',
    regex: /\b(eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,})\b/g,
  },
  {
    type: 'Hardcoded Secret Assignment',
    provider: 'Generic',
    ruleName: 'hardcoded-secret-assignment',
    severity: 'High',
    regex: /(?:api[_-]?key|secret[_-]?key|client[_-]?secret|auth[_-]?token|db[_-]?password|password)\s*[:=]\s*['"]([A-Za-z0-9_\-./+=]{14,})['"]/gi,
  },
];

const PLACEHOLDER_HINTS = /example|placeholder|your[_-]|replace[_-]|dummy|sample|test[_-]?key|xxxx|123456|changeme/i;

function computeLineNumber(text, index) {
  if (typeof index !== 'number' || index <= 0) return 1;
  return text.slice(0, index).split('\n').length;
}

function buildFindingId(locationLabel, ruleName, maskedPreview) {
  return `sec-${crypto
    .createHash('sha256')
    .update(`${locationLabel}:${ruleName}:${maskedPreview}`)
    .digest('hex')
    .slice(0, 12)}`;
}

/**
 * Strips any recognized credential tokens from text before sending to LLMs or external services.
 */
export function stripSecretsFromText(text) {
  if (typeof text !== 'string' || !text) return '';
  let clean = text;
  for (const pattern of SECRET_PATTERNS) {
    pattern.regex.lastIndex = 0;
    clean = clean.replace(pattern.regex, (_full, group1) => maskSecret(group1 || _full));
  }
  return clean;
}

/**
 * Scans a text blob (commit patch, config snippet, or README) for secret patterns.
 * Returns only masked fragments and metadata — never the full matched value.
 */
export function scanTextForSecrets(text, locationLabel = 'unknown', meta = {}) {
  if (!text || typeof text !== 'string') return [];
  const findings = [];
  const seen = new Set();

  const repo = meta.repo || String(locationLabel).split(/[:/]/)[0] || 'unknown';
  const filePath = meta.filePath || String(locationLabel).replace(/^[^:/]+[:/]/, '') || locationLabel;
  const commitDate = meta.commitDate || null;
  const daysPublic = commitDate
    ? Math.max(0, Math.floor((Date.now() - new Date(commitDate).getTime()) / 86400_000))
    : meta.daysPublic ?? 1;

  for (const pattern of SECRET_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(text)) !== null) {
      const value = match[1] || match[0];
      if (!value) continue;
      const looksPlaceholder = PLACEHOLDER_HINTS.test(value);
      const masked = maskSecret(value);
      const dedupeKey = `${pattern.type}:${locationLabel}:${masked}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const severity = looksPlaceholder ? 'Medium' : pattern.severity;
      const confidence = looksPlaceholder ? 'Medium' : 'High';
      const inferredProvider =
        pattern.provider === 'Generic' && /firebase/i.test(locationLabel)
          ? 'Firebase'
          : pattern.provider;

      findings.push({
        id: buildFindingId(locationLabel, pattern.ruleName, masked),
        type: pattern.type,
        provider: inferredProvider,
        ruleName: pattern.ruleName,
        severity,
        confidence,
        maskedPreview: masked,
        location: locationLabel,
        repo,
        filePath,
        lineNumber: computeLineNumber(text, match.index),
        daysPublic,
        commitCount: meta.commitCount || 1,
        repoStars: meta.repoStars || 0,
        status: 'open',
        steps: RESCUE_STEP_TITLES.map((title, idx) => ({
          stepNumber: idx + 1,
          title,
          done: false,
        })),
      });
      if (findings.length >= 20) return findings;
    }
  }

  return findings;
}

/**
 * Checks a repository file tree array (`[{ path, size }]`) for committed secrets,
 * .env files, service accounts, node_modules, build artifacts, and huge files.
 */
export function inspectRepoTreeRisks(treeEntries = []) {
  const secretFiles = [];
  const committedNodeModules = [];
  const committedBuildOutputs = [];
  const hugeFiles = [];

  for (const entry of treeEntries) {
    const p = String(entry.path || '');
    const lower = p.toLowerCase();
    const base = lower.split('/').pop() || '';
    const size = Number(entry.size || 0);

    // .env files (allow .env.example / .env.sample / .env.template)
    if (
      (/^\.env(?:\.|$)/i.test(base) && !/example|sample|template/i.test(base)) ||
      /(?:^|\/)\.env(?:\.local|\.production|\.development|\.staging)?$/i.test(lower)
    ) {
      secretFiles.push({ path: p, reason: 'Committed .env environment file' });
    } else if (
      /(?:service[_-]?account|firebase-adminsdk|google-services-secret).*\.json$/i.test(base) ||
      /\.(pem|p12|pfx|key)$/i.test(base) ||
      base === 'id_rsa' ||
      base === 'id_ed25519' ||
      base === '.npmrc' ||
      base === '.pypirc'
    ) {
      secretFiles.push({ path: p, reason: 'Potential credential/private key file' });
    }

    if (/(?:^|\/)node_modules\//i.test(lower)) {
      if (committedNodeModules.length < 5) committedNodeModules.push(p);
    }

    if (/^(?:dist|build|out|\.next|\.nuxt)\//i.test(lower)) {
      if (committedBuildOutputs.length < 5) committedBuildOutputs.push(p);
    }

    if (size > 5 * 1024 * 1024) {
      hugeFiles.push({ path: p, sizeMb: Number((size / (1024 * 1024)).toFixed(2)) });
    }
  }

  return {
    secretFiles,
    committedNodeModules,
    committedBuildOutputs,
    hugeFiles,
  };
}

/**
 * Guardrail (2.G.1 / 3.S2.6): For public scans of another person's account, strip file paths,
 * line numbers, and masked previews so only repo-level notice + private outreach template remain.
 */
export function redactSecretFindingsForPublicScan(findings = [], isAccountOwner = false) {
  if (!Array.isArray(findings)) return [];
  if (isAccountOwner) return findings;
  return findings.map((f) => ({
    id: f.id,
    repo: f.repo || 'repository',
    severity: f.severity || 'High',
    status: f.status || 'open',
    redactedPublicNotice: true,
    summaryText: `A possible exposed credential was detected in ${f.repo || 'repository'}.`,
  }));
}
