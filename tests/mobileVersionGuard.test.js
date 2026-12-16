import test from 'node:test';
import assert from 'node:assert/strict';
import { isOutdatedMobileClient } from '../backend/src/utils/mobileVersionGuard.js';

test('isOutdatedMobileClient flags v1.0.0 Capacitor requests missing X-App-Version', () => {
  assert.equal(isOutdatedMobileClient({ headers: { origin: 'https://localhost' } }), true);
  assert.equal(isOutdatedMobileClient({ headers: { origin: 'capacitor://localhost' } }), true);
  assert.equal(isOutdatedMobileClient({ headers: { origin: 'ionic://localhost' } }), true);
  assert.equal(
    isOutdatedMobileClient({ headers: { origin: 'https://localhost', 'x-app-version': '1.0.0' } }),
    true
  );
});

test('isOutdatedMobileClient allows v2.0.0+ mobile requests and normal web origins', () => {
  assert.equal(
    isOutdatedMobileClient({ headers: { origin: 'https://localhost', 'x-app-version': '2.0.0' } }),
    false
  );
  assert.equal(
    isOutdatedMobileClient({ headers: { origin: 'capacitor://localhost', 'x-app-version': '2.1.0' } }),
    false
  );
  assert.equal(
    isOutdatedMobileClient({ headers: { origin: 'https://bugbuster-lab.vercel.app' } }),
    false
  );
  assert.equal(
    isOutdatedMobileClient({ headers: { origin: 'http://localhost:5173' } }),
    false
  );
  assert.equal(isOutdatedMobileClient({ headers: {} }), false);
});
