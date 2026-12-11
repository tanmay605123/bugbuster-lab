import crypto from 'node:crypto';
import express from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';
import { runWebsiteScan } from '../checks/index.js';
import { consumeCheckQuota, getQuotaStatus } from '../utils/quota.js';
import { getStore } from '../store/index.js';

const router = express.Router();

/**
 * GET /api/quota
 * Returns the caller's remaining daily free checks (out of 3/day).
 */
router.get('/quota', optionalAuth, async (req, res) => {
  try {
    const quota = await getQuotaStatus(req);
    return res.json(quota);
  } catch (err) {
    console.error('Quota error:', err);
    return res.status(500).json({ error: 'Could not fetch quota status.' });
  }
});

/**
 * POST /api/scan
 * Accepts { domain }, validates the domain, enforces the 3 checks/day free quota,
 * executes live real-time checks, persists the report, and returns the report + updated quota.
 */
router.post('/scan', optionalAuth, async (req, res) => {
  try {
    const check = normalizeAndValidateDomain(req.body?.domain);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const currentQuota = await getQuotaStatus(req);
    if (currentQuota.remainingToday <= 0) {
      return res.status(429).json({
        error:
          'You have used all 3 free website checks for today. Upgrade to Pro for 100 checks/day, or come back tomorrow.',
        code: 'QUOTA_EXCEEDED',
        quota: currentQuota,
      });
    }

    let scanResult;
    try {
      scanResult = await runWebsiteScan(check.domain);
    } catch (scanErr) {
      return res.status(422).json({
        error:
          scanErr?.message || `Could not reach ${check.domain}. Check the domain name and try again.`,
      });
    }

    const shareToken = crypto.randomBytes(8).toString('hex');
    const store = await getStore();
    const saved = await store.saveReport(
      { userId: req.user?.id || null, shareToken, scanResult },
      req.supabaseAuth
    );

    const quota = await consumeCheckQuota(req);

    return res.json({
      reportId: saved.reportId,
      shareToken: saved.shareToken,
      quota,
      ...scanResult,
    });
  } catch (err) {
    console.error('Scan error:', err);
    return res.status(500).json({ error: 'Failed to scan website. Please try again.' });
  }
});

/**
 * POST /api/compare
 * Accepts { domains: string[] } (2 to 5 domains), enforces daily quota,
 * and returns real-time side-by-side scan summaries for comparison charts.
 */
router.post('/compare', optionalAuth, async (req, res) => {
  try {
    const rawDomains = req.body?.domains;
    if (!Array.isArray(rawDomains) || rawDomains.length < 2 || rawDomains.length > 5) {
      return res.status(400).json({ error: 'Please provide between 2 and 5 websites to compare.' });
    }

    const validated = [];
    for (let i = 0; i < rawDomains.length; i += 1) {
      const check = normalizeAndValidateDomain(rawDomains[i]);
      if (!check.valid) {
        return res.status(400).json({
          error: `Site ${i + 1}: ${check.error}`,
          index: i,
        });
      }
      validated.push(check.domain);
    }

    const currentQuota = await getQuotaStatus(req);
    if (currentQuota.remainingToday <= 0) {
      return res.status(429).json({
        error:
          'You have used all 3 free website checks for today. Upgrade to Pro for 100 checks/day, or come back tomorrow.',
        code: 'QUOTA_EXCEEDED',
        quota: currentQuota,
      });
    }

    const settled = await Promise.allSettled(validated.map((domain) => runWebsiteScan(domain)));
    const failedIdx = settled.findIndex((r) => r.status === 'rejected');
    if (failedIdx !== -1) {
      return res.status(422).json({
        error: `Site ${failedIdx + 1} (${validated[failedIdx]}): ${settled[failedIdx].reason?.message || 'Could not reach site.'}`,
        index: failedIdx,
      });
    }

    const quota = await consumeCheckQuota(req);

    return res.json({
      isSample: false,
      quota,
      results: settled.map((r) => r.value),
    });
  } catch (err) {
    console.error('Compare error:', err);
    return res.status(500).json({ error: 'Could not compare websites. Please try again.' });
  }
});

/**
 * GET /api/reports/:idOrToken
 * Retrieves a saved report by numeric ID or shareToken.
 */
router.get('/reports/:idOrToken', async (req, res) => {
  try {
    const store = await getStore();
    const report = await store.getReportByIdOrToken(req.params.idOrToken);
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }
    return res.json(report);
  } catch (err) {
    console.error('Get report error:', err);
    return res.status(500).json({ error: 'Could not fetch report.' });
  }
});

export default router;
