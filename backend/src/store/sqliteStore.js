import bcrypt from 'bcrypt';
import db from '../db.js';
import { signToken } from '../middleware/auth.js';

export const sqliteStore = {
  async signupUser({ name, email, password }) {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      const err = new Error('An account with this email already exists.');
      err.status = 409;
      err.field = 'email';
      throw err;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO users (name, email, password_hash, provider) VALUES (?, ?, ?, ?)')
      .run(name, email, passwordHash, 'local');

    const user = {
      id: result.lastInsertRowid,
      name,
      email,
      provider: 'local',
    };

    const token = signToken(user);
    return { token, user };
  },

  async loginUser({ email, password }) {
    const row = db
      .prepare('SELECT id, name, email, password_hash, provider FROM users WHERE email = ?')
      .get(email);

    if (!row || !row.password_hash) {
      const err = new Error('Incorrect email or password.');
      err.status = 401;
      throw err;
    }

    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) {
      const err = new Error('Incorrect email or password.');
      err.status = 401;
      throw err;
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      provider: row.provider,
    };

    const token = signToken(user);
    return { token, user };
  },

  async getUserProfile(userId) {
    return (
      db
        .prepare('SELECT id, name, email, provider, created_at FROM users WHERE id = ?')
        .get(userId) || null
    );
  },

  async saveReport({ userId, shareToken, scanResult }) {
    const insertResult = db
      .prepare(
        `INSERT INTO reports (user_id, share_token, domain, overall_score, category_scores, issues, metrics, is_sample)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        userId || null,
        shareToken,
        scanResult.domain,
        scanResult.overallScore,
        JSON.stringify(scanResult.categoryScores),
        JSON.stringify(scanResult.issues),
        JSON.stringify(scanResult.metrics)
      );

    return { reportId: insertResult.lastInsertRowid, shareToken };
  },

  async getReportByIdOrToken(idOrToken) {
    const isNumeric = /^\d+$/.test(idOrToken);
    const row = isNumeric
      ? db.prepare('SELECT * FROM reports WHERE id = ?').get(Number(idOrToken))
      : db.prepare('SELECT * FROM reports WHERE share_token = ?').get(idOrToken);

    if (!row) return null;

    return {
      reportId: row.id,
      shareToken: row.share_token,
      domain: row.domain,
      isSample: Boolean(row.is_sample),
      testedAt: row.created_at,
      overallScore: row.overall_score,
      categoryScores: JSON.parse(row.category_scores),
      issues: JSON.parse(row.issues),
      metrics: JSON.parse(row.metrics),
    };
  },

  async getReportForDomainToken(reportToken, domain) {
    return (
      db
        .prepare('SELECT id, domain, overall_score FROM reports WHERE share_token = ? AND domain = ?')
        .get(reportToken, domain) || null
    );
  },

  async attachReportToUser(reportId, userId) {
    db.prepare('UPDATE reports SET user_id = COALESCE(user_id, ?) WHERE id = ?').run(userId, reportId);
  },

  async getSitesAndReports(userId) {
    const sitesRows = db
      .prepare(
        'SELECT id, domain, latest_score, uptime_status, score_history, last_tested_at FROM saved_sites WHERE user_id = ? ORDER BY last_tested_at DESC'
      )
      .all(userId);

    const reportsRows = db
      .prepare(
        'SELECT id, share_token, domain, overall_score, category_scores, is_sample, created_at FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
      )
      .all(userId);

    const sites = sitesRows.map((row) => ({
      id: row.id,
      domain: row.domain,
      latestScore: row.latest_score,
      uptimeStatus: row.uptime_status,
      scoreHistory: JSON.parse(row.score_history || '[]'),
      lastTestedAt: row.last_tested_at,
    }));

    const reports = reportsRows.map((row) => ({
      reportId: row.id,
      shareToken: row.share_token,
      domain: row.domain,
      overallScore: row.overall_score,
      categoryScores: JSON.parse(row.category_scores),
      isSample: Boolean(row.is_sample),
      createdAt: row.created_at,
    }));

    return { sites, reports };
  },

  async getSavedSiteById(siteId, userId) {
    const row = db
      .prepare('SELECT * FROM saved_sites WHERE id = ? AND user_id = ?')
      .get(Number(siteId), userId);
    if (!row) return null;
    return {
      id: row.id,
      domain: row.domain,
      latestScore: row.latest_score,
      uptimeStatus: row.uptime_status,
      scoreHistory: JSON.parse(row.score_history || '[]'),
    };
  },

  async upsertSavedSite({ userId, domain, overallScore, uptimeStatus }) {
    const existing = db
      .prepare('SELECT id, score_history FROM saved_sites WHERE user_id = ? AND domain = ?')
      .get(userId, domain);

    if (existing) {
      const history = JSON.parse(existing.score_history || '[]');
      const updatedHistory = [...history, overallScore].slice(-8);
      db.prepare(
        `UPDATE saved_sites SET latest_score = ?, uptime_status = ?, score_history = ?, last_tested_at = datetime('now') WHERE id = ?`
      ).run(overallScore, uptimeStatus, JSON.stringify(updatedHistory), existing.id);

      return {
        created: false,
        site: {
          id: existing.id,
          domain,
          latestScore: overallScore,
          uptimeStatus,
          scoreHistory: updatedHistory,
        },
      };
    }

    const history = [overallScore];
    const insert = db
      .prepare(
        `INSERT INTO saved_sites (user_id, domain, latest_score, uptime_status, score_history)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(userId, domain, overallScore, uptimeStatus, JSON.stringify(history));

    return {
      created: true,
      site: {
        id: insert.lastInsertRowid,
        domain,
        latestScore: overallScore,
        uptimeStatus,
        scoreHistory: history,
      },
    };
  },

  async updateSavedSiteAfterRetest({ siteId, userId, currentHistory, overallScore, uptimeStatus }) {
    const updatedHistory = [...(currentHistory || []), overallScore].slice(-8);
    db.prepare(
      `UPDATE saved_sites SET latest_score = ?, uptime_status = ?, score_history = ?, last_tested_at = datetime('now') WHERE id = ? AND user_id = ?`
    ).run(overallScore, uptimeStatus, JSON.stringify(updatedHistory), Number(siteId), userId);

    return updatedHistory;
  },

  async deleteSavedSite(siteId, userId) {
    const result = db
      .prepare('DELETE FROM saved_sites WHERE id = ? AND user_id = ?')
      .run(Number(siteId), userId);
    return result.changes > 0;
  },

  async getQuotaUsedToday(subjectKey, today) {
    const row = db
      .prepare('SELECT checks_used FROM daily_usage WHERE subject_key = ? AND usage_date = ?')
      .get(subjectKey, today);
    return row ? row.checks_used : 0;
  },

  async consumeDailyCheck(subjectKey, today) {
    db.prepare(
      `INSERT INTO daily_usage (subject_key, usage_date, checks_used, updated_at)
       VALUES (?, ?, 1, datetime('now'))
       ON CONFLICT(subject_key, usage_date)
       DO UPDATE SET checks_used = checks_used + 1, updated_at = datetime('now')`
    ).run(subjectKey, today);

    return this.getQuotaUsedToday(subjectKey, today);
  },
};
