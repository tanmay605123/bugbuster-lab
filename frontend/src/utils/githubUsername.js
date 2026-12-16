export const GITHUB_USERNAME_REGEX = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/;

/**
 * Extracts and validates a GitHub username from a handle ("torvalds", "@torvalds")
 * or a profile URL ("https://github.com/torvalds").
 */
export function validateGitHubInput(rawInput) {
  if (typeof rawInput !== 'string') {
    return { valid: false, error: 'Please enter a GitHub username or profile URL.' };
  }

  let candidate = rawInput.trim();
  if (!candidate) {
    return {
      valid: false,
      error: 'Please enter a GitHub username or profile URL (for example, torvalds).',
    };
  }

  if (/\s/.test(candidate)) {
    return { valid: false, error: 'GitHub usernames cannot contain spaces.' };
  }

  if (/^(?:https?:\/\/)?(?:www\.)?github\.com\//i.test(candidate)) {
    const withProto = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    try {
      const parsed = new URL(withProto);
      const hostname = parsed.hostname.toLowerCase();
      if (hostname !== 'github.com' && hostname !== 'www.github.com') {
        return { valid: false, error: 'Please enter a valid github.com profile URL.' };
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length === 0) {
        return { valid: false, error: 'The GitHub URL is missing a username (github.com/username).' };
      }
      candidate = segments[0];
    } catch {
      return { valid: false, error: 'That GitHub URL could not be parsed.' };
    }
  } else if (/^https?:\/\//i.test(candidate)) {
    return { valid: false, error: 'Please enter a github.com profile URL or a plain GitHub username.' };
  }

  if (candidate.startsWith('@')) {
    candidate = candidate.slice(1);
  }

  const normalized = candidate.toLowerCase();
  if (!GITHUB_USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      error:
        'Invalid GitHub username. Use 1–39 letters, numbers, or single hyphens (cannot start or end with a hyphen).',
    };
  }

  return { valid: true, username: normalized };
}
