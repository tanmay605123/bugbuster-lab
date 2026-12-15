import dns from 'node:dns/promises';
import net from 'node:net';

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr4(ipInt, baseStr, prefix) {
  const baseInt = ipv4ToInt(baseStr);
  if (baseInt === null) return false;
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Checks if an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * carrier-grade NAT, multicast, or other reserved non-public ranges.
 */
export function isPrivateOrReservedIp(ip) {
  if (!ip || typeof ip !== 'string') return true;
  const clean = ip.trim().toLowerCase().split('%')[0];

  if (net.isIPv4(clean)) {
    const n = ipv4ToInt(clean);
    if (n === null) return true;
    return (
      inCidr4(n, '0.0.0.0', 8) ||
      inCidr4(n, '10.0.0.0', 8) ||
      inCidr4(n, '100.64.0.0', 10) ||
      inCidr4(n, '127.0.0.0', 8) ||
      inCidr4(n, '169.254.0.0', 16) ||
      inCidr4(n, '172.16.0.0', 12) ||
      inCidr4(n, '192.0.0.0', 24) ||
      inCidr4(n, '192.0.2.0', 24) ||
      inCidr4(n, '192.168.0.0', 16) ||
      inCidr4(n, '198.18.0.0', 15) ||
      inCidr4(n, '198.51.100.0', 24) ||
      inCidr4(n, '203.0.113.0', 24) ||
      inCidr4(n, '224.0.0.0', 4) ||
      inCidr4(n, '240.0.0.0', 4)
    );
  }

  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIPv4(mapped)) {
        return isPrivateOrReservedIp(mapped);
      }
      return true;
    }
    const firstHex = parseInt(clean.split(':')[0] || '0', 16);
    if ((firstHex & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((firstHex & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((firstHex & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }

  return true;
}

/**
 * Validates that a URL uses http/https, targets a public hostname (not localhost or IP),
 * and resolves in DNS exclusively to public non-reserved IP addresses (SSRF protection).
 */
export async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL target.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    net.isIP(hostname) !== 0
  ) {
    throw new Error('Scanning localhost, internal hostnames, or raw IP addresses is not permitted.');
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error(`DNS lookup failed for ${hostname}.`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`No public DNS records found for ${hostname}.`);
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Blocked non-public IP address for ${hostname}.`);
    }
  }

  return parsed.toString();
}
