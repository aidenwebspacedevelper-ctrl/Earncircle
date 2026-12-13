(function () {
  const { esc, date, badge, empty, errorState, toast, page } = EC.ui;

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  function resolveCoverUrl(client, coverImagePath) {
    if (!coverImagePath) return '';
    const raw = String(coverImagePath).trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;

    const cleanPath = raw
      .replace(/^\/+/, '')
      .replace(/^campaign-covers\/+/, '');

    if (!cleanPath) return '';
    const { data } = client.storage
      .from('campaign-covers')
      .getPublicUrl(cleanPath);

    return data?.publicUrl || '';
  }

  async function loadCampaignsData() {
    const client = await EC.auth.getClient();

    const [campRes, poolRes, tasksRes] = await Promise.all([
      client
        .from('campaigns')
        .select('id,title,description,sponsor_name,cover_image_path,target_pool_kobo,status,starts_at,ends_at,created_at')
        .in('status', ['active', 'paused'])
        .order('created_at', { ascending: false }),

      client
        .from('campaign_pool_summary')
        .select('campaign_id,funded_kobo,remaining_kobo,spent_kobo,committed_kobo'),

      client
        .from('campaign_tasks')
        .select('id,campaign_id,title,reward_kobo,status')
        .eq('status', 'active')
    ]);

    if (campRes.error) throw new Error(campRes.error.message);
    if (tasksRes.error) throw new Error(tasksRes.error.message);

    const poolMap = new Map((poolRes.data || []).map((p) => [p.campaign_id, p]));
    const tasksByCamp = new Map();
    for (const t of (tasksRes.data || [])) {
      const list = tasksByCamp.get(t.campaign_id) || [];
      list.push(t);
      tasksByCamp.set(t.campaign_id, list);
    }

    return (campRes.data || []).map((c) => ({
      ...c,
      coverUrl: resolveCoverUrl(client, c.cover_image_path),
      pool: poolMap.get(c.id) || null,
      tasks: tasksByCamp.get(c.id) || []
    }));
  }

  page({
    file: 'campaigns.html',
    role: 'student',
    async render(view) {
      view.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Campaigns</h1>
            <p class="muted">Explore active sponsor campaigns, reward pools, and payouts.</p>
          </div>
          <span class="badge neutral">LIVE</span>
        </div>
        <section class="card">Loading campaigns…</section>
      `;

      let campaigns;
      try {
        campaigns = await loadCampaignsData();
      } catch (err) {
        view.innerHTML = `
          <div class="page-head">
            <div><h1>Campaigns</h1><p class="muted">Could not load campaigns.</p></div>
          </div>
          ${errorState('Could not load campaigns', err.message)}
        `;
        toast(err.message, 'error');
        return;
      }

      if (!campaigns.length) {
        view.innerHTML = `
          <div class="page-head">
            <div><h1>Campaigns</h1><p class="muted">Explore sponsor campaigns.</p></div>
          </div>
          ${empty('No campaigns right now', 'Check back soon for new sponsored campaigns.', '<a class="btn" href="tasks.html">Browse tasks</a>', '📢')}
        `;
        return;
      }

      view.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Campaigns (${campaigns.length})</h1>
            <p class="muted">Pick a campaign, review its reward pool and rules, and complete tasks to earn.</p>
          </div>
          <span class="badge neutral">LIVE</span>
        </div>

        <div class="task-grid">
          ${campaigns.map((c) => {
            const isPaused = String(c.status || '').toLowerCase() === 'paused';
            const funded = Number(c.pool?.funded_kobo || c.target_pool_kobo || 0);
            const remaining = Number(c.pool?.remaining_kobo ?? funded);
            const used = Math.max(0, funded - remaining);
            const pct = funded > 0 ? Math.min(100, Math.round((used / funded) * 100)) : 0;

            const rewards = c.tasks.map((t) => Number(t.reward_kobo || 0));
            const maxReward = rewards.length ? Math.max(...rewards) : 0;

            return `
              <article class="card task" style="display:flex;flex-direction:column;justify-content:space-between">
                <div>
                  ${c.coverUrl ? `
                    <img
                      src="${esc(c.coverUrl)}"
                      alt="${esc(c.title)}"
                      loading="lazy"
                      onerror="this.closest('.campaign-cover-wrap')?.remove()"
                      class="campaign-cover-wrap"
                      style="width:100%;height:150px;object-fit:cover;border-radius:10px;margin-bottom:12px"
                    >
                  ` : ''}

                  <div class="row between">
                    <span class="badge neutral">${esc(c.sponsor_name || 'Sponsor')}</span>
                    ${isPaused ? '<span class="badge warn">Paused</span>' : badge('active')}
                  </div>

                  <h3 style="margin-top:10px">${esc(c.title)}</h3>
                  <p class="small muted">${esc(c.description || '')}</p>

                  ${isPaused ? `
                    <div class="notice warn" role="status" style="margin:10px 0">
                      Campaign has been paused, come back later.
                    </div>
                  ` : ''}

                  ${funded > 0 ? `
                    <div style="margin:12px 0">
                      <div class="row between small">
                        <strong>Pool remaining</strong>
                        <span>${esc(money(remaining))} / ${esc(money(funded))}</span>
                      </div>
                      <div style="height:8px;background:var(--line,#e5e7eb);border-radius:99px;overflow:hidden;margin-top:6px">
                        <div style="height:100%;width:${pct}%;background:var(--primary,#2563eb);border-radius:99px"></div>
                      </div>
                    </div>
                  ` : ''}

                  <div class="meta">
                    <span>${c.tasks.length} active task${c.tasks.length === 1 ? '' : 's'}</span>
                    ${maxReward > 0 ? `<span>Up to ${esc(money(maxReward))} / task</span>` : ''}
                    ${c.ends_at ? `<span>Ends ${date(c.ends_at)}</span>` : ''}
                  </div>
                </div>

                <div class="foot row between" style="margin-top:14px">
                  <span class="reward reward-big">${maxReward > 0 ? money(maxReward) : 'Open'}</span>
                  ${isPaused
                    ? `<button class="btn btn-sm btn-ghost" type="button" disabled>Paused</button>`
                    : `<a class="btn btn-sm" href="tasks.html?campaign=${encodeURIComponent(c.id)}">View tasks (${c.tasks.length})</a>`
                  }
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }
  });
})();