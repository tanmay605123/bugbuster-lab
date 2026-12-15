import {
  getSupabaseAdminClient,
  getSupabaseAnonClient,
  getSupabaseUserClient,
} from '../supabase.js';

export const supabaseStore = {
  async signupUser({ name, email, password }) {
    const admin = getSupabaseAdminClient();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });

    if (createErr) {
      const isDuplicate = /already.*registered|exists/i.test(createErr.message);
      const err = new Error(
        isDuplicate ? 'An account with this email already exists.' : createErr.message
      );
      err.status = isDuplicate ? 409 : 400;
      if (isDuplicate) err.field = 'email';
      throw err;
    }

    const userId = created.user.id;
    const { error: profileErr } = await admin
      .from('profiles')
      .upsert({ id: userId, name, email }, { onConflict: 'id' });
    if (profileErr) throw profileErr;

    const anon = getSupabaseAnonClient();
    const { data: sessionData, error: signInErr } = await anon.auth.signInWithPassword({
      email,
      password,
    });
    if (signInErr || !sessionData?.session?.access_token) {
      throw new Error(signInErr?.message || 'Account created, please log in.');
    }

    return {
      token: sessionData.session.access_token,
      user: {
        id: userId,
        name,
        email,
        provider: 'supabase',
      },
    };
  },

  async loginUser({ email, password }) {
    const anon = getSupabaseAnonClient();
    const { data, error } = await anon.auth.signInWithPassword({ email, password });

    if (error || !data?.session?.access_token || !data?.user) {
      const err = new Error('Incorrect email or password.');
      err.status = 401;
      throw err;
    }

    const admin = getSupabaseAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('name, email')
      .eq('id', data.user.id)
      .maybeSingle();

    return {
      token: data.session.access_token,
      user: {
        id: data.user.id,
        name: profile?.name || data.user.user_metadata?.name || email.split('@')[0],
        email: profile?.email || data.user.email,
        provider: 'supabase',
      },
    };
  },

  async syncOAuthProfile({ id, name, email }) {
    const admin = getSupabaseAdminClient();
    const { error } = await admin
      .from('profiles')
      .upsert({ id, name, email }, { onConflict: 'id' });
    if (error) throw error;
    return { id, name, email, provider: 'google' };
  },

  async getUserProfile(userId, authCtx) {
    const client = authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();
    const { data: profile } = await client
      .from('profiles')
      .select('id, name, email, created_at')
      .eq('id', userId)
      .maybeSingle();

    if (profile) {
      return { ...profile, provider: 'supabase' };
    }
    return null;
  },

  async saveReport({ userId, shareToken, scanResult }, authCtx) {
    const client = userId && authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();
    const { data, error } = await client
      .from('reports')
      .insert({
        user_id: userId || null,
        share_token: shareToken,
        domain: scanResult.domain,
        overall_score: scanResult.overallScore,
        category_scores: scanResult.categoryScores,
        issues: scanResult.issues,
        metrics: scanResult.metrics,
      })
      .select('id, share_token')
      .single();

    if (error) throw error;
    return { reportId: data.id, shareToken: data.share_token };
  },

  async getReportByIdOrToken(idOrToken) {
    const admin = getSupabaseAdminClient();
    const isNumeric = /^\d+$/.test(idOrToken);
    const query = admin.from('reports').select('*');
    const { data: row, error } = isNumeric
      ? await query.eq('id', Number(idOrToken)).maybeSingle()
      : await query.eq('share_token', idOrToken).maybeSingle();

    if (error) throw error;
    if (!row) return null;

    return {
      reportId: row.id,
      shareToken: row.share_token,
      domain: row.domain,
      isSample: false,
      testedAt: row.created_at,
      overallScore: row.overall_score,
      categoryScores: row.category_scores,
      issues: row.issues,
      metrics: row.metrics,
    };
  },

  async getReportForDomainToken(reportToken, domain) {
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin
      .from('reports')
      .select('id, domain, overall_score')
      .eq('share_token', reportToken)
      .eq('domain', domain)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  },

  async attachReportToUser(reportId, userId) {
    const admin = getSupabaseAdminClient();
    await admin
      .from('reports')
      .update({ user_id: userId })
      .eq('id', reportId)
      .is('user_id', null);
  },

  async getSitesAndReports(userId, authCtx) {
    const client = authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();

    const [{ data: sitesRows, error: sitesErr }, { data: reportsRows, error: reportsErr }] =
      await Promise.all([
        client
          .from('saved_sites')
          .select('id, domain, latest_score, uptime_status, score_history, last_tested_at')
          .eq('user_id', userId)
          .order('last_tested_at', { ascending: false }),
        client
          .from('reports')
          .select('id, share_token, domain, overall_score, category_scores, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

    if (sitesErr) throw sitesErr;
    if (reportsErr) throw reportsErr;

    const sites = (sitesRows || []).map((row) => ({
      id: row.id,
      domain: row.domain,
      latestScore: row.latest_score,
      uptimeStatus: row.uptime_status,
      scoreHistory: Array.isArray(row.score_history) ? row.score_history : [],
      lastTestedAt: row.last_tested_at,
    }));

    const reports = (reportsRows || []).map((row) => ({
      reportId: row.id,
      shareToken: row.share_token,
      domain: row.domain,
      overallScore: row.overall_score,
      categoryScores: row.category_scores,
      isSample: false,
      createdAt: row.created_at,
    }));

    return { sites, reports };
  },

  async getSavedSiteById(siteId, userId, authCtx) {
    const client = authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();
    const { data: row, error } = await client
      .from('saved_sites')
      .select('*')
      .eq('id', Number(siteId))
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!row) return null;
    return {
      id: row.id,
      domain: row.domain,
      latestScore: row.latest_score,
      uptimeStatus: row.uptime_status,
      scoreHistory: Array.isArray(row.score_history) ? row.score_history : [],
    };
  },

  async upsertSavedSite({ userId, domain, overallScore, uptimeStatus }, authCtx) {
    const client = authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();
    const { data: existing, error: findErr } = await client
      .from('saved_sites')
      .select('id, score_history')
      .eq('user_id', userId)
      .eq('domain', domain)
      .maybeSingle();

    if (findErr) throw findErr;

    if (existing) {
      const history = Array.isArray(existing.score_history) ? existing.score_history : [];
      const updatedHistory = [...history, overallScore].slice(-8);
      const { error: updErr } = await client
        .from('saved_sites')
        .update({
          latest_score: overallScore,
          uptime_status: uptimeStatus,
          score_history: updatedHistory,
          last_tested_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .eq('user_id', userId);
      if (updErr) throw updErr;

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
    const { data: inserted, error: insErr } = await client
      .from('saved_sites')
      .insert({
        user_id: userId,
        domain,
        latest_score: overallScore,
        uptime_status: uptimeStatus,
        score_history: history,
      })
      .select('id')
      .single();

    if (insErr) throw insErr;

    return {
      created: true,
      site: {
        id: inserted.id,
        domain,
        latestScore: overallScore,
        uptimeStatus,
        scoreHistory: history,
      },
    };
  },

  async updateSavedSiteAfterRetest(
    { siteId, userId, currentHistory, overallScore, uptimeStatus },
    authCtx
  ) {
    const client = authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();
    const updatedHistory = [...(currentHistory || []), overallScore].slice(-8);
    const { error } = await client
      .from('saved_sites')
      .update({
        latest_score: overallScore,
        uptime_status: uptimeStatus,
        score_history: updatedHistory,
        last_tested_at: new Date().toISOString(),
      })
      .eq('id', Number(siteId))
      .eq('user_id', userId);

    if (error) throw error;
    return updatedHistory;
  },

  async deleteSavedSite(siteId, userId, authCtx) {
    const client = authCtx ? getSupabaseUserClient(authCtx) : getSupabaseAdminClient();
    const { data, error } = await client
      .from('saved_sites')
      .delete()
      .eq('id', Number(siteId))
      .eq('user_id', userId)
      .select('id');

    if (error) throw error;
    return Array.isArray(data) && data.length > 0;
  },

  async getQuotaUsedToday(subjectKey, today) {
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin
      .from('daily_usage')
      .select('checks_used')
      .eq('subject_key', subjectKey)
      .eq('usage_date', today)
      .maybeSingle();

    if (error) throw error;
    return data ? data.checks_used : 0;
  },

  async consumeDailyCheck(subjectKey) {
    const admin = getSupabaseAdminClient();
    const { data, error } = await admin.rpc('consume_daily_check', {
      p_subject_key: subjectKey,
    });
    if (error) throw error;
    return Number(data) || 1;
  },
};
