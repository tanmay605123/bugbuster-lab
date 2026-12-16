const LEGACY_CAPACITOR_ORIGINS = new Set([
  'https://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]);

export const OUTDATED_MOBILE_PAYLOAD = {
  code: 'APP_UPDATE_REQUIRED',
  latestVersion: '2.0.0',
  apkDownloadUrl: 'https://bugbuster-lab.vercel.app/downloads/BugBuster-Lab-latest.apk',
  error:
    'Update Required: You are using BugBuster Lab v1.0.0. Please download and install v2.0.0 at https://bugbuster-lab.vercel.app/downloads/BugBuster-Lab-latest.apk to continue scanning and unlock GitHub Doctor.',
};

/**
 * Detects requests coming from the older v1.0.0 installed Capacitor APK/iOS build
 * (which sends a Capacitor origin like https://localhost or capacitor://localhost
 * without an X-App-Version >= 2.0.0 header).
 */
export function isOutdatedMobileClient(req) {
  const origin = String(req?.headers?.origin || '').trim().toLowerCase();
  if (!LEGACY_CAPACITOR_ORIGINS.has(origin)) {
    return false;
  }
  const rawVer = String(req?.headers?.['x-app-version'] || '').trim();
  if (!rawVer) return true;
  const major = parseInt(rawVer.split('.')[0], 10);
  return Number.isNaN(major) || major < 2;
}
