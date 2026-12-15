/* Temporary visual-preview harness. Not part of the app. */
(function () {
  const now = Date.now();
  const iso = (days, hours = 0) => new Date(now - days * 864e5 - hours * 36e5).toISOString();
  const db = {
    profiles: [
      { id: 'u_admin', full_name: 'Demo Admin', status: 'active', email_verified_at: iso(60), created_at: iso(60) },
      { id: 'u_sam', full_name: 'Sam Sample', status: 'active', email_verified_at: iso(30), created_at: iso(30) },
      { id: 'u_riley', full_name: 'Riley Placeholder', status: 'suspended', email_verified_at: null, created_at: iso(12) },
      { id: 'u_jordan', full_name: 'Jordan Demo', status: 'active', email_verified_at: null, created_at: iso(8) }
    ],
    user_roles: [
      { user_id: 'u_admin', role: 'admin' },
      { user_id: 'u_sam', role: 'student' },
      { user_id: 'u_riley', role: 'student' },
      { user_id: 'u_jordan', role: 'student' }
    ],
    campaign_tasks: [
      { id: 't1', title: 'One-week study plan', status: 'active', campaign_id: 'c1', reward_kobo: 120000 },
      { id: 't2', title: 'Campus snack survey', status: 'active', campaign_id: 'c1', reward_kobo: 80000 },
      { id: 't3', title: 'Screen-free challenge', status: 'paused', campaign_id: 'c2', reward_kobo: 150000 },
      { id: 't4', title: 'Campus coffee taste test', status: 'active', campaign_id: 'c2', reward_kobo: 60000 }
    ],
    campaigns: [
      { id: 'c1', title: 'Smarter Study Week', sponsor_name: 'Paperplane Notes', status: 'active', target_pool_kobo: 5000000, created_at: iso(20) },
      { id: 'c2', title: 'Campus Voices', sponsor_name: 'Campus Radio', status: 'active', target_pool_kobo: 3000000, created_at: iso(12) },
      { id: 'c3', title: 'Wellbeing pilot', sponsor_name: 'Wellbeing Lab', status: 'draft', target_pool_kobo: null, created_at: iso(4) }
    ],
    campaign_funding: [
      { id: 'f1', campaign_id: 'c1', amount_kobo: 4000000, status: 'verified' },
      { id: 'f2', campaign_id: 'c2', amount_kobo: 1800000, status: 'verified' },
      { id: 'f3', campaign_id: 'c3', amount_kobo: 750000, status: 'pending' }
    ],
    campaign_pool_summary: [
      { campaign_id: 'c1', funded_kobo: 4000000, remaining_kobo: 2800000, committed_kobo: 120000, spent_kobo: 1080000 },
      { campaign_id: 'c2', funded_kobo: 1800000, remaining_kobo: 1650000, committed_kobo: 0, spent_kobo: 150000 },
      { campaign_id: 'c3', funded_kobo: 0, remaining_kobo: 0, committed_kobo: 0, spent_kobo: 0 }
    ],
    task_submissions: [
      { id: 's0', user_id: 'u_sam', task_id: 't2', status: 'approved', reward_kobo: 80000, created_at: iso(5), reviewed_at: iso(4) },
      { id: 's1', user_id: 'u_sam', task_id: 't1', status: 'pending', reward_kobo: 120000, created_at: iso(2) },
      { id: 's1b', user_id: 'u_sam', task_id: 't1', status: 'rejected', reward_kobo: 120000, created_at: iso(3), reviewed_at: iso(2), rejection_reason: 'Add a short reflection before resubmitting.' },
      { id: 's2', user_id: 'u_jordan', task_id: 't2', status: 'pending', reward_kobo: 80000, created_at: iso(1, 5) },
      { id: 's3', user_id: 'u_riley', task_id: 't3', status: 'pending', reward_kobo: 150000, created_at: iso(1) }
    ],
    referrals: [
      { id: 'r1', referrer_id: 'u_sam', invitee_id: 'u_riley', status: 'verified', reward_kobo: 50000, created_at: iso(10), verified_at: iso(9) },
      { id: 'r2', referrer_id: 'u_sam', invitee_id: 'u_jordan', status: 'pending', reward_kobo: 50000, created_at: iso(4), verified_at: null }
    ],
    audit_logs: [
      { id: 'a1', actor_id: 'u_admin', action: 'task_submission.approved', target_type: 'task_submission', target_id: 's9', created_at: iso(0, 2) },
      { id: 'a2', actor_id: 'u_admin', action: 'campaign_funding.verified', target_type: 'campaign_funding', target_id: 'f1', created_at: iso(0, 6) },
      { id: 'a3', actor_id: 'u_admin', action: 'campaign.activated', target_type: 'campaign', target_id: 'c2', created_at: iso(1) },
      { id: 'a4', actor_id: null, action: 'profile.created', target_type: 'profile', target_id: 'u_jordan', created_at: iso(8) }
    ]
  };

  function query(table) {
    let rows = (db[table] || []).slice();
    const q = {
      filters: [],
      select(cols, opts) {
        if (opts && opts.count === 'exact') q.exact = true;
        return q;
      },
      eq(key, value) { q.filters.push([key, value]); return q; },
      order(key, opts) {
        const asc = opts && opts.ascending;
        rows.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (asc ? 1 : -1));
        return q;
      },
      limit(n) { q.max = n; return q; },
      then(resolve) {
        let data = rows;
        q.filters.forEach(([key, value]) => { data = data.filter((r) => r[key] === value); });
        const count = data.length;
        if (q.max != null) data = data.slice(0, q.max);
        resolve({ data, error: null, count: q.exact ? count : null });
      }
    };
    return q;
  }

  const client = { from: (table) => query(table) };
  EC.auth.getClient = async () => client;
})();
