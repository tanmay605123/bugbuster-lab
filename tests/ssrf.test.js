import test from 'node:test';
import assert from 'node:assert/strict';
import { assertSafePublicUrl, isPrivateOrReservedIp } from '../backend/src/utils/ssrf.js';
import { normalizeAndValidateDomain } from '../backend/src/utils/domain.js';

test('isPrivateOrReservedIp blocks loopback, private, link-local, CGNAT, and IPv6 ULA/loopback', () => {
  const blocked = [
    '127.0.0.1',
    '127.0.1.1',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '::',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:192.168.1.50',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:4700:4700::1111'];
  for (const ip of allowed) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Expected ${ip} to be allowed`);
  }
});

test('assertSafePublicUrl rejects localhost, internal hostnames, raw IPs, and non-http protocols', async () => {
  const unsafe = [
    'http://localhost:3000',
    'https://api.localhost/test',
    'http://service.internal',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data',
    'file:///etc/passwd',
    'ftp://example.com',
    'javascript:alert(1)',
  ];
  for (const url of unsafe) {
    await assert.rejects(() => assertSafePublicUrl(url), /not permitted|Only http|Invalid URL/i);
  }
});

test('normalizeAndValidateDomain normalizes URLs and rejects invalid/private domains', () => {
  assert.deepEqual(normalizeAndValidateDomain('https://Example.COM/path?q=1'), {
    valid: true,
    domain: 'example.com',
  });
  assert.equal(normalizeAndValidateDomain('localhost').valid, false);
  assert.equal(normalizeAndValidateDomain('192.168.1.1').valid, false);
  assert.equal(normalizeAndValidateDomain('bad domain.com').valid, false);
});
