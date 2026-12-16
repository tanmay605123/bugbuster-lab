import express from 'express';

const router = express.Router();

/**
 * GET /api/app/version
 * Returns the latest mobile app release metadata for in-app update prompts.
 */
router.get('/version', (_req, res) => {
  const latestVersion = (process.env.MOBILE_LATEST_VERSION || '2.0.0').trim();
  const latestVersionCode = Number(process.env.MOBILE_LATEST_VERSION_CODE || 2);
  const minVersionCode = Number(process.env.MOBILE_MIN_VERSION_CODE || 2);
  const liveWebUrl = (process.env.APP_BASE_URL || 'https://bugbuster-lab.vercel.app').replace(/\/$/, '');
  const apkDownloadUrl = (
    process.env.MOBILE_APK_URL || `${liveWebUrl}/downloads/BugBuster-Lab-latest.apk`
  ).trim();
  const forceUpdate = process.env.MOBILE_FORCE_UPDATE === 'false' ? false : true;

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  return res.json({
    latestVersion,
    latestVersionCode,
    minVersionCode,
    liveWebUrl,
    apkDownloadUrl,
    forceUpdate,
    releaseNotes: [
      'New 2-in-1 Mode Switch: Website Tester + GitHub Doctor',
      'AI Profile README & Per-Repo Fix Studio',
      'GitHub OAuth Deep Scan & One-Click Safe Pull Requests',
      'Core Web Vitals, WCAG 2.2, Fix Pack & Bulk CSV Scans',
    ],
  });
});

export default router;
