/**
 * Domain validation and normalization helper.
 * Accepts bare domains ("example.com") or URLs ("https://example.com/path")
 * and returns a clean, lowercase hostname or a human-readable validation error.
 */
export function normalizeAndValidateDomain(rawInput) {
  if (typeof rawInput !== 'string') {
    return { valid: false, error: 'Please enter a website address.' };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a website address (for example, example.com).' };
  }

  if (/\s/.test(trimmed)) {
    return { valid: false, error: 'Website addresses cannot contain spaces.' };
  }

  // Strip protocol if provided so URL parsing works consistently
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return { valid: false, error: 'That does not look like a valid web address. Try something like example.com.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');

  // Reject localhost, raw IPv4, or single-label hostnames
  if (
    !hostname ||
    hostname === 'localhost' ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
    !hostname.includes('.')
  ) {
    return {
      valid: false,
      error: 'Enter a public domain name with an extension, like example.com or mysite.org.',
    };
  }

  // Validate each DNS label (1-63 chars, alphanumeric + internal hyphens) and TLD (>= 2 alpha chars)
  const labels = hostname.split('.');
  const tld = labels[labels.length - 1];
  const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

  if (!labels.every((label) => validLabel.test(label)) || !/^[a-z]{2,24}$/.test(tld)) {
    return {
      valid: false,
      error: 'Please check the domain spelling — only letters, numbers, dots, and hyphens are allowed.',
    };
  }

  return { valid: true, domain: hostname };
}
