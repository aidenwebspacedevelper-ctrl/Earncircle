/* Fictional sample data. Every person, sponsor and number here is invented. */
window.EC = window.EC || {};

EC.CONFIG = {
  STORAGE_KEY: 'earncircle.demo.v1',
  SESSION_KEY: 'earncircle.session.v1',
  REFERRAL_REWARD: 25,
  CATEGORIES: ['Study Skills', 'Surveys', 'Digital Skills', 'Wellbeing', 'Campus Life']
};

EC.seed = function () {
  const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const task = (id, campaignId, category, title, minutes, reward, description, instructions) =>
    ({ id, campaignId, category, title, minutes, reward, description, instructions, active: true });

  return {
    version: 1,
    users: [
      { id: 'u_sam', role: 'student', name: 'Sam Sample', email: 'sam@student.example', refCode: 'SAM-7K2Q', joined: ago(30) },
      { id: 'u_riley', role: 'student', name: 'Riley Placeholder', email: 'riley@student.example', refCode: 'RIL-4M9X', joined: ago(12) },
      { id: 'u_jordan', role: 'student', name: 'Jordan Demo', email: 'jordan@student.example', refCode: 'JOR-8P3D', joined: ago(8) },
      { id: 'u_admin', role: 'admin', name: 'Demo Admin', email: 'admin@earncircle.example', refCode: null, joined: ago(60) }
    ],
    campaigns: [
      { id: 'c_notes', name: 'Smarter Study Week', sponsor: 'Paperplane Notes (fictional)', budget: 2000 },
      { id: 'c_bites', name: 'Campus Voices', sponsor: 'Imaginary Bites Co. (fictional)', budget: 1200 },
      { id: 'c_code', name: 'First Steps Online', sponsor: 'Pretend Pixel Lab (fictional)', budget: 1500 }
    ],
    tasks: [
      task('t_plan', 'c_notes', 'Study Skills', 'Build a one-week study plan', 20, 60,
        'Plan your study week and tell the sponsor which part was hardest to schedule.',
        ['List your subjects and deadlines.', 'Block at least five study sessions.', 'Summarise your plan in 2–3 sentences.']),
      task('t_snack', 'c_bites', 'Surveys', 'Campus snack habits survey', 5, 20,
        'Answer three questions about what you eat between classes.',
        ['How often do you buy snacks on campus?', 'What matters most: price, health or speed?', 'Suggest one snack you would like to see.']),
      task('t_html', 'c_code', 'Digital Skills', 'Write your first web page', 30, 90,
        'Create a tiny HTML page about a hobby and describe what you learned.',
        ['Create a file with a heading, paragraph and list.', 'Open it in your browser.', 'Describe one thing you learned.']),
      task('t_break', 'c_bites', 'Wellbeing', 'Try a screen-free study break', 15, 25,
        'Take a short break away from screens and reflect on how it felt.',
        ['Put your devices away for 10 minutes.', 'Stretch, walk or rest.', 'Write a short reflection.']),
      task('t_flash', 'c_notes', 'Study Skills', 'Create ten revision flashcards', 25, 50,
        'Make flashcards for a topic you are studying.',
        ['Pick one topic.', 'Write ten question-and-answer pairs.', 'Share your topic and two example cards.']),
      task('t_club', 'c_bites', 'Campus Life', 'Suggest a student club event', 10, 30,
        'Pitch an event idea that would bring students together.',
        ['Name your event.', 'Say who it is for.', 'Explain the idea in a few sentences.']),
      task('t_safe', 'c_code', 'Digital Skills', 'Online safety check-up', 10, 35,
        'Review your account security habits using a short checklist.',
        ['Check that you do not reuse passwords.', 'Review one app’s privacy settings.', 'Describe one improvement. Never share any password.'])
    ],
    submissions: [
      { id: 's1', userId: 'u_sam', taskId: 't_snack', reward: 20, status: 'approved', note: 'I buy snacks twice a week and care most about price.', submittedAt: ago(9), reviewedAt: ago(8), feedback: 'Clear answers.' },
      { id: 's2', userId: 'u_sam', taskId: 't_plan', reward: 60, status: 'approved', note: 'Planned six sessions. Fitting in maths revision was hardest.', submittedAt: ago(6), reviewedAt: ago(5), feedback: 'Great detail.' },
      { id: 's3', userId: 'u_sam', taskId: 't_break', reward: 25, status: 'pending', note: 'I took a walk and felt more focused afterwards.', submittedAt: ago(1), reviewedAt: null, feedback: '' },
      { id: 's4', userId: 'u_sam', taskId: 't_club', reward: 30, status: 'rejected', note: 'A party for everyone.', submittedAt: ago(4), reviewedAt: ago(3), feedback: 'Please describe the idea in a few sentences.' },
      { id: 's5', userId: 'u_riley', taskId: 't_flash', reward: 50, status: 'pending', note: 'Topic: cell biology. Q: What makes most ATP? A: Mitochondria.', submittedAt: ago(2), reviewedAt: null, feedback: '' },
      { id: 's6', userId: 'u_jordan', taskId: 't_html', reward: 90, status: 'pending', note: 'Made a page about cycling. I learned how lists are nested.', submittedAt: ago(1), reviewedAt: null, feedback: '' },
      { id: 's7', userId: 'u_riley', taskId: 't_snack', reward: 20, status: 'approved', note: 'Rarely; health matters most; I would like fruit cups.', submittedAt: ago(10), reviewedAt: ago(9), feedback: '' }
    ],
    referrals: [
      { id: 'r1', referrerId: 'u_sam', inviteeId: 'u_riley', joinedAt: ago(12) },
      { id: 'r2', referrerId: 'u_sam', inviteeId: 'u_jordan', joinedAt: ago(8) }
    ]
  };
};
