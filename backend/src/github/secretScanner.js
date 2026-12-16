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

const SECRET_PATTERNS = [
  {
    type: 'AWS Access Key ID',
    severity: 'Critical',
    regex: /\b(AKIA[0-9A-Z]{16})\b/g,
  },
  {
    type: 'Google / Firebase API Key',
    severity: 'Critical',
    regex: /\b(AIza[0-9A-Za-z\-_]{35})\b/g,
  },
  {
    type: 'Stripe Live Secret Key',
    severity: 'Critical',
    regex: /\b(sk_live_[0-9a-zA-Z]{16,})\b/g,
  },
  {
    type: 'Stripe Restricted Key',
    severity: 'Critical',
    regex: /\b(rk_live_[0-9a-zA-Z]{16,})\b/g,
  },
  {
    type: 'GitHub Personal Access Token',
    severity: 'Critical',
    regex: /\b(gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/g,
  },
  {
    type: 'Anthropic / OpenAI API Key',
    severity: 'Critical',
    regex: /\b(sk-ant-[A-Za-z0-9\-_]{20,}|sk-(?:proj-)?[A-Za-z0-9\-_]{32,})\b/g,
  },
  {
    type: 'Private Key Block',
    severity: 'Critical',
    regex: /(-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----)/g,
  },
  {
    type: 'Database URI with Credentials',
    severity: 'Critical',
    regex: /\b((?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis):\/\/[^:\s'"`]+:[^@\s'"`]+@[^\s'"`]+)/gi,
  },
  {
    type: 'JSON Web Token (JWT)',
    severity: 'High',
    regex: /\b(eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,})\b/g,
  },
  {
    type: 'Hardcoded Secret Assignment',
    severity: 'High',
    regex: /(?:api[_-]?key|secret[_-]?key|client[_-]?secret|auth[_-]?token|db[_-]?password|password)\s*[:=]\s*['"]([A-Za-z0-9_\-./+=]{14,})['"]/gi,
  },
];

const PLACEHOLDER_HINTS = /example|placeholder|your[_-]|replace[_-]|dummy|sample|test[_-]?key|xxxx|123456/i;

/**
 * Scans a text blob (commit patch, config snippet, or README) for secret patterns.
 * Returns only masked fragments and metadata — never the full matched value.
 */
export function scanTextForSecrets(text, locationLabel = 'unknown') {
  if (!text || typeof text !== 'string') return [];
  const findings = [];
  const seen = new Set();

  for (const pattern of SECRET_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(text)) !== null) {
      const value = match[1] || match[0];
      if (!value || PLACEHOLDER_HINTS.test(value)) continue;
      // Ignore Firebase public web API keys if explicitly marked in example docs only when placeholder
      const masked = maskSecret(value);
      const dedupeKey = `${pattern.type}:${locationLabel}:${masked}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      findings.push({
        type: pattern.type,
        severity: pattern.severity,
        maskedPreview: masked,
        location: locationLabel,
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
