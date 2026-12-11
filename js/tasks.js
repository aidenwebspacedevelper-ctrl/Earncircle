(function () {
  const { $, esc, date, badge, toast, empty, errorState, formError, page } = EC.ui;

  let query = '';
  let campaignFilter = 'all';
  let tab = 'browse';
  let subFilter = 'all';
  let user;
  let view;
  let dlg;

  let state = {
    tasks: [],
    campaigns: [],
    submissions: []
  };

  const SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  const closeBtn = '<button class="close" type="button" data-close aria-label="Close">×</button>';

  const money = (kobo) => {
    const amount = Number(kobo || 0) / 100;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 2
    }).format(amount);
  };

  async function getClient() {
    return await EC.auth.getClient();
  }

  function normalizeInstructions(raw) {
    if (Array.isArray(raw)) {
      return raw.map((x) => String(x).trim()).filter(Boolean);
    }
    if (typeof raw === 'string' && raw.trim()) {
      const lines = raw
        .split(/\r?\n+/)
        .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
        .filter(Boolean);
      return lines.length ? lines : [raw.trim()];
    }
    return ['Follow the task description carefully and submit clear proof of completion.'];
  }

  function buildTasksWithSubmissions() {
    const campaignMap = new Map((state.campaigns || []).map((c) => [c.id, c]));
    const latestSubByTask = new Map();

    for (const s of (state.submissions || [])) {
      const existing = latestSubByTask.get(s.task_id);
      if (!existing || new Date(s.created_at) > new Date(existing.created_at)) {
        latestSubByTask.set(s.task_id, s);
      }
    }

    return (state.tasks || []).map((t) => {
      const camp = campaignMap.get(t.campaign_id);
      const sub = latestSubByTask.get(t.id) || null;
      const open = String(t.status || '').toLowerCase() === 'active';
      return {
        ...t,
        campaignTitle: camp ? camp.title : 'Sponsored Campaign',
        sponsor: camp ? (camp.sponsor_name || camp.title || 'Sponsor') : 'Sponsor',
        open,
        submission: sub,
        steps: normalizeInstructions(t.instructions)
      };
    });
  }

  async function loadStudentData() {
    const client = await getClient();

    const [tasksRes, campaignsRes, subsRes] = await Promise.all([
      client
        .from('campaign_tasks')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false }),

      client
        .from('campaigns')
        .select('id,title,sponsor_name,status'),

      client
        .from('task_submissions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
    ]);

    if (tasksRes.error) throw new Error(tasksRes.error.message);
    if (campaignsRes.error) throw new Error(campaignsRes.error.message);
    if (subsRes.error) throw new Error(subsRes.error.message);

    state = {
      tasks: tasksRes.data || [],
      campaigns: campaignsRes.data || [],
      submissions: subsRes.data || []
    };
  }

  function statusBadge(t) {
    if (t.submission) return badge(t.submission.status);
    return t.open
      ? '<span class="badge">Open</span>'
      : '<span class="badge neutral">Unavailable</span>';
  }

  function ctaLabel(t) {
    if (!t.submission) return t.open ? 'Start task' : 'View details';
    if (t.submission.status === 'rejected') return 'Resubmit';
    return 'View status';
  }

  function mySubs() {
    const taskMap = new Map((state.tasks || []).map((t) => [t.id, t]));
    const campMap = new Map((state.campaigns || []).map((c) => [c.id, c]));

    return (state.submissions || [])
      .map((s) => {
        const t = taskMap.get(s.task_id);
        const c = t ? campMap.get(t.campaign_id) : null;
        return {
          ...s,
          title: t ? t.title : 'Campaign task',
          campaignTitle: c ? c.title : '',
          reward_kobo: s.reward_kobo ?? t?.reward_kobo ?? 0,
          proofText: s.proof_text || s.submission_text || s.note || '',
          reviewNotes: s.review_notes || s.rejection_reason || s.feedback || ''
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  function drawCounts() {
    const el = $('#mine-count', view);
    if (el) el.textContent = mySubs().length;
  }

  function drawList() {
    drawCounts();
    const host = $('#task-list', view);
    if (!host) return;

    if (tab === 'mine') return drawMine(host);

    const q = query.toLowerCase();
    const allTasks = buildTasksWithSubmissions();
    const list = allTasks.filter((t) => {
      const matchesCampaign = campaignFilter === 'all' || t.campaign_id === campaignFilter;
      const matchesQuery = !q || (`${t.title} ${t.description || ''} ${t.sponsor}`).toLowerCase().includes(q);
      return matchesCampaign && matchesQuery;
    });

    const countEl = $('#count', view);
    if (countEl) countEl.textContent = list.length + (list.length === 1 ? ' task' : ' tasks');

    if (!list.length) {
      host.className = '';
      host.innerHTML = empty(
        'No tasks match',
        'Try another campaign filter or search term.',
        '<button class="btn" type="button" data-clear>Clear filters</button>',
        '🔍'
      );
      return;
    }

    host.className = 'task-grid';
    host.innerHTML = list.map((t) => `
      <article class="card task">
        <div class="row between">
          <span class="badge neutral">${esc(t.campaignTitle)}</span>
          ${statusBadge(t)}
        </div>
        <h3>${esc(t.title)}</h3>
        <p class="small muted">${esc(t.description || '')}</p>
        <div class="meta">
          <span>${esc(t.sponsor)}</span>
          ${t.max_completions ? `<span>Max ${esc(t.max_completions)}</span>` : ''}
        </div>
        <div class="foot row between">
          <span class="reward reward-big">${money(t.reward_kobo)}</span>
          <button
            class="btn btn-sm ${t.submission && t.submission.status !== 'rejected' ? 'btn-ghost' : ''}"
            type="button"
            data-open="${esc(t.id)}"
          >${ctaLabel(t)}</button>
        </div>
      </article>
    `).join('');
  }

  function drawMine(host) {
    const all = mySubs();
    const list = all.filter((s) => subFilter === 'all' || s.status === subFilter);
    const countEl = $('#count', view);
    if (countEl) countEl.textContent = list.length + (list.length === 1 ? ' submission' : ' submissions');

    host.className = '';
    if (!all.length) {
      host.innerHTML = empty(
        'No submissions yet',
        'Start an active task and submit your proof. You can track its review here.',
        '<button class="btn" type="button" data-browse>Browse tasks</button>',
        '📝'
      );
      return;
    }

    if (!list.length) {
      host.innerHTML = empty('Nothing with that status', 'Try another filter.', '', '🔍');
      return;
    }

    host.innerHTML = `<div class="track">${list.map((s) => `
      <article class="track-item ${esc(s.status)}">
        <div class="row between">
          <h3 style="margin:0">${esc(s.title)}</h3>
          ${badge(s.status)}
        </div>
        <div class="meta">
          <span>Submitted ${date(s.created_at)}</span>
          ${s.reviewed_at ? `<span>Reviewed ${date(s.reviewed_at)}</span>` : ''}
          <span class="reward ${s.status === 'rejected' ? 'struck' : ''}">${money(s.reward_kobo)}</span>
        </div>
        ${s.proofText ? `<p class="small muted">${esc(s.proofText)}</p>` : ''}
        ${s.proof_url ? `<p class="small"><a href="${esc(s.proof_url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(s.proof_url)}</a></p>` : ''}
        ${s.reviewNotes ? `<p class="small"><strong>Reviewer:</strong> ${esc(s.reviewNotes)}</p>` : ''}
        <div>
          <button class="btn btn-sm btn-ghost" type="button" data-open="${esc(s.task_id)}">
            ${s.status === 'rejected' ? 'Resubmit' : 'View details'}
          </button>
        </div>
      </article>
    `).join('')}</div>`;
  }

  async function submitProof(taskId, proofText, proofUrl) {
    const trimmedText = (proofText || '').trim();
    const trimmedUrl = (proofUrl || '').trim();

    if (trimmedText.length < 10) {
      throw new Error('Describe what you did (at least 10 characters).');
    }

    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Proof link must start with http:// or https://');
        }
      } catch {
        throw new Error('Enter a valid proof link starting with https:// or leave it blank.');
      }
    }

    const client = await getClient();
    const { error } = await client.rpc('submit_campaign_task', {
      p_task_id: taskId,
      p_proof_text: trimmedText,
      p_proof_url: trimmedUrl || null
    });

    if (error) throw new Error(error.message);
  }

  function openTask(id) {
    const t = buildTasksWithSubmissions().find((x) => x.id === id);
    if (!t) {
      dlg.innerHTML = `
        <div class="dialog-head"><h2>Task</h2>${closeBtn}</div>
        <div class="dialog-body">${errorState('Task not found', 'This task is no longer active or could not be found.')}</div>
      `;
    } else {
      const s = t.submission;
      const canSubmit = t.open && (!s || s.status === 'rejected');
      const reviewNotes = s ? (s.review_notes || s.rejection_reason || s.feedback || '') : '';
      const proofReq = t.proof_instructions
        ? `<p class="small muted"><strong>Proof requirements:</strong> ${esc(t.proof_instructions)}</p>`
        : '';

      let outcome = '';
      if (s) {
        const textMap = {
          pending: 'Submitted and waiting for admin review.',
          approved: 'Approved by an admin. Your reward has been processed.',
          rejected: 'Not approved. You can improve your proof and resubmit.'
        };
        const toneMap = { approved: '', pending: 'warn', rejected: 'error' };
        outcome = `
          <div class="notice ${toneMap[s.status] || ''}" style="margin-bottom:16px">
            ${badge(s.status)} ${textMap[s.status] || ''}
            ${reviewNotes ? `<br><strong>Reviewer:</strong> ${esc(reviewNotes)}` : ''}
          </div>
        `;
      } else if (!t.open) {
        outcome = '<div class="notice warn" style="margin-bottom:16px">This task is currently not open for submissions.</div>';
      }

      dlg.innerHTML = `
        <div class="dialog-head">
          <div>
            <span class="badge neutral">${esc(t.campaignTitle)}</span>
            <h2 style="margin:8px 0 0;font-size:1.35rem">${esc(t.title)}</h2>
          </div>
          ${closeBtn}
        </div>
        <div class="dialog-body">
          <p style="margin-top:12px">${esc(t.description || '')}</p>
          <div class="meta" style="margin-bottom:6px">
            <span class="reward">Reward: ${money(t.reward_kobo)}</span>
            <span>Sponsor: ${esc(t.sponsor)}</span>
          </div>
          <h3 style="margin-top:18px">Instructions</h3>
          <ol class="steps">${t.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
          ${proofReq}
          ${outcome}
          ${canSubmit ? `
            <h3>Submit your proof</h3>
            <form id="submit-form" novalidate>
              <div class="form-error" role="alert" hidden></div>
              <label class="field">
                <span>Describe what you completed</span>
                <textarea name="proofText" maxlength="1000" required placeholder="Explain how you completed the task..."></textarea>
                <span class="hint">At least 10 characters. Do not share passwords or sensitive personal details.</span>
              </label>
              <label class="field">
                <span>Proof link (optional)</span>
                <input name="proofUrl" type="url" inputmode="url" maxlength="300" placeholder="https://...">
                <span class="hint">Link to your post, profile, or work if required.</span>
              </label>
              <button class="btn btn-block" type="submit">Submit task</button>
            </form>
          ` : ''}
        </div>
      `;

      const form = $('#submit-form', dlg);
      if (form) {
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          formError(form, '');

          const btn = $('[type=submit]', form);
          if (btn) {
            btn.disabled = true;
            btn.textContent = 'Submitting…';
          }

          try {
            await submitProof(t.id, form.elements.proofText.value, form.elements.proofUrl.value);
            await loadStudentData();
            dlg.close();
            drawList();
            toast('Submitted! Your proof is now pending admin review.');
          } catch (err) {
            if (btn) {
              btn.disabled = false;
              btn.textContent = 'Submit task';
            }
            formError(form, err.message);
          }
        });
      }
    }

    if (!dlg.open) dlg.showModal();
  }

  function renderCampaignChips() {
    const filterHost = $('#campaign-filters', view);
    if (!filterHost) return;

    const taskCampaignIds = new Set((state.tasks || []).map((t) => t.campaign_id));
    const activeCampaigns = (state.campaigns || []).filter((c) => taskCampaignIds.has(c.id));

    const chips = [
      `<button type="button" class="chip" data-camp="all" aria-pressed="${campaignFilter === 'all'}">All campaigns</button>`,
      ...activeCampaigns.map((c) =>
        `<button type="button" class="chip" data-camp="${esc(c.id)}" aria-pressed="${campaignFilter === c.id}">${esc(c.title)}</button>`
      )
    ];

    filterHost.innerHTML = chips.join('');
  }

  async function refreshAll() {
    await loadStudentData();
    renderCampaignChips();
    drawList();
  }

  page({
    file: 'tasks.html',
    role: 'student',
    async render(el, u) {
      view = el;
      user = u;

      const params = new URLSearchParams(location.search);
      if (params.get('tab') === 'mine') tab = 'mine';

      const subChips = ['all', 'pending', 'approved', 'rejected']
        .map((f) => `<button type="button" class="chip" data-sub="${f}" aria-pressed="${f === subFilter}">${f[0].toUpperCase() + f.slice(1)}</button>`)
        .join('');

      view.innerHTML = `
        <div class="page-head">
          <div>
            <h1>Task centre</h1>
            <p class="muted">Complete active sponsored tasks and submit proof for review.</p>
          </div>
          <span class="muted small" id="count" aria-live="polite"></span>
        </div>
        <div class="tabs" role="tablist" aria-label="Task views">
          <button class="tab" role="tab" type="button" data-tab="browse" aria-selected="${tab === 'browse'}">Browse tasks</button>
          <button class="tab" role="tab" type="button" data-tab="mine" aria-selected="${tab === 'mine'}">My submissions (<span id="mine-count">0</span>)</button>
        </div>
        <div id="browse-tools" class="toolbar" ${tab === 'mine' ? 'hidden' : ''}>
          <label class="search"><span class="sr-only">Search tasks</span>${SEARCH}<input type="search" id="search" placeholder="Search tasks…"></label>
          <div id="campaign-filters" class="filters" role="group" aria-label="Filter by campaign"></div>
        </div>
        <div id="mine-tools" ${tab === 'browse' ? 'hidden' : ''}>
          <div class="filters" role="group" aria-label="Filter by status">${subChips}</div>
          <p class="legend" style="margin:12px 0 0">
            <span><span class="dot reserved"></span>Pending: waiting for review</span>
            <span><span class="dot"></span>Approved: reward processed</span>
            <span><span class="dot rej"></span>Rejected: see feedback, then resubmit</span>
          </p>
        </div>
        <div id="task-list">Loading tasks from Supabase…</div>
      `;

      dlg = document.createElement('dialog');
      dlg.id = 'task-dialog';
      dlg.setAttribute('aria-label', 'Task details');
      document.body.appendChild(dlg);

      dlg.addEventListener('click', (e) => {
        if (e.target.closest('[data-close]')) dlg.close();
      });

      dlg.addEventListener('close', () => {
        const toasts = $('#toasts', dlg);
        if (toasts) document.body.appendChild(toasts);
        if (location.search) history.replaceState(null, '', location.pathname);
      });

      const setPressed = (attr, val) => {
        view.querySelectorAll(`[${attr}]`).forEach((b) =>
          b.setAttribute('aria-pressed', b.getAttribute(attr) === val)
        );
      };

      const setTab = (t) => {
        tab = t;
        view.querySelectorAll('[data-tab]').forEach((b) =>
          b.setAttribute('aria-selected', b.dataset.tab === t)
        );
        $('#browse-tools', view).hidden = t !== 'browse';
        $('#mine-tools', view).hidden = t !== 'mine';
        drawList();
      };

      $('#search', view).addEventListener('input', (e) => {
        query = e.target.value.trim();
        drawList();
      });

      view.onclick = (e) => {
        const campChip = e.target.closest('[data-camp]');
        const sub = e.target.closest('[data-sub]');
        const open = e.target.closest('[data-open]');
        const tb = e.target.closest('[data-tab]');

        if (tb) setTab(tb.dataset.tab);
        else if (campChip) {
          campaignFilter = campChip.dataset.camp;
          setPressed('data-camp', campaignFilter);
          drawList();
        } else if (sub) {
          subFilter = sub.dataset.sub;
          setPressed('data-sub', subFilter);
          drawList();
        } else if (open) openTask(open.dataset.open);
        else if (e.target.closest('[data-browse]')) setTab('browse');
        else if (e.target.closest('[data-clear]')) {
          query = '';
          campaignFilter = 'all';
          $('#search', view).value = '';
          setPressed('data-camp', 'all');
          drawList();
        }
      };

      try {
        await refreshAll();
        const wanted = params.get('task');
        if (wanted) openTask(wanted);
      } catch (err) {
        $('#task-list', view).innerHTML = errorState('Could not load tasks', err.message);
        toast(err.message, 'error');
      }
    }
  });
})();