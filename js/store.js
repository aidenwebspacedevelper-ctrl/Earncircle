/*
 * Data layer. Everything lives in the browser (localStorage) for this prototype.
 * The permission checks here show the intended rules, but anyone can edit
 * browser storage, so a real product MUST enforce them on a server.
 */
(function () {
  const { STORAGE_KEY, SESSION_KEY, REFERRAL_REWARD, CATEGORIES } = EC.CONFIG;
  const memory = {};
  let persistent = true;

  function box(name) {
    try {
      const s = window[name];
      s.setItem('__ec', '1'); s.removeItem('__ec');
      return s;
    } catch (e) {
      persistent = false;
      return {
        getItem: (k) => (k in memory ? memory[k] : null),
        setItem: (k, v) => { memory[k] = String(v); },
        removeItem: (k) => { delete memory[k]; }
      };
    }
  }
  const local = box('localStorage');
  const session = box('sessionStorage');

  function read() {
    const raw = local.getItem(STORAGE_KEY);
    if (!raw) { const fresh = EC.seed(); write(fresh); return fresh; }
    let data;
    try { data = JSON.parse(raw); } catch (e) { throw new Error('Saved demo data is damaged.'); }
    const ok = data && data.version === 1 &&
      ['users', 'campaigns', 'tasks', 'submissions', 'referrals'].every((k) => Array.isArray(data[k]));
    if (!ok) throw new Error('Saved demo data is damaged or out of date.');
    return data;
  }
  function write(data) {
    try { local.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (e) { throw new Error('The browser could not save your change (storage may be full).'); }
  }

  const uid = (prefix) => prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sum = (list) => list.reduce((n, x) => n + x.reward, 0);
  const clean = (v) => String(v == null ? '' : v).trim();

  function currentUser() {
    // Real mode: identity comes from Supabase Auth (see auth-service.js), never from browser storage.
    if (EC.auth && EC.auth.mode === 'supabase') return EC.auth.user;
    const id = session.getItem(SESSION_KEY);
    return id ? read().users.find((u) => u.id === id) || null : null;
  }
  function requireRole(role) {
    const user = currentUser();
    if (!user || user.role !== role) throw new Error('This action needs a demo ' + role + ' account.');
    return user;
  }

  /* ---------- accounts ---------- */
  function login(email) {
    const wanted = clean(email).toLowerCase();
    if (!wanted) throw new Error('Enter a demo account email.');
    const user = read().users.find((u) => u.email.toLowerCase() === wanted);
    if (!user) throw new Error('No demo account uses that email in this browser. Sign up first.');
    session.setItem(SESSION_KEY, user.id);
    return user;
  }
  const logout = () => session.removeItem(SESSION_KEY);

  function register({ name, email, refCode }) {
    const data = read();
    name = clean(name); email = clean(email).toLowerCase(); refCode = clean(refCode).toUpperCase();
    if (name.length < 2) throw new Error('Enter a name with at least 2 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address, such as you@student.example.');
    if (data.users.some((u) => u.email.toLowerCase() === email)) throw new Error('A demo account with this email already exists. Log in instead.');
    let referrer = null;
    if (refCode) {
      referrer = data.users.find((u) => u.refCode === refCode);
      if (!referrer) throw new Error('That referral code was not found in this browser. Check it or leave it empty.');
    }
    const prefix = (name.replace(/[^a-z]/gi, '') + 'XXX').slice(0, 3).toUpperCase();
    let code;
    do { code = prefix + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
    while (data.users.some((u) => u.refCode === code));
    const user = { id: uid('u'), role: 'student', name, email, refCode: code, joined: new Date().toISOString() };
    data.users.push(user);
    if (referrer) data.referrals.push({ id: uid('r'), referrerId: referrer.id, inviteeId: user.id, joinedAt: user.joined });
    write(data);
    session.setItem(SESSION_KEY, user.id);
    return user;
  }

  /* ---------- derived views ---------- */
  // A referral qualifies only when the invited student has an approved task.
  function referralsFor(userId, data = read()) {
    return data.referrals.filter((r) => r.referrerId === userId).map((r) => {
      const invitee = data.users.find((u) => u.id === r.inviteeId);
      const subs = data.submissions.filter((s) => s.userId === r.inviteeId);
      const approved = subs.filter((s) => s.status === 'approved')
        .sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))[0];
      const pending = subs.find((s) => s.status === 'pending');
      const status = approved ? 'verified' : pending ? 'in_review' : 'joined';
      return {
        id: r.id, name: invitee ? invitee.name : 'Removed demo user', joinedAt: r.joinedAt, status,
        date: approved ? approved.reviewedAt : pending ? pending.submittedAt : r.joinedAt,
        reward: REFERRAL_REWARD
      };
    });
  }

  function transactionsFor(userId, data = read()) {
    const tasks = data.submissions.filter((s) => s.userId === userId).map((s) => {
      const t = data.tasks.find((x) => x.id === s.taskId);
      return { id: s.id, type: 'Task', title: t ? t.title : 'Removed task', reward: s.reward, status: s.status, date: s.reviewedAt || s.submittedAt, feedback: s.feedback };
    });
    const refs = referralsFor(userId, data).filter((r) => r.status !== 'joined').map((r) => ({
      id: r.id, type: 'Referral', title: 'Referral: ' + r.name, reward: r.reward,
      status: r.status === 'verified' ? 'approved' : 'pending', date: r.date, feedback: ''
    }));
    return tasks.concat(refs).sort((a, b) => b.date.localeCompare(a.date));
  }

  function summaryFor(userId) {
    const data = read();
    const tx = transactionsFor(userId, data);
    const approved = sum(tx.filter((t) => t.status === 'approved'));
    return {
      available: approved, // no withdrawals exist, so available equals approved
      approved,
      pending: sum(tx.filter((t) => t.status === 'pending')),
      earned: approved, // lifetime approved rewards (no withdrawals exist yet)
      rejectedCount: tx.filter((t) => t.status === 'rejected').length,
      referralEarned: sum(tx.filter((t) => t.type === 'Referral' && t.status === 'approved')),
      referralVerified: referralsFor(userId, data).filter((r) => r.status === 'verified').length,
      completed: tx.filter((t) => t.type === 'Task' && t.status === 'approved').length,
      referrals: referralsFor(userId, data).length,
      transactions: tx
    };
  }

  function campaignStats(campaignId, data = read()) {
    const campaign = data.campaigns.find((c) => c.id === campaignId);
    const ids = data.tasks.filter((t) => t.campaignId === campaignId).map((t) => t.id);
    const subs = data.submissions.filter((s) => ids.includes(s.taskId));
    const approved = sum(subs.filter((s) => s.status === 'approved'));
    const reserved = sum(subs.filter((s) => s.status === 'pending'));
    return { ...campaign, approved, reserved, remaining: campaign.budget - approved - reserved, taskCount: ids.length };
  }

  /* ---------- tasks ---------- */
  function tasksFor(userId) {
    const data = read();
    return data.tasks.filter((t) => t.active).map((t) => {
      const mine = data.submissions.filter((s) => s.userId === userId && s.taskId === t.id);
      const campaign = campaignStats(t.campaignId, data);
      return { ...t, sponsor: campaign.sponsor, submission: mine[mine.length - 1] || null, funded: campaign.remaining >= t.reward };
    });
  }

  function submitTask(taskId, note, proofUrl) {
    const user = requireRole('student');
    const data = read();
    const t = data.tasks.find((x) => x.id === taskId && x.active);
    if (!t) throw new Error('This task is no longer available.');
    note = clean(note);
    if (note.length < 20) throw new Error('Describe what you did in at least 20 characters.');
    if (note.length > 600) throw new Error('Keep your answer under 600 characters.');
    proofUrl = clean(proofUrl);
    if (proofUrl && (proofUrl.length > 200 || !/^https?:\/\/[^\s<>"']+$/i.test(proofUrl)))
      throw new Error('Proof link must be a web address starting with http:// or https:// (max 200 characters), or left empty.');
    if (data.submissions.some((s) => s.userId === user.id && s.taskId === taskId && s.status !== 'rejected'))
      throw new Error('You have already submitted this task.');
    if (campaignStats(t.campaignId, data).remaining < t.reward)
      throw new Error('This campaign’s demo budget is used up.');
    // New submissions are always pending. Only an admin review can change that.
    data.submissions.push({ id: uid('s'), userId: user.id, taskId, reward: t.reward, status: 'pending', note, proofUrl, submittedAt: new Date().toISOString(), reviewedAt: null, feedback: '' });
    write(data);
  }

  /* ---------- admin ---------- */
  function review(submissionId, decision, feedback) {
    const admin = requireRole('admin');
    const data = read();
    const s = data.submissions.find((x) => x.id === submissionId);
    if (!s) throw new Error('Submission not found.');
    if (s.userId === admin.id) throw new Error('You cannot review your own submission.');
    if (s.status !== 'pending') throw new Error('This submission has already been reviewed.');
    if (!['approved', 'rejected'].includes(decision)) throw new Error('Unknown decision.');
    feedback = clean(feedback).slice(0, 300);
    if (decision === 'rejected' && !feedback) throw new Error('Add a short reason before rejecting.');
    Object.assign(s, { status: decision, feedback, reviewedAt: new Date().toISOString(), reviewedBy: admin.id });
    write(data);
  }

  function createTask(input) {
    requireRole('admin');
    const data = read();
    const title = clean(input.title), description = clean(input.description);
    const instructions = clean(input.instructions).split('\n').map(clean).filter(Boolean);
    const minutes = Number(input.minutes), reward = Number(input.reward);
    if (title.length < 5 || title.length > 80) throw new Error('Title must be 5–80 characters.');
    if (!data.campaigns.some((c) => c.id === input.campaignId)) throw new Error('Choose a campaign.');
    if (!CATEGORIES.includes(input.category)) throw new Error('Choose a category.');
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) throw new Error('Time must be a whole number from 1 to 240 minutes.');
    if (!Number.isInteger(reward) || reward < 1 || reward > 500) throw new Error('Reward must be a whole number from 1 to 500 DEMO credits.');
    if (description.length < 20 || description.length > 300) throw new Error('Description must be 20–300 characters.');
    if (!instructions.length) throw new Error('Add at least one instruction (one per line).');
    const left = campaignStats(input.campaignId, data).remaining;
    if (reward > left) throw new Error('Reward exceeds the campaign’s remaining budget (' + left + ' DEMO).');
    data.tasks.unshift({ id: uid('t'), campaignId: input.campaignId, category: input.category, title, description, instructions, minutes, reward, active: true });
    write(data);
  }

  function toggleTask(taskId) {
    requireRole('admin');
    const data = read();
    const t = data.tasks.find((x) => x.id === taskId);
    if (!t) throw new Error('Task not found.');
    t.active = !t.active;
    write(data);
    return t.active;
  }

  function deleteTask(taskId) {
    requireRole('admin');
    const data = read();
    const idx = data.tasks.findIndex((x) => x.id === taskId);
    if (idx === -1) throw new Error('Task not found.');
    const hasSubmissions = data.submissions.some((s) => s.taskId === taskId);
    if (hasSubmissions) throw new Error('Cannot delete a task that has submissions.');
    data.tasks.splice(idx, 1);
    write(data);
  }

  function deleteCampaign(campaignId) {
    requireRole('admin');
    const data = read();
    const idx = data.campaigns.findIndex((c) => c.id === campaignId);
    if (idx === -1) throw new Error('Campaign not found.');
    const taskIds = data.tasks.filter((t) => t.campaignId === campaignId).map((t) => t.id);
    data.tasks = data.tasks.filter((t) => t.campaignId !== campaignId);
    data.submissions = data.submissions.filter((s) => !taskIds.includes(s.taskId));
    data.campaigns.splice(idx, 1);
    write(data);
  }

  /* Read-only views for the admin console (admin role required). */
  function adminData() {
    requireRole('admin');
    const data = read();
    const students = data.users.filter((u) => u.role === 'student');
    const users = data.users.map((u) => {
      const tx = transactionsFor(u.id, data);
      return { id: u.id, name: u.name, email: u.email, role: u.role, joined: u.joined,
        submissions: tx.filter((t) => t.type === 'Task').length,
        approved: sum(tx.filter((t) => t.status === 'approved')),
        referrals: referralsFor(u.id, data).length };
    });
    const transactions = students.flatMap((u) => transactionsFor(u.id, data).map((t) => ({ ...t, user: u.name })))
      .sort((a, b) => b.date.localeCompare(a.date));
    const referrals = students.flatMap((u) => referralsFor(u.id, data).map((r) => ({ ...r, referrer: u.name })))
      .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
    const campaigns = data.campaigns.map((c) => campaignStats(c.id, data));
    const sumBy = (st) => sum(transactions.filter((t) => t.status === st));
    return {
      data, users, transactions, referrals, campaigns,
      stats: {
        students: students.length,
        activeTasks: data.tasks.filter((t) => t.active).length,
        totalTasks: data.tasks.length,
        pendingReviews: data.submissions.filter((s) => s.status === 'pending').length,
        approvedCredits: sumBy('approved'), pendingCredits: sumBy('pending'),
        referralsTotal: referrals.length, referralsVerified: referrals.filter((r) => r.status === 'verified').length,
        budget: sum(campaigns.map((c) => ({ reward: c.budget }))),
        remaining: sum(campaigns.map((c) => ({ reward: c.remaining })))
      }
    };
  }

  function reset() { local.removeItem(STORAGE_KEY); session.removeItem(SESSION_KEY); }

  EC.store = {
    read, currentUser, login, logout, register, referralsFor, summaryFor, campaignStats,
    tasksFor, submitTask, review, createTask, toggleTask, deleteTask, deleteCampaign,
    adminData, reset,
    get persistent() { return persistent; }
  };
})();
