import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';
import { runWebsiteScan } from '../checks/index.js';
import { consumeCheckQuota, getQuotaStatus } from '../utils/quota.js';
import { getStore } from '../store/index.js';
import { isOutdatedMobileClient, OUTDATED_MOBILE_PAYLOAD } from '../utils/mobileVersionGuard.js';

const router = express.Router();

const saveSiteSchema = z.object({
  domain: z.string({ required_error: 'Please enter a website address.' }).trim().min(1).max(255),
  reportToken: z.string().trim().max(64).optional(),
});

/**
 * GET /api/sites
 * Returns the logged-in user's saved sites, recent saved reports, and daily quota.
 */
router.get('/', requireAuth, async (req, res) => {
  if (isOutdatedMobileClient(req)) {
    return res.status(426).json(OUTDATED_MOBILE_PAYLOAD);
  }
  try {
    const store = await getStore();
    const [{ sites, reports }, quota] = await Promise.all([
      store.getSitesAndReports(req.user.id, req.supabaseAuth),
      getQuotaStatus(req),
    ]);

    return res.json({ sites, reports, quota });
  } catch (err) {
    console.error('Get sites error:', err);
    return res.status(500).json({ error: 'Could not load saved sites.' });
  }
});

/**
 * POST /api/sites
 * Saves a domain to the logged-in user's monitored sites list.
 * If `reportToken` matches a recent report for the same domain, saves without re-scanning;
 * otherwise runs a live scan and consumes 1 daily check.
 */
router.post('/', requireAuth, async (req, res) => {
  if (isOutdatedMobileClient(req)) {
    return res.status(426).json(OUTDATED_MOBILE_PAYLOAD);
  }
  try {
    const parsed = saveSiteSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid website address.' });
    }
    const check = normalizeAndValidateDomain(parsed.data.domain);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const store = await getStore();
    const reportToken = parsed.data.reportToken || '';
    const existingReport = reportToken
      ? await store.getReportForDomainToken(reportToken, check.domain)
      : null;

    let overallScore;
    let uptimeStatus = 'up';
    let quota;

    if (existingReport) {
      overallScore = existingReport.overall_score;
      await store.attachReportToUser(existingReport.id, req.user.id);
      quota = await getQuotaStatus(req);
    } else {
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
          error: scanErr?.message || `Could not reach ${check.domain}.`,
        });
      }

      overallScore = scanResult.overallScore;
      uptimeStatus = scanResult.httpStatus >= 500 ? 'down' : 'up';
      const shareToken = crypto.randomBytes(8).toString('hex');

      await store.saveReport({ userId: req.user.id, shareToken, scanResult }, req.supabaseAuth);
      quota = await consumeCheckQuota(req);
    }

    const { created, site } = await store.upsertSavedSite(
      { userId: req.user.id, domain: check.domain, overallScore, uptimeStatus },
      req.supabaseAuth
    );

    return res.status(created ? 201 : 200).json({ ...site, quota });
  } catch (err) {
    console.error('Save site error:', err);
    return res.status(500).json({ error: 'Could not save site.' });
  }
});

/**
 * POST /api/sites/:id/retest
 * Runs a fresh live scan for a saved site, stores a new report, and updates site score history.
 */
router.post('/:id/retest', requireAuth, async (req, res) => {
  if (isOutdatedMobileClient(req)) {
    return res.status(426).json(OUTDATED_MOBILE_PAYLOAD);
  }
  try {
    const store = await getStore();
    const site = await store.getSavedSiteById(req.params.id, req.user.id, req.supabaseAuth);

    if (!site) {
      return res.status(404).json({ error: 'Saved site not found.' });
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
      scanResult = await runWebsiteScan(site.domain);
    } catch (scanErr) {
      return res.status(422).json({
        error: scanErr?.message || `Could not reach ${site.domain}.`,
      });
    }

    const uptimeStatus = scanResult.httpStatus >= 500 ? 'down' : 'up';
    const shareToken = crypto.randomBytes(8).toString('hex');

    const savedReport = await store.saveReport(
      { userId: req.user.id, shareToken, scanResult },
      req.supabaseAuth
    );

    const history = await store.updateSavedSiteAfterRetest(
      {
        siteId: site.id,
        userId: req.user.id,
        currentHistory: site.scoreHistory,
        overallScore: scanResult.overallScore,
        uptimeStatus,
      },
      req.supabaseAuth
    );

    const quota = await consumeCheckQuota(req);

    return res.json({
      quota,
      site: {
        id: site.id,
        domain: site.domain,
        latestScore: scanResult.overallScore,
        uptimeStatus,
        scoreHistory: history,
      },
      report: {
        reportId: savedReport.reportId,
        shareToken: savedReport.shareToken,
        quota,
        ...scanResult,
      },
    });
  } catch (err) {
    console.error('Retest site error:', err);
    return res.status(500).json({ error: 'Could not re-test site.' });
  }
});

/**
 * DELETE /api/sites/:id
 * Removes a saved site from the user's account.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const store = await getStore();
    const deleted = await store.deleteSavedSite(req.params.id, req.user.id, req.supabaseAuth);
    if (!deleted) {
      return res.status(404).json({ error: 'Saved site not found.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Delete site error:', err);
    return res.status(500).json({ error: 'Could not remove site.' });
  }
});

export default router;
