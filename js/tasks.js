(function () {
  const { $, esc, demo, date, badge, toast, empty, errorState, formError, page } = EC.ui;
  let category = 'All', query = '', tab = 'browse', subFilter = 'all', user, view, dlg;
  const SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  const closeBtn = '<button class="close" type="button" data-close aria-label="Close">×</button>';

  function status(t) {
    if (t.submission) return badge(t.submission.status);
    return t.funded ? '<span class="badge">Open</span>' : '<span class="badge neutral">Budget used up</span>';
  }
  const cta = (t) => !t.submission ? (t.funded ? 'Start task' : 'View details') : t.submission.status === 'rejected' ? 'Resubmit' : 'View status';

  function mySubs() {
    const data = EC.store.read();
    return data.submissions.filter((s) => s.userId === user.id).map((s) => {
      const t = data.tasks.find((x) => x.id === s.taskId);
      return { ...s, title: t ? t.title : 'Removed task', category: t ? t.category : '' };
    }).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  function drawCounts() {
    const subs = mySubs();
    $('#mine-count', view).textContent = subs.length;
  }

  function drawList() {
    drawCounts();
    const host = $('#task-list', view);
    if (tab === 'mine') return drawMine(host);
    const q = query.toLowerCase();
    const list = EC.store.tasksFor(user.id).filter((t) =>
      (category === 'All' || t.category === category) && (t.title + ' ' + t.description).toLowerCase().includes(q));
    $('#count', view).textContent = list.length + (list.length === 1 ? ' task' : ' tasks');
    if (!list.length) {
      host.className = '';
      host.innerHTML = empty('No tasks match', 'Try another category or search term.', '<button class="btn" type="button" data-clear>Clear filters</button>', '🔍');
      return;
    }
    host.className = 'task-grid';
    host.innerHTML = list.map((t) => `
      <article class="card task">
        <div class="row between"><span class="badge neutral">${esc(t.category)}</span>${status(t)}</div>
        <h3>${esc(t.title)}</h3>
        <p class="small muted">${esc(t.description)}</p>
        <div class="meta"><span>⏱ about ${t.minutes} min</span><span>${esc(t.sponsor)}</span></div>
        <div class="foot row between"><span class="reward reward-big">${demo(t.reward)}</span>
          <button class="btn btn-sm ${t.submission && t.submission.status !== 'rejected' ? 'btn-ghost' : ''}" type="button" data-open="${esc(t.id)}">${cta(t)}</button></div>
      </article>`).join('');
  }

  function drawMine(host) {
    const all = mySubs();
    const list = all.filter((s) => subFilter === 'all' || s.status === subFilter);
    $('#count', view).textContent = list.length + (list.length === 1 ? ' submission' : ' submissions');
    host.className = '';
    if (!all.length) { host.innerHTML = empty('No submissions yet', 'Start a task and submit your proof. You can track its review here.', '<button class="btn" type="button" data-browse>Browse tasks</button>', '📝'); return; }
    if (!list.length) { host.innerHTML = empty('Nothing with that status', 'Try another filter.', '', '🔍'); return; }
    host.innerHTML = `<div class="track">${list.map((s) => `
      <article class="track-item ${esc(s.status)}">
        <div class="row between"><h3 style="margin:0">${esc(s.title)}</h3>${badge(s.status)}</div>
        <div class="meta"><span>Submitted ${date(s.submittedAt)}</span>${s.reviewedAt ? `<span>Reviewed ${date(s.reviewedAt)}</span>` : ''}<span class="reward ${s.status === 'rejected' ? 'struck' : ''}">${demo(s.reward)}</span></div>
        <p class="small muted">${esc(s.note)}</p>
        ${s.feedback ? `<p class="small"><strong>Reviewer:</strong> ${esc(s.feedback)}</p>` : ''}
        <div><button class="btn btn-sm btn-ghost" type="button" data-open="${esc(s.taskId)}">${s.status === 'rejected' ? 'Resubmit' : 'View details'}</button></div>
      </article>`).join('')}</div>`;
  }

  function openTask(id) {
    const t = EC.store.tasksFor(user.id).find((x) => x.id === id);
    if (!t) {
      dlg.innerHTML = `<div class="dialog-head"><h2>Task</h2>${closeBtn}</div><div class="dialog-body">${errorState('Task not found', 'This task does not exist or is no longer available.')}</div>`;
    } else {
      const s = t.submission;
      const canSubmit = t.funded && (!s || s.status === 'rejected');
      let outcome = '';
      if (s) {
        const text = { pending: 'Submitted and waiting for an admin review. You cannot approve your own work.', approved: 'Approved by an admin. The demo reward is in your sample balance.', rejected: 'Not approved. You can improve your proof and resubmit.' }[s.status];
        const tone = { approved: '', pending: 'warn', rejected: 'error' }[s.status];
        outcome = `<div class="notice ${tone}" style="margin-bottom:16px">${badge(s.status)} ${text}${s.feedback ? `<br><strong>Reviewer:</strong> ${esc(s.feedback)}` : ''}</div>`;
      } else if (!t.funded) outcome = '<div class="notice warn" style="margin-bottom:16px">This campaign’s demo budget is used up.</div>';
      dlg.innerHTML = `
        <div class="dialog-head"><div><span class="badge neutral">${esc(t.category)}</span><h2 style="margin:8px 0 0;font-size:1.35rem">${esc(t.title)}</h2></div>${closeBtn}</div>
        <div class="dialog-body">
          <p style="margin-top:12px">${esc(t.description)}</p>
          <div class="meta" style="margin-bottom:6px"><span>⏱ about ${t.minutes} min</span><span class="reward">Reward: ${demo(t.reward)}</span><span>Sponsor: ${esc(t.sponsor)}</span></div>
          <h3 style="margin-top:18px">Requirements</h3>
          <ol class="steps">${t.instructions.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>
          ${outcome}
          ${canSubmit ? `<h3>Submit your proof</h3><form id="submit-form" novalidate>
            <div class="form-error" role="alert" hidden></div>
            <label class="field"><span>Describe what you did</span><textarea name="note" maxlength="600" placeholder="Explain how you completed each requirement."></textarea><span class="hint">20–600 characters. Don’t include personal or sensitive information.</span></label>
            <label class="field"><span>Proof link (optional)</span><input name="proofUrl" type="url" inputmode="url" maxlength="200" placeholder="https://example.com/my-work"><span class="hint">A public link to your work, if relevant. Never share passwords.</span></label>
            <label class="check"><input type="checkbox" name="agree"><span>I understand this is a demo submission and the reward has no monetary value.</span></label>
            <button class="btn btn-block" type="submit">Submit demo completion</button></form>` : ''}
        </div>`;
      const form = $('#submit-form', dlg);
      if (form) form.addEventListener('submit', (e) => {
        e.preventDefault();
        formError(form, '');
        if (!form.elements.agree.checked) return formError(form, 'Please tick the confirmation box.');
        const btn = $('[type=submit]', form);
        btn.disabled = true; btn.textContent = 'Submitting…';
        setTimeout(() => {
          if (!form.isConnected || !dlg.open) return; // closed before sending: cancel
          try {
            EC.store.submitTask(t.id, form.elements.note.value, form.elements.proofUrl.value);
            dlg.close(); drawList(); toast('Submitted! It is now pending admin review.');
          } catch (err) {
            btn.disabled = false; btn.textContent = 'Submit demo completion';
            formError(form, err.message);
          }
        }, 500);
      });
    }
    if (!dlg.open) dlg.showModal();
  }

  page({
    file: 'tasks.html', role: 'student',
    render(el, u) {
      view = el; user = u;
      const params = new URLSearchParams(location.search);
      if (params.get('tab') === 'mine') tab = 'mine';
      const chips = ['All', ...EC.CONFIG.CATEGORIES].map((c) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${c === category}">${esc(c)}</button>`).join('');
      const subChips = ['all', 'pending', 'approved', 'rejected'].map((f) => `<button type="button" class="chip" data-sub="${f}" aria-pressed="${f === subFilter}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('');
      view.innerHTML = `
        <div class="page-head"><div><h1>Task centre</h1><p class="muted">Fictional sponsored activities. Rewards are DEMO credits.</p></div><span class="muted small" id="count" aria-live="polite"></span></div>
        <div class="tabs" role="tablist" aria-label="Task views">
          <button class="tab" role="tab" type="button" data-tab="browse" aria-selected="${tab === 'browse'}">Browse tasks</button>
          <button class="tab" role="tab" type="button" data-tab="mine" aria-selected="${tab === 'mine'}">My submissions (<span id="mine-count">0</span>)</button>
        </div>
        <div id="browse-tools" class="toolbar" ${tab === 'mine' ? 'hidden' : ''}>
          <label class="search"><span class="sr-only">Search tasks</span>${SEARCH}<input type="search" id="search" placeholder="Search tasks…"></label>
          <div class="filters" role="group" aria-label="Filter by category">${chips}</div>
        </div>
        <div id="mine-tools" ${tab === 'browse' ? 'hidden' : ''}>
          <div class="filters" role="group" aria-label="Filter by status">${subChips}</div>
          <p class="legend" style="margin:12px 0 0"><span><span class="dot reserved"></span>Pending: waiting for review</span><span><span class="dot"></span>Approved: reward added</span><span><span class="dot rej"></span>Rejected: see feedback, then resubmit</span></p>
        </div>
        <div id="task-list"></div>`;
      dlg = document.createElement('dialog');
      dlg.id = 'task-dialog';
      dlg.setAttribute('aria-label', 'Task details');
      document.body.appendChild(dlg);
      dlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) dlg.close(); });
      dlg.addEventListener('close', () => {
        const toasts = $('#toasts', dlg); if (toasts) document.body.appendChild(toasts);
        if (location.search) history.replaceState(null, '', location.pathname);
      });
      const setPressed = (attr, val) => view.querySelectorAll(`[${attr}]`).forEach((b) => b.setAttribute('aria-pressed', b.getAttribute(attr) === val));
      const setTab = (t) => {
        tab = t;
        view.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
        $('#browse-tools', view).hidden = t !== 'browse'; $('#mine-tools', view).hidden = t !== 'mine';
        drawList();
      };
      $('#search', view).addEventListener('input', (e) => { query = e.target.value.trim(); drawList(); });
      view.onclick = (e) => {
        const chip = e.target.closest('[data-cat]'), sub = e.target.closest('[data-sub]'), open = e.target.closest('[data-open]'), tb = e.target.closest('[data-tab]');
        if (tb) setTab(tb.dataset.tab);
        else if (chip) { category = chip.dataset.cat; setPressed('data-cat', category); drawList(); }
        else if (sub) { subFilter = sub.dataset.sub; setPressed('data-sub', subFilter); drawList(); }
        else if (open) openTask(open.dataset.open);
        else if (e.target.closest('[data-browse]')) setTab('browse');
        else if (e.target.closest('[data-clear]')) { query = ''; category = 'All'; $('#search', view).value = ''; setPressed('data-cat', 'All'); drawList(); }
      };
      drawList();
      const wanted = params.get('task');
      if (wanted) openTask(wanted);
    }
  });
})();
