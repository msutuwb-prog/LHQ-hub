/* LHQ's card sets as agreed in the card text doc (18–19 Dec 2026): the five programmes, About LHQ, and staff onboarding
   (everyone, tutors, and one set per role). Looks: A bright and playful (cream), B bold blocks (navy, cream or gold), C simple
   illustrations; questions are look D. The Director edits every word in Settings › Cards; these are the starting text.
   A card: {look, tone (B: navy|cream|gold), k (kicker), t (title), big (a big figure), u (its unit), x (text: "- " list, "1. " steps,
   **bold**), ic (C: an icon), kind ("org": who's who drawn from People)}. */
(function(){
  const A = (k, t, x, o) => Object.assign({look: 'a', k, t, x}, o || {});
  const B = (k, t, x, o) => Object.assign({look: 'b', tone: 'navy', k, t, x}, o || {});
  const C = (ic, t, x, o) => Object.assign({look: 'c', ic, k: '', t, x}, o || {});
  const Q = (q, a) => ({q, a});
  const ASK = '**Ask for a quote.**';
  const SETS = {
    t2t: {n: 'Term to Term', aud: 'fam', prog: 't2t', cards: [
      A('Term to Term', 'Tuition alongside school, all year', 'Cambridge tuition through the school year. One-to-one or in a class, in person or online.'),
      A('Who it’s for', 'Year 5 to 13', 'Students doing Checkpoint, IGCSE or A Level who want steady help through the school year.', {big: '5–13', u: 'Years'}),
      A('How you start', 'Four steps', '1. Fill in Getting started: your school results and the topics you’ve covered.\n2. Your tutor meets you and recommends how many sessions you need.\n3. You get a workplan, a timetable and a quote.\n4. Your first 3 sessions: a Learn & Study session, an English assessment and a Maths assessment.'),
      A('Your sessions', '3 or more a week', 'In each subject, for most students. Your tutor and the Tuition Coordinator recommend the number for you. Each session is 50 minutes.', {big: '50', u: 'min'}),
      A('We check it’s working', 'After week 1 and week 4', 'We check your plan and change it if it isn’t working.'),
      A('Reviews and tests', 'After each topic', '- ARS + SRA reviews, spaced 2, 5, 14 and 45 days apart\n- A weekly test when the planned content is done\n- A monthly test after a block of topics'),
      A('School results matter', 'Before and after', 'We ask for your latest school results before you start, then your midterm and end-of-term results. They show whether LHQ’s tuition is working.'),
      A('Holidays and missed sessions', 'Paused, then made up', '- Tuition pauses in the school holidays and starts again after\n- A missed session is made up later'),
      A('What parents get', 'Always in the know', '- A monthly report with your tutor’s comments and advice\n- A call from your tutor after it\n- Progress in the Hub any time\n- Payments on the dates on your quote\n' + ASK)],
      qs: [Q('How many sessions does my child need?', 'Your tutor recommends it after meeting them, and the Tuition Coordinator approves it. Most students have **3 or more a week** in a subject.'),
        Q('What if my child misses a session?', 'It’s made up later. Tell LHQ as early as you can; an absence with **less than 6 hours’ notice counts as taught**.'),
        Q('Can I meet my child’s tutor?', 'Yes, **by appointment**. Formal meetings with the tutor are booked through LHQ.'),
        Q('Does tuition carry on in the holidays?', 'Term to Term pauses and starts again after. **Holiday Tuition** runs in the holidays, with its own quote.'),
        Q('Why do you need school results?', 'To compare before and after, so you can see whether LHQ is making a difference.'),
        Q('How do I pay?', 'On the dates on your quote, by bank transfer to LHQ’s NBM account or by Airtel Money.'),
        Q('Can I see how my child is doing?', 'Yes. The Hub shows sessions, test marks and whether each SRA was handed in on time. **The monthly report and the call** follow each month.')]},
    fast: {n: 'Fast Track', aud: 'fam', prog: 'fast', cards: [
      B('Fast Track', 'The whole syllabus in 4 months', 'IGCSE or A Level, in person or online. A new group starts every month.', {big: '4', u: 'months'}),
      B('Who it’s for', 'Finish fast', '- Resit students\n- External and private candidates\n- Students who want to finish early\n- Students not attending school', {tone: 'gold'}),
      C('tcal', '4 months, start to exam', '1. Month 1\n2. Month 2\n3. Month 3\n4. Month 4\n5. Exam Drill, booked separately\n6. The exam', {kind: 'path'}),
      B('Small groups', 'Up to 10 per subject', 'Sessions a week follow the syllabus plan, so the whole syllabus is covered in 4 months.', {big: '10', u: 'max', tone: 'cream'}),
      B('More reviews', 'Closer together', 'Fast Track moves quickly, so you review more often: ARS + SRA after 1, 3, 7, 14, 30 and 60 days.'),
      B('Tested', 'Every week and month', '- A weekly test when the planned content is done\n- A monthly test after a block of topics', {tone: 'gold'}),
      B('Missed a session?', 'A one-to-one make-up', 'If you fall behind the plan, extra sessions are added, and these are paid.', {tone: 'cream'}),
      B('Your exam entry', 'You register, we advise', 'LHQ advises you on registering for the exam; you register yourself. Parents get a monthly report and a call. ' + ASK)],
      qs: [Q('When can I start?', 'At the **next monthly intake**. The last group of the year ends in March, ready for the May/June exams.'),
        Q('Is it one-to-one?', 'No. Fast Track runs in **groups of up to 10** per subject. A missed session is made up one-to-one.'),
        Q('Does LHQ register me for the exam?', 'No. LHQ advises you on where and how; **you register yourself**.'),
        Q('What happens after the 4 months?', 'We recommend **Exam Drill**: timed past papers before the exam. It’s booked separately.'),
        Q('What if I fall behind?', 'Your tutor and the Tuition Coordinator add extra sessions so you finish. **Extra sessions are paid.**')]},
    hol: {n: 'Holiday Tuition', aud: 'fam', prog: 'hol', cards: [
      C('calendar', 'Holiday Tuition', 'Make the school holidays count: the hard topics before exams, or a head start on next term.'),
      C('students', 'Who it’s for', '- Exam classes, on the hardest topics\n- Other Years, learning ahead\n- Term to Term students, with a separate holiday quote\n- Boarders and students who only come in the holidays'),
      C('students', 'Small groups, set topics', 'Groups of up to 10 per subject. LHQ sets each group’s topics. Each session is 45 minutes.', {big: '10', u: 'max'}),
      C('mfocus', 'Morning or afternoon', '- Morning group: 8:00 to 12:00\n- Afternoon group: 13:00 to 17:00'),
      C('tsra', 'Reviews don’t stop when the holiday does', 'After each topic: ARS + SRA, spaced 2, 5, 14 and 45 days apart. Reviews after the holiday are done at school, from a printed pack with mark schemes, and marked by you.'),
      C('mcal', 'Missed a session?', 'If a tutor is free, you catch up before the holiday ends. If not, the session moves to your next tuition period, or it’s refunded.'),
      C('mrep', 'At the end', 'Parents get a final report. ' + ASK)],
      qs: [Q('We already do Term to Term. Is this included?', 'No. Holiday Tuition has **its own quote**, because Term to Term pauses in the holidays.'),
        Q('What happens to reviews after the holiday?', 'Your child takes a **printed pack** to school and marks it with the mark schemes. These marks are kept as self-marked and don’t change their LHQ averages.'),
        Q('Is there a report?', 'Yes, **one final report** at the end of the holiday.'),
        Q('What if a session is missed?', 'It’s caught up if a tutor is free; otherwise it **moves to the next tuition period or is refunded**.')]},
    drill: {n: 'Exam Drill', aud: 'fam', prog: 'drill', cards: [
      B('Exam Drill', 'Practise the real thing', 'Timed past papers and topical papers before your exam. Checkpoint, IGCSE and A Level.'),
      B('When it runs', 'Before the exams', '- Straight after Fast Track\n- The last school holiday before the exams\n- Weekends, 1 to 2 months before exams', {tone: 'gold'}),
      B('Under exam conditions', 'Every paper timed', 'Like the real exam. Groups of up to 20.', {big: '20', u: 'max', tone: 'cream'}),
      B('Answers straight away', 'Worked solutions', 'Right after each paper. Your marks and grade within 2 days.', {big: '2', u: 'days'}),
      B('Learn from the mistakes', 'Together', 'Your tutor goes through the most common mistakes with the group.', {tone: 'gold'}),
      B('Your grades', 'In the Hub as they come', 'Each grade shows in the Hub within 2 days. ' + ASK, {tone: 'cream'})],
      qs: [Q('Does Exam Drill teach new topics?', 'No. It’s **practice on papers**. Students who still need teaching should do Fast Track or Term to Term first.'),
        Q('How soon do we see the grade?', '**Within 2 days** of each paper, in the Hub. Worked solutions come straight after the paper.'),
        Q('Is there a final report?', 'No. Each grade shows in the Hub as it comes.'),
        Q('Are there SRAs in Exam Drill?', 'No. **The papers and their feedback** are the practice.')]},
    mara: {n: 'Marathon', aud: 'fam', prog: 'mara', cards: [
      A('Marathon', 'Pick a topic, learn it in a weekend', 'IGCSE Maths, Chemistry and Physics. Weekend sessions on single topics, in person or online.'),
      A('Weekends only', 'Saturday and Sunday', '- Saturday 8:00 to 15:00\n- Sunday 10:00 to 15:00\n- 50-minute sessions, a 10-minute break between', {big: '50', u: 'min'}),
      A('Small groups', 'Up to 10 a session', 'In person and online run at the same time, with different tutors and topics.', {big: '10', u: 'max'}),
      A('Learning, not testing', 'No test in the session', 'Sessions teach the topic.'),
      A('Booking is easy', 'Book in 3 steps', '1. Pick your topics from the timetable for the month’s weekends.\n2. Pay for them together. Paying holds your place.\n3. You’re confirmed, and the sessions show in your calendar.'),
      A('Keep it', 'With review packs', 'ARS + SRA with model answers, sold separately. You mark them yourself, spaced 2, 5, 14 and 45 days after each topic.'),
      A('Can’t come?', 'Tell LHQ before Friday 18:00', 'Swap to the same topic on a later weekend in the month paid for, in person, or to an online session on it. After that, there’s no swap or refund.'),
      A('One payment a month', 'Book the month', 'Book a month’s weekends and pay once. Topics added later are a separate payment. ' + ASK)],
      qs: [Q('Can I book just one session?', 'Yes. **One-off sessions are fine.**'),
        Q('Is there a test?', 'No. Marathon sessions are for learning. The review packs, if you buy them, are your practice.'),
        Q('Who marks the review packs?', '**You do**, with the model answers. Self-marked scores are kept separately and don’t count in LHQ averages.'),
        Q('I can’t make my session.', 'Tell LHQ **before Friday 18:00** to swap to the same topic on a later weekend, or online. After that, there’s no swap or refund.'),
        Q('Are other subjects coming?', 'Maths, Chemistry and Physics come first. More subjects follow when tutors are in place.')]},
    about: {n: 'About LHQ', aud: 'all', cards: [
      B('Our story', 'Learners needed more than subject instruction.', 'Our founder, Wanangwa Msutu, established a tutoring initiative to make learning support more accessible, organised and flexible. It grew into a learning and development organisation with structured programmes, services and resources.', {tone: 'cream', more: 'story'}),
      B('Our vision', 'To empower learners by connecting them with expert guidance, supportive resources, and pathways for continuous growth.', '', {tone: 'cream', quote: 1}),
      B('Our mission', 'To offer tailor-made learning solutions that enable learners to build the skills and confidence needed to thrive in a changing world.', '', {quote: 1}),
      B('Our values · 1 of 4', 'Innovation', 'We embrace creativity and technology to deliver relevant, forward-thinking learning. Continuous improvement drives how we serve our learners and partners.', {tone: 'cream', ic: 'settings', big: '1'}),
      B('Our values · 2 of 4', 'Collaboration', 'Progress happens together. We build strong partnerships with schools, institutions, professionals and individuals, and work closely with learners and parents on solutions that inspire success.', {ic: 'students', big: '2'}),
      B('Our values · 3 of 4', 'Empowerment', 'We equip learners with the skills, knowledge and confidence to own their academic and professional journeys. Every service we provide is designed to unlock individual potential.', {tone: 'cream', ic: 'mprog', big: '3'}),
      B('Our values · 4 of 4', 'Accountability', 'We do what we say, on time and on record. Every session, review and promise can be checked.', {tone: 'gold', ic: 'mprac', big: '4'})],
      story: 'The story of LHQ Learning Solutions began with a simple observation: accessing reliable and structured learning support in Malawi was not always easy. Learners often needed more than subject instruction — they needed guidance, relevant resources and opportunities to develop the skills and habits that would enable them to learn effectively and independently.\n\nRecognising this need, our founder, Wanangwa Msutu, established a tutoring initiative with the aim of making learning support more accessible, organised and flexible.\n\nAs the initiative grew, so did our understanding of the diverse and evolving needs of learners. It became increasingly clear that meaningful learner support extended beyond tuition to encompass academic guidance, personal and skills development, and opportunities for continuous growth.\n\nThis understanding shaped the evolution of LHQ Learning Solutions into a broader learning and development organisation dedicated to designing and delivering structured programmes, services and resources that support and enrich the learning experience.\n\nToday, we remain guided by the belief that inspired our beginnings: learning is a lifelong journey, and the right support, guidance and resources can empower individuals to realise their potential at every stage of their learning.',
      qs: []},
    staff: {n: 'Staff onboarding · everyone', aud: 'staff', role: 'all', cards: [
      B('Welcome', 'Welcome to LHQ', 'LHQ Learning Solutions is a learning and development organisation. These cards show how we work and what we expect. Read them in your first week.'),
      {look: 'set', set: 'about'},
      C('tc', 'Who’s who', '', {kind: 'org'}),
      B('How we teach', 'The LHQ Learn & Study System', 'Every student follows it: learn and complete a topic, then ARS + SRA reviews until it’s Secure. The Learn & Study cards explain it; every staff member reads them.', {tone: 'gold'}),
      C('home', 'Your day at the centre', '- Sign in at the gate when you arrive\n- Dress code: business casual\n- Phones away during sessions\n- Start and end every session on time'),
      B('Professional, always', 'With students', '- Keep a professional relationship at all times\n- No private chats with students\n- No photos or posts of students without consent'),
      B('Parents go through LHQ', 'All contact', 'The one exception is your monthly call after the report. Formal meetings with parents are by appointment, booked through LHQ.', {tone: 'cream'}),
      B('Confidential', 'It stays inside LHQ', 'Students’ marks, fees and family details stay inside LHQ. Don’t share them, even with other families.'),
      C('docs', 'LHQ’s resources', 'Guides, SRAs, ARS and all LHQ content belong to LHQ. The Content Coordinator handles printing. Never share them outside LHQ.'),
      C('lsc', 'Rooms and visitors', '- Leave the room tidy and return materials\n- Report anything broken\n- Visitors and parents sign in at the gate'),
      B('Online sessions', 'The rules', '- Camera on\n- A quiet space\n- LHQ’s links only', {tone: 'gold'}),
      B('Messages', 'Within 2 hours', 'Reply to work messages within 2 hours in working hours. Urgent: reply straight away.', {big: '2', u: 'hours', tone: 'cream'}),
      C('mcal', 'Away or on leave', '- Email the Tuition Coordinator, copying the Director\n- Planned leave: 2 weeks’ notice\n- Ill: tell us as soon as you can\n- Mark yourself away in the Hub once it’s approved')],
      prompts: ['What stood out for you?', 'What will you do differently?', 'What’s still unclear?'], qs: []},
    tutor: {n: 'Staff onboarding · tutors', aud: 'staff', role: 'tutor', cards: [
      B('Welcome, tutor', 'Remembered at the exam', 'At LHQ, a good session isn’t enough. Students have to remember the topic at the exam. These cards show how you make that happen.'),
      C('mfocus', 'Your day', '1. Arrive by 7:45\n2. Sign in at the gate\n3. Teach\n4. Log every session\n5. Send your daily report before you leave'),
      C('teach', 'A good LHQ session', '1. Quick recall of the last topic\n2. Teach with the LHQ guide\n3. Practice questions\n4. Topic finished? Hand out the ARS + SRA'),
      B('Guides', 'Out the day before', 'Starting a new topic tomorrow? The student gets its guide today, to read ahead.', {tone: 'cream', hide: 'mara'}),
      B('SRAs are the homework', 'Given the session before', 'Give each SRA the session before its review. It’s due the next day. Mark the ARS with its marking guide, objective by objective, and the SRA with its mark scheme.', {tone: 'gold', hide: 'mara'}),
      B('Act on weak topics', 'A follow-up', 'A low score gets a reteach, a retest or a take-home sheet. The reviews carry on as planned.'),
      C('mprac', 'Log every session', 'Log each session in the Hub before your daily report, the same day. The student confirms it; LHQ settles any dispute. A session that isn’t logged counts as not taught.'),
      B('New students', 'Placed within 3 days', 'Their latest results, weak topics, and the sessions and target grade you recommend. Check the drafted workplan and send it to the Tuition Coordinator.', {big: '3', u: 'days', tone: 'cream', hide: 'mara'}),
      C('ask', 'Parents', 'After each monthly report, call the parent. All other contact with parents goes through LHQ.', {hide: 'mara'}),
      B('Can’t teach?', '12 to 24 hours ahead', 'Email the Tuition Coordinator, copying the Director. The session becomes a make-up.', {tone: 'gold'}),
      B('How you’re measured', 'Your KPIs', '- Students on track\n- Session rating\n- Observation\n- Flagged scores with an intervention'),
      C('activity', 'Observations', 'Once a month the Tuition Coordinator sits in on one of your sessions and scores it against LHQ’s observation criteria.'),
      B('Content', 'You write, the Content Coordinator reviews', 'Guides, SRAs and ARS sheets. Each one is reviewed before it’s published.', {tone: 'cream'})],
      prompts: ['What stood out for you?', 'What will you do differently in your sessions?', 'What’s still unclear?'], qs: []}};
  const ROLE = (id, n, job, own, meas, with_) => { SETS[id] = {n: 'Staff onboarding · ' + n, aud: 'staff', role: id, cards: [
    B('Your job', n, job), B('What you own', 'Yours', own.map(x => '- ' + x).join('\n'), {tone: 'gold'}), B('How you’re measured', 'Your measures', meas.map(x => '- ' + x).join('\n'), {tone: 'cream'}), B('Who you work with', 'Together', with_)], qs: []}; };
  ROLE('tc', 'Tuition Coordinator', 'Every student is placed well, taught well, and stays on plan.', ['Intake: placement, plan approval, the first-week check and the 4-week review', 'Tutor leave, and cover', 'Complaints about tutoring, end-of-tuition reviews and renewals', 'A monthly observation of each tutor'], ['Students on plan', 'Renewal rate', 'Observations on time', 'Complaints answered in time'], 'Tutors report to you. Admin handles make-ups and timetable changes. You report to the Director.');
  ROLE('lsc', 'L&S Coordinator', 'Every student uses the Learn & Study System, and keeps using it.', ['The 2 intro sessions with each new student: “Your part” and the start kit', 'Check-ins every 2 weeks, or weekly when a student is slipping', 'Habits notes to families', 'The free Study Smart session'], ['SRAs on their day', 'ARS with every SRA', 'Topics reaching Secure', 'Check-ins on time'], 'Tutors and the Tuition Coordinator. You send them what you see; changes to a student’s review spacing go to the Tuition Coordinator.');
  ROLE('content', 'Content Coordinator', 'Every subject and topic LHQ teaches has its content, checked and ready.', ['Reviewing tutors’ content before it’s published', 'The gap list: topics with no guide, SRA or ARS', 'Giving content to tutors, with deadlines', 'Printing SRAs, ARS sheets and guides'], ['Gaps closed each month', 'Content delivered on time', 'Reviews done in time'], 'Tutors write; you review. You report to the Director.');
  ROLE('admin', 'Admin', 'Families get quick answers and the right paperwork, and the timetable runs.', ['Walk-in and phone enquiries, consultations and visits', 'Quotes, invoices and payment reminders', 'Make-ups and timetable changes', 'Parent questions, and the daily report'], ['Enquiries answered in time', 'Quotes sent in time', 'Enquiries that become students', 'Daily report on time'], 'The BDO handles marketing leads. The Accountant records payments. You report to the Director.');
  ROLE('accountant', 'Accountant', 'Every kwacha in and out is recorded the day it moves.', ['Recording receipts and confirming payments', 'Daily balances: NBM, Airtel Money and TNM Mpamba', 'Payslips and spending records', 'Monthly figures for the Director and the board'], ['Payments confirmed the same day', 'Balances logged every day', 'Payslips ready on time', 'Monthly figures ready on time'], 'Admin sends invoices; you confirm what’s paid. You report to the Director.');
  ROLE('bdo', 'Business Development Officer', 'New families find LHQ, and leads become students.', ['Marketing leads, followed up until they enrol', 'Finding students: schools, events and referrals', 'Social media and campaigns', 'Partnerships with schools and extracurricular partners'], ['New students from your leads', 'Marketing return', 'Partnerships signed', 'Posts and campaigns on schedule'], 'Admin handles walk-ins and calls. You report to the Director.');
  const ORDER = ['about', 't2t', 'fast', 'hol', 'drill', 'mara', 'staff', 'tutor', 'tc', 'lsc', 'content', 'admin', 'accountant', 'bdo'];
  (typeof window !== 'undefined' ? window : globalThis).CARDSETS = {SETS, ORDER};
})();
