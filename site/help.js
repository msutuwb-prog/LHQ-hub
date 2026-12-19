/* Help (Mockup 37d, agreed 6–7 Dec): Welcome to LHQ (the LHQ Learn and Study System, the same for everyone, then Your part for
   each account), the welcome tour, Getting started, the ? beside each page title, Help and FAQ for each account, and Words we use.
   This file holds LHQ's own text and the plain functions; the Director's edits are saved in the Hub (kv lhq_help) and
   replace a section here. Fill-ins in {braces} always show the current Settings. Shared by the page and the server. */
(function(root){
  const KINDS = [['student', 'Students'], ['parent', 'Parents'], ['tutor', 'Tutors'], ['admin', 'Admin'], ['accountant', 'Accountant'], ['tc', 'Tuition Coordinator'], ['lsc', 'L&S Coordinator'], ['bdo', 'BDO'], ['content', 'Content Coordinator'], ['advisor', 'Advisor'], ['director', 'Director']];
  const ACCEPT = ['student', 'parent'];   // these tick "I understand my part"; staff are shown it
  const kindOf = p => { p = p || {}; const P = p.perms || [];
    if(p.role === 'director') return 'director'; if(['tutor', 'student', 'parent'].includes(p.role)) return p.role;
    if(P.includes('lsc')) return 'lsc'; if(P.includes('tcoord')) return 'tc'; if(P.includes('advisor')) return 'advisor';
    if(P.includes('content') && !P.includes('quotes') && !P.includes('receipts')) return 'content';
    if(P.includes('acct')) return 'accountant'; if(p.role === 'bdo' || (P.includes('bdo') && !P.includes('quotes') && !P.includes('receipts'))) return 'bdo'; return 'admin'; };

  /* ---------- LHQ's text ---------- */
  const SYS = {v: 1, items: [
    {t: 'Learn', s: 'Students learn each topic in their sessions. The session where a topic is finished is its Learning Day.', m: 'The tutor marks the topic finished in that session. Every review date is counted from that day.'},
    {t: 'Review', s: 'An Active Recall Sheet (ARS) and a Spaced Repetition Assessment (SRA) on the Learning Day and after {spacing} days.', m: 'That is {reviews} reviews; the Learning Day is Review 1. The ARS: write everything you remember about the topic, without notes. The same ARS at every review. The SRA: questions on the topic, a different one at each review (SRA 1 to {reviews}). Each is due the day after its date, and dates never move. The tutor marks them; where no tutor is there (at school, Marathon), the student marks their own. After Review {reviews}: {secure}% or more and the topic is Secure. Below that, a follow-up and an extra review 30 days later. Secure topics come back before exams.'},
    {t: 'Plan', s: 'Students plan their week and log their focus time.', m: 'A study plan each week, built around sessions and review dates. Students without a phone use a paper planner.'},
    {t: 'Report', s: 'Daily and weekly reports, and a check-in every 2 weeks.', m: 'Tutors send a short daily report on session days; students confirm each session, with an optional rating; parents get a weekly report. The Learning & Study Coordinator checks in every 2 weeks, weekly when a student is slipping.'}]};

  /* Your part: lines, or numbered steps (t and s) */
  const PART = {
    student: {v: 1, items: ['Do the Active Recall Sheet (ARS) from memory and the Spaced Repetition Assessment (SRA) on its date: ARS + SRA', 'Hand both in the next day. Late? Say why', 'No tutor there (school, Marathon)? Mark your own', 'Confirm your sessions after each one', 'Plan your week and log your focus time', 'Tell LHQ before you miss a session'].map(t => ({t}))},
    parent: {v: 1, items: ['A quiet study time at home on review days', 'Check the weekly report', 'Make sure sheets go back the day after their date', 'Pay on the dates on your invoice', 'Tell LHQ before {child} misses a session'].map(t => ({t}))},
    tutor: {v: 1, items: [
      {t: 'Teach', s: 'Teach the topics on the tuition card. Mark a topic finished in the session it is completed: that day is its Learning Day (Review 1). Log every session the same day.'},
      {t: 'Give', s: 'Give the Active Recall Sheet (ARS) and Spaced Repetition Assessment (SRA) at your last session before each review date. Couldn\'t? Move the date and say why.'},
      {t: 'Score and intervene', s: 'Mark them the day they come in, or the next day; ARS and SRA scored separately. Marks falling? Reteach, retest or a take-home sheet.'},
      {t: 'Report', s: 'Send your daily report before you leave.'}]},
    admin: {v: 1, items: ['Clear Needs attention every day', 'Record payments the day they arrive', 'Confirm make-ups within a day', 'Tell families of every change', 'Keep student and parent details up to date'].map(t => ({t}))},
    accountant: {v: 1, items: ['Record money in and out the day it happens', 'Match the bank statement every month', 'Work out tutor pay from the logs each month', 'Keep receipts and requisitions filed'].map(t => ({t}))},
    tc: {v: 1, items: ['Check tutors start and finish on time', 'Observe each tutor; review them every month', 'Follow up SRAs that are late or unmarked', 'Decide spacing changes once the Director hands them over', 'Sort clashes and make-ups with the admin'].map(t => ({t}))},
    lsc: {v: 1, items: ['Take each new student through Welcome to LHQ in their first session', 'Check in with each student every 2 weeks; weekly when slipping', 'Log every session with a student, with next steps', 'Check reports, SRAs and study plans are kept up', 'Suggest help changes where families get stuck'].map(t => ({t}))},
    bdo: {v: 1, items: ['Log every enquiry the day it comes in', 'Follow up on the date you set', 'Send your weekly report', 'Keep partner and school visits up to date'].map(t => ({t}))},
    advisor: {v: 1, items: ['Read the figures each month', 'Comment on any figure; the Director replies'].map(t => ({t}))},
    director: {v: 1, items: ['Decide what waits on you', 'Keep Settings and Help up to date', 'Check KPIs and Getting started'].map(t => ({t}))},
    content: {v: 1, items: ['Keep the content map current', 'Review each resource against its syllabus before it is used', 'Keep syllabus topic names one name everywhere', 'Follow up tutors who are writing'].map(t => ({t}))}
  };

  /* the tour (Mockup 40, approved 9 Dec): it lights up the real menu, one item at a time, then the Edit Home pencil. Each stop is
     [menu key, title, text]; a stop whose menu item isn't on this person's screen is skipped, so one list serves every layout.
     'new' is the sidebar's New, 'edit' the Home pencil, 'help' a closing card with nothing lit. */
  const help4 = ['help', 'Stuck?', 'Tap ? beside a page title, or Settings › Help. Ask LHQ reaches the office.'];
  const STAFFT = [['new', 'New', 'Make a quote, record a payment or add a student from any page.'], ['home', 'Home', 'Needs attention first, then today. Clear it from the top.'],
    ['students', 'Students', 'Every student: their card, sessions, SRAs, reports and payments.'], ['docs', 'Documents', 'Quotes, invoices and receipts. Accept a quote to make the invoice and the tuition card.'],
    ['business', 'Business', 'Money in, payments and what is owed.'], ['reports', 'Reports', 'How teaching and the business are going, week by week.'],
    ['teach', 'Teaching', 'Your own sessions and SRAs, if you teach.'], ['trk', 'Trackers', 'Printed review plans for students without a Hub account.'], ['tc', 'Tuition', 'Tutors, bookings, clashes and observations.'],
    ['lsc', 'Learn & Study', 'Each student\'s study habits, week by week.'], ['calendar', 'Calendar', 'Every session, make-up and move.'], ['tutors', 'Tutors', 'Every tutor: their students, times and pay.'],
    ['more', 'More', 'Everything else for your role, and Settings and Help.'], ['settings', 'Settings', 'Your password, notifications, appearance and Help.'],
    ['edit', 'Edit Home', 'Add, move or remove the cards on your Home. Getting started has a step for it.'], help4];
  const TOUR = {
    tutor: [['teach', 'Home', 'Today\'s sessions, sheets to give and collect, and anything waiting on you. Start here every day.'], ['tcal', 'Calendar', 'Your sessions and make-ups. Tap a session when it ends to log it.'],
      ['tsra', 'SRAs', 'The Hub works out the review dates. Give the sheets, mark them, tick them handed in.'], ['trep', 'Report', 'Your daily report before you leave. Most of it fills itself from what you logged.'],
      ['settings', 'Settings', 'Your password, notifications, appearance and Help.'], ['edit', 'Edit Home', 'Add, move or remove the cards on your Home.'], help4],
    student: [['me', 'Home', 'Today\'s reviews, your next sessions and anything LHQ needs from you.'], ['mprac', 'Practice', 'Your reviews, by day: ARS + SRA. Hand both in the next day.'],
      ['mcal', 'Calendar', 'Sessions, review days and make-ups.'], ['mprog', 'Progress', 'Scores and how each subject is going.'], ['more', 'More', 'Focus, habits, your plan, Settings and Help.'], help4],
    parent: [['me', 'Home', 'How {child} is doing this week: sessions, reviews handed in and notes from LHQ.'], ['mprog', 'Progress', 'How {child} is doing in each subject: topics taught and Secure, marks, sessions and reports.'],
      ['mpay', 'Payments', 'What is paid, what is due and when.'], ['mcal', 'Calendar', 'Sessions, review days and make-ups.'], ['more', 'More', 'Settings, Help and asking LHQ.'], help4],
    admin: STAFFT, accountant: STAFFT, tc: STAFFT, lsc: STAFFT, bdo: STAFFT, director: STAFFT,
    advisor: [['home', 'Home', 'Read every figure; comment on any of them.'], help4]
  };
  /* page tips (Mockup 40): the first time someone opens one of these pages, its help shows as up to 3 numbered pointers.
     PINS: where each pointer sits (a CSS selector per pointer; none = no pin, the text still shows) */
  const TIPS = {tutor: ['teach', 'teach/sra', 'teach/cal'], student: ['me', 'me/practice', 'me/calendar', 'me/progress'], parent: ['me', 'me/practice', 'me/calendar', 'me/payments'],
    staff: ['home', 'students', 'docs', 'calendar', 'biz']};
  const PINS = {home: ['.dcol .card,main .card:not(.hw-gs)', null, '[href="#edithome"]'], students: ['main .card .it.srow:not(.sh)', '.ph .acts .btn'], docs: ['.ph .acts .btn.n,.ph .acts .btn', 'main .card .it', null],
    calendar: ['main .card .it'], teach: ['main .card .it'], 'teach/cal': ['main .card .it'], me: ['main .card'], 'me/practice': [null, 'main .card .it'], 'me/progress': ['main .card .it']};
  const tipsFor = kind => TIPS[kind] || TIPS.staff;

  /* Getting started: setup steps open the setting (Go); work steps tick themselves the first time they happen */
  const STEP = {
    welcome: {t: 'The LHQ Learn and Study System', go: '#welcome'},
    tour: {t: 'Take the tour', go: 'tour'},
    push: {t: 'Turn on notifications', go: '#set/notifications'},
    install: {t: 'Add LHQ Hub to your home screen', go: '#set/appearance'},
    cards: {t: 'Choose your Home cards', go: 'cards', see: /^#edithome/},
    tlog: {t: 'Log your first session'}, tmark: {t: 'Mark your first SRA'},
    how: {t: 'Learn how it works', go: '#me/how', see: /^#me\/how/}, slog: {t: 'Log your first topic', go: '#me/own'},   // Study Tracker users (Mockup 49)
    ssra: {t: 'Do your first ARS and SRA'}, splan: {t: 'Plan this week', see: /^#me\/(focus|plan)/},
    prep: {t: 'Open the latest report', see: /^#me\/report/}, ppay: {t: 'Check your payment dates', see: /^#me\/payments/},
    aquote: {t: 'Make your first quote'}, arcpt: {t: 'Record a payment'}, amoney: {t: 'Open Money in', see: /^#biz\/(in|moneyin)/},
    tcobs: {t: 'Open Tuition', see: /^#tutors/}, llsc: {t: 'Open a student\'s Learn & Study page', see: /^#lsc\/./}, benq: {t: 'Open Enquiries', see: /^#enq/},
    dhelp: {t: 'Read Help content', see: /^#set\/helped/},
    howlhq: {t: 'How LHQ works', go: '#how'}
  };
  /* the tour first, then the Learn and Study System (Mockup 40); staff also choose their Home cards */
  const SETUP = ['tour', 'welcome', 'push', 'install'], STAFFS = ['tour', 'welcome', 'howlhq', 'cards', 'push', 'install'];
  const STEPS = {student: [...SETUP, 'ssra', 'splan'], parent: [...SETUP, 'prep', 'ppay'], tutor: [...STAFFS, 'tlog', 'tmark'], admin: [...STAFFS, 'aquote', 'arcpt'], accountant: [...STAFFS, 'arcpt', 'amoney'],
    tc: [...STAFFS, 'tcobs'], lsc: [...STAFFS, 'llsc'], bdo: [...STAFFS, 'benq'], content: [...STAFFS], advisor: ['tour', 'welcome'], director: [...STAFFS, 'dhelp']};

  /* page help: key is the address without # (the page, or page/section); for: which accounts ([] = all) */
  const pg = (key, fr, t, what, how, more) => ({id: key + ':' + (fr.join('.') || 'all'), key, for: fr, t, what, how, more: more || ''});
  const STAFF = ['director', 'admin', 'accountant', 'tc', 'lsc', 'bdo'];
  const PAGES = [
    pg('teach', ['tutor'], 'Home', 'Today\'s sessions, sheets to give and collect, and anything waiting on you.', ['Tap a session when it ends to log it: who came, the topics, and Finished this topic.', 'Give, Collect and Mark come from each student\'s review dates.', 'Couldn\'t teach? Open the session and say why. LHQ books the make-up with you.', 'Absent or cancelled: a make-up is owed.', 'Edit Home moves, removes or adds cards.'], 'Your calendar, reviews, daily report'),
    pg('teach/fu', ['tutor'], 'Follow-ups', 'Weak topics to reteach, retest or send home.', ['A result closes a follow-up: the retest, or the next SRA on the topic.', 'Overdue follow-ups show in Needs attention.'], ''),
    pg('teach/student', ['tutor'], 'Student', 'One student: sessions, topics and every review mark.', ['Lower than the review before: dropping. Tap a topic to follow it up.', 'The dark mark is where they should be today.'], ''),
    pg('teach/sra', ['tutor'], 'SRA tracker', 'The LHQ Learn and Study System uses spaced review: each topic\'s Active Recall Sheet (ARS) and a Spaced Repetition Assessment (SRA) on its Learning Day and after {spacing} days. A different SRA at each review (SRA 1 to {reviews}); the same ARS. The reviews belong to the student: if you take over a student, you take over their reviews.', ['Give the sheets at your last session before the review date.', 'The student does them on the date, or in the session when the date is a session day.', 'Mark them the day they are handed in, or the next day. ARS and SRA scored separately.', 'Due the day after the date. Not in by then: not handed in. Handed in later: late, with a reason. {excused} is excused. Dates never move.', 'Couldn\'t give it? Move the date yourself and pick why. It shows in your KPIs.', 'Given early, an SRA keeps its date.', 'Marking an earlier SRA? Change the date on the form.', 'After Review {reviews}: {secure}% or more and the topic is Secure. Below: a follow-up and an extra review 30 days later.', 'Secure topics come back once in the weeks before the subject\'s first paper: Run-up on the tracker. A new SRA, the same ARS.', 'When you mark, “What it says” reads the score: its band, where it falls in the reviews, the trend, and ARS against SRA.', 'A flagged score needs an intervention (one is suggested) or None needed with a reason. It becomes a follow-up that closes with the next result.', 'A comment is optional. The family sees it only when you switch on Share with the family.'], 'Trackers, follow-ups, Words we use'),
    pg('teach/report', ['tutor'], 'Daily report', 'Your report for each session day: what was taught, how each student did, and anything LHQ should know.', ['Send it before you leave.', 'One line per student is enough. Flag anything a parent should hear.'], ''),
    pg('teach/cal', ['tutor'], 'Calendar', 'Your sessions by day and week, with make-ups and moves.', ['Tap a session to open it.', 'Need to move one? Ask LHQ from the session. Book make-ups within 7 days.', 'Your times off go under Availability.'], ''),
    pg('trk', ['tutor', 'tc', 'lsc', 'director', 'admin'], 'Trackers', 'Printed review plans for students without a Hub account, and Marathon packs. The dates follow the LHQ spacing: {spacing} days.', ['+ New: the student, subject, first Learning Day and the topics in order.', 'Auto keeps each day to the fewest topics that still finish on time. Custom lets you pick.', 'Print: the tracker, a score sheet, a fill-in tracker and day by day.', 'Spacing changes are suggested on the tracker. The Director decides, or the Tuition Coordinator once switched over.', 'Spacing changed? Print the pack again. The old dates stay in the tracker\'s history.'], ''),
    pg('me', ['student'], 'Home', 'Today\'s reviews, your next sessions and anything LHQ needs from you.', ['Do today\'s reviews first: the ARS + SRA.', 'Tick a session to confirm it after it ends.'], 'Reviews, calendar, study plan'),
    pg('me', ['parent'], 'Home', 'How {child} is doing this week: sessions, reviews handed in and notes from LHQ.', ['Tap a card for the detail.', 'Something wrong? Ask LHQ.'], 'Reports, payments'),
    pg('me/practice', ['student'], 'Reviews', 'Your reviews, by day. Each topic comes back on its Learning Day and after {spacing} days.', ['On the day: the ARS first (write what you remember, no notes), then that review\'s SRA.', 'Tick it done. Hand both in the next day.', 'Late? Pick why. {excused} is excused.', 'No tutor there? Mark your own with the model answers.'], 'Your tracker, your scores'),
    pg('me/practice', ['parent'], 'Reviews', '{child}\'s reviews. Each topic comes back on its Learning Day and after {spacing} days.', ['Each review is due the day after its date.', 'Late ones show the reason {child} gave.'], ''),
    pg('me/calendar', ['student', 'parent'], 'Calendar', 'Sessions, review days and make-ups.', ['Tap a day for the detail.', 'Can\'t make a session? Tell LHQ from the session, before it starts.', 'Times can change. When they do, you get a message and the change shows here.'], 'Your phone\'s calendar'),
    pg('me/day', ['student'], 'Your day', 'Sessions, reviews and study blocks for the day.', ['Review blocks come from your reviews. Ticks here are the same as on Reviews.', 'Suggested blocks: change or delete any of them.', 'LHQ sessions are locked. Can\'t come? Tell LHQ.'], ''),
    pg('me/progress', ['student', 'parent'], 'Progress', 'Scores, habits and how each subject is going.', ['ARS and SRA scores are shown separately.', 'Secure: the last review at ARS {arsSecure}% and SRA {secure}% or more.'], ''),
    pg('me/payments', ['parent'], 'Payments', 'Everything you have paid LHQ and what is still due, by invoice.', ['Pay by bank transfer or mobile money, with the invoice number as the reference.', 'Send proof of payment on WhatsApp.', 'Your receipt appears here once LHQ confirms it.'], 'Instalments, statements, receipts'),
    pg('me/focus', ['student'], 'Focus', 'Plan your week and time your study.', ['Plan the week around sessions and review dates.', 'Start a focus round; it counts towards your week.'], ''),
    pg('home', ['director', 'admin', 'accountant', 'tc', 'bdo'], 'Home', 'Needs attention first, then today.', ['Clear Needs attention from the top.', 'Tap a card to open it.', 'Choose what shows: Edit Home.'], ''),
    pg('students', STAFF, 'Students', 'Every student, with their tuition and contacts.', ['Tap a student for their page.', 'New student: from an accepted quote, or Add student.'], ''),
    pg('docs', STAFF, 'Documents', 'Quotes, invoices, receipts and tuition cards, newest first.', ['New › Quote. Accept it to make the invoice and the tuition card.', 'Record a payment from the invoice; the receipt is made for you.', 'An invoice is cancelled, not deleted, so its number is never reused.'], ''),
    pg('calendar', STAFF, 'Calendar', 'Every session, make-up, meeting and leave, what you have to decide, and the master timetable.', ['Day: everyone\'s day, one tutor\'s free times (Book a make-up there), or a count per day for the week.', 'To decide: disputed sessions, make-ups to confirm, clashes and move requests. You only see the jobs that are yours in Who does what.', 'Master: the master timetable, groups and schools\' calendars.'], ''),
    pg('tutors', ['director', 'admin', 'tc'], 'Tuition', 'Tutors, bookings, sessions, clashes and make-ups.', ['Open a tutor for their sessions, KPIs and pay.', 'Make-ups to confirm sit at the top.'], ''),
    pg('lsc', ['lsc', 'director'], 'Learn & Study', 'Each student\'s habits: SRAs on time, ARS done, reports and study plans, week by week. You see SRAs, ARS, daily reports, study plans and focus time (weekly totals); marks only if switched on. Never health notes, money or tutors\' pay.', ['Slipping students come first.', 'Check in every 2 weeks; weekly when slipping.', 'Open a student to see each week and add a note.', 'A new student\'s start begins with their first tuition card. The steps are set in Settings › Learn & Study.'], ''),
    pg('lsc/log', ['lsc', 'director'], 'Log a session', 'Every session with a student: the kind, what they have done, a comment and next steps.', ['The Hub pre-ticks what it already knows. Change any tick.', 'Next steps go to the student or parent in their app, to the tutor\'s Today list, or to yours.', 'A step not done by its date shows on your Home as overdue.', 'Kinds, the checklist and Before you start are in Settings › Learn & Study.'], ''),
    pg('lsc/stu', ['lsc', 'director'], 'Student', 'Their habits week by week, next steps and every session.', ['Log a session after each one.', 'Tick a family\'s step here if they told you instead of ticking it in their app.'], ''),
    pg('set/lsset', ['director', 'lsc', 'tc'], 'Learn & Study settings', 'What counts, the getting started steps, Before you start, the session checklist and kinds of session.', ['The Director edits. The L&S and Tuition Coordinators suggest; the Director approves.', 'Before you start items for chosen subjects show only to students taking them.'], ''),
    pg('set/sraset', ['director'], 'SRAs', 'The Secure mark, the exam run-up, and the reasons a student can give for handing in late.', ['Tap a reason to excuse it: excused late hand-ins count as on time.', 'Run-up: each Secure topic comes back once in the weeks before the subject\'s first paper (from the student\'s target and the exam timetable).', 'Changes apply from the next time each page opens. Marks already given stay.', 'Reading scores: Strong, On track (from the Secure mark), Shaky and Weak, and the rules that flag a score.', 'Interventions: rename, describe or switch off any; your own close with the next SRA.', 'What families see: the average of the last 3 reviews, in your words.'], ''),
    pg('adv', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'The Plan and the Advisor', 'Budgets, the Latest forecast, funding and board actions.', ['On 1 September the Hub reminds you to freeze the new year. Who can edit the Plan is set in Business › Plan › Who sees the plan.', 'Only agreed and drawn items count in the Budget; planned ones show in the Latest forecast. Repayments are cash; interest is a cost.', 'The owner gets each one on their Today list. Open actions are listed in each board report until done.'], ''),
    pg('reports', ['director', 'admin', 'accountant', 'tc'], 'Reports', 'How teaching and the business are going, in four tabs.', ['This week: the week in four figures, and your weekly write-up.', 'Teaching: sessions this month for LHQ and each tutor (planned rises when a student is added; missed sessions are owed), Sessions owed, KPIs, SRAs.', 'Staff: daily reports and payslips. Downloads: the PDF reports and parent progress reports.'], ''),
    pg('activity', ['director'], 'History', 'Every change in the Hub, by whom. Search for a student, document or person.', ['Each document, student and payment also has its own History button.'], ''),
    pg('biz', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Business', 'Money in detail, in six tabs: Overview, Money in, Payments, Owed, Budgets, Balances.', ['Overview has Highlights, Profit & loss, Marketing return and Make a chart. Allocations are under Balances. Pipeline opens from Enquiries.', 'Repeating costs come back monthly. Confirm when paid.', 'Sessions a week starting at each hour, from current tuition cards.', 'A payment is split across its invoice\'s subjects by amount.', 'Not revenue or profit. Repayments go under Loan repayment.', 'Return = what the new students from a channel have paid so far ÷ what the channel cost in this period. "Renew" = of all students from that channel whose period has ended, how many continued.'], ''),
    pg('biz/allocations', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Allocations', 'Money in split into pots by percentage.', ['Split money in by percentage (e.g. tutor pay 40%, rent 15%, tax 7%). Each category draws from one, so you see what\'s left and what to move each month.'], ''),
    pg('biz/balances', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Balances', 'Each account\'s balance, entered by hand, against what the Hub expects.', ['Expected = the last balance entered + money in to that account − payments out of it since then. A gap usually means a receipt or payment wasn\'t recorded, or was recorded against another account.'], ''),
    pg('bank', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Bank statements', 'Lines read in from bank statement PDFs.', ['These are the starting rules from your NBM sample. Changing one saves your own list.'], ''),
    pg('set/kpi', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Tutor KPIs', 'What each tutor is measured on, the targets and the bonuses.', ['Weight decides how much a KPI counts when KPIs are added together. Switched-off KPIs keep their history.', 'Hub figures fill themselves in. A score the Director enters is typed each month under KPIs › Scores.', 'Approved lines appear on the payslip under Allowances and bonuses. A payslip already approved keeps what it had.'], ''),
    pg('set/features', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Features', 'Which parts of the Hub are switched on, and for whom.', ['Always on and not listed: sign-in, students, tuition cards, quotes, invoices, receipts, Settings. Switching something off deletes nothing.', 'Permissions decide what they may do; Settings › Features decides what exists for them.'], ''),
    pg('plan', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Plan', 'The five-year plan: students, fees, costs and steps.', ['The Hub fills in the streams from today\'s students, fees and sessions, and the running costs from Spending. Change any of it after.', 'Set a student\'s school on their details page. Your share of each school: release 3.'], ''),
    pg('enq', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Enquiries', 'Every enquiry, its source and follow-ups.', ['Source: LHQ (marketing, walk-ins, families we teach) or BDO (their visits, partners, events, contacts). Admin confirms it, then it\'s locked.', 'Every commission line names the student and the date they paid.'], ''),
    pg('enrol', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Enrolment', 'Programme enrolments and their instalments.', ['An enrolment is an invoice for a programme and period; instalments are payments on the same enrolment. A child in an activity who also does tuition is one person.'], ''),
    pg('set/timetables', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Timetables', 'Weekly patterns, breaks and moves.', ['Breaks and lunch apply every week from when you publish. They never count as sessions or pay.', 'Patterns fill in a quote\'s or invoice\'s timetable in one go. Tutors ask LHQ to move a session from their calendar; you approve it under Home › Move a session?'], ''),
    pg('owed', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Sessions owed', 'Which sessions are owed, and what happened to them: booked, taught or written off.', ['Book a make-up from an owed line; Settle shows when a card has ended or ends this week.', 'Behind pace = sessions they should have had by today, minus those had or missed. A session is worth its invoice line ÷ its sessions.', 'Brought in: the value of the sessions they taught (and absences under the notice time). Pay: their payslips for the months in these dates. Margin = brought in − pay. Cost us: sessions they caused that were credited, refunded or written off. Net = margin − cost us.'], ''),
    pg('schoolcal', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'School calendars', 'Each school\'s terms and holidays, and what LHQ does around them.', ['End: the card stops before the holiday; the sessions left are settled (credit or refund) or carried to the next card. Continue: the end date moves after the holiday and sessions resume when term starts. The family is told either way.', 'The BDO or admin enters each school\'s dates from its circular. The jobs go to whoever does them: holiday sessions to admin, marketing to the BDO.'], ''),
    pg('set/tcs', ['director', 'tc'], 'Terms and conditions', 'LHQ’s tuition terms, in sections, published as dated versions.', ['Edit a section: its text, programmes, who sees it and when it pops up.', 'Publish makes a new version. A published version never changes.', 'Families accept the version named on their quote. Who accepted shows the record.'], ''),
    pg('set/sandbox', ['director', 'admin', 'accountant', 'bdo', 'tc', 'advisor'], 'Sandbox', 'A copy of the Hub to try a plan on, never the real thing.', ['Years come from Years we teach, programmes from Programmes, tutors and staff are your real ones. Attendance, SRAs, enquiries, partners and costs use the usual demo rates.', 'An assumption is never applied to the real Hub. The Hub later shows what really happened next to it.', 'For a % measure the change is in points (85% + 3 = 88%); for a count it\'s a % of it.'], ''),
    pg('me/needs', ['student', 'parent'], 'Things to bring', 'What to have for sessions, for the subjects taken.', ['Tick each one when you have it.', 'The L&S Coordinator checks the list in the first session.'], ''),
    pg('master', ['director', 'admin', 'tc'], 'Master timetable', 'The same sessions as every student\'s and tutor\'s timetable.', ['Filter the view to see one tutor, subject, level, group or student.', 'View › Group shows only a group\'s sessions. A student in a group can still have their own extra sessions.', 'Dashed boxes are free.'], ''),
    pg('tc', ['tc', 'director'], 'Tuition Coordinator', 'Intake, students on plan, observations, concerns and card reviews.', ['Make-ups, disputes, timetable requests and tutors\' reports come to your Needs attention when the Director gives you those jobs (Settings › Who does what).'], ''),
    pg('tc/intake', ['tc', 'director'], 'Intake', 'New students from enquiry to their first 4 weeks.', ['Tap a student to move them on.', 'A late step turns red and goes to Needs attention.', 'After the 4-week review the student leaves Intake and shows under On plan.'], ''),
    pg('tc/plan', ['tc', 'director'], 'On plan', 'Every student\'s marks against their own Before LHQ.', ['Marks falling while the student keeps the Learn and Study System: the teaching or the plan (you).', 'Falling and not keeping it: the Learning & Study Coordinator.', 'Change is against each student\'s own Before LHQ, never ranked across schools.'], ''),
    pg('tc/obs', ['tc', 'director'], 'Observations', 'Sitting in on tutors\' sessions, and their scores.', ['The criteria are in Settings › Observations, to match your printed form.', 'The score feeds the tutor\'s KPIs.'], ''),
    pg('tc/cmp', ['tc', 'director'], 'Concerns', 'Concerns families raise about tuition.', ['Families raise them in their app: More › Raise a concern.', 'Complaints about money go to admin.'], ''),
    pg('tc/rev', ['tc', 'director'], 'Card reviews', 'Tuition cards coming to an end.', ['Reviews open 3 weeks before a card ends.', '“Agreed” goes to admin as a renewal quote to send.', '“Not continuing” asks why; the reason goes to your reports.'], ''),
    pg('content', [], 'Content', 'Guides, SRAs, ARS and more, by subject and topic.', ['Each box: approved out of the topics (or chapters) it is made for.', 'Tap a box to assign what is missing.'], ''),
    pg('content/reviews', [], 'Reviews', 'Content waiting on you.', ['To review: submitted and waiting for you, oldest first.', 'Changes: you asked for changes; the tutor is fixing them.', 'Done: approved, with your rating.'], ''),
    pg('content/tutors', [], 'Content tutors', 'Who is writing what.', ['Open: pieces assigned and not approved yet, so you can see who is overloaded.'], ''),
    pg('mara', STAFF, 'Marathon', 'Weekend Marathons: set-up, bookings, sessions and changes.', ['Families book on the booking page (share its link). Only published Marathons show there.', 'A booking makes an invoice; paying holds the places.', 'Paid places are held in date order as far as the money goes. When a session fills before someone pays, offer them another session: their invoice line is changed to match.', 'Pick their sessions on the timetable, then send them the link. It opens the booking page with those sessions ticked; they add their details and pay the usual way. Places aren\'t held until paid.', 'The student sees their sessions, what they\'ll learn, their review dates and day reports. The parent sees the same.'], ''),
    pg('set/maraset', ['director'], 'Marathon settings', 'KPIs, targets and rules for every Marathon.', ['Days, slots, places, prices, subjects, tutors and pamphlets are set on each Marathon (Marathon › Set-up).', 'Programmes are in Settings › Programmes; a tutor\'s are switched on their People & access page.'], ''),
    pg('team', ['director', 'admin', 'tc'], 'Team', 'Staff duties and how often they were on time.', ['Cards with a missed duty have a red edge and come first.', 'Tutors aren\'t here: they have Tutor KPIs.'], ''),
    pg('set/people', ['director', 'admin'], 'People & access', 'Everyone with an account, and what they can do.', ['+ Add: they get a setup code to choose their own password.', 'Switch someone off to sign them out everywhere. Their work stays.'], ''),
    pg('set/help', [], 'Help', 'Welcome to LHQ, the tour, Getting started, questions and Words we use.', ['Search for a word or a question.', 'Still stuck? Ask LHQ.'], ''),
    pg('set/helped', ['director', 'lsc', 'tc'], 'Help content', 'All help text: Welcome to LHQ, the tour, Getting started, page help, questions and words.', ['Pick the account, then the part to edit.', 'Fill-ins such as {braces} always show the current Settings.', 'Your part: a small fix needs no new tick; a new version asks everyone to tick again.', 'The L&S and Tuition Coordinators suggest; the Director approves.'], '')
  ];

  const FAQ = [
    ['A student missed the Learning Day. What now?', 'Log them absent. The topic\'s Learning Day is the session where they catch it up.', ['tutor']],
    ['Can I change the review spacing?', 'Suggest a change on the student\'s tracker. The Director decides, or the Tuition Coordinator once switched over.', ['tutor', 'tc']],
    ['How is my pay worked out?', 'From the sessions you log, at the rates in your contract. Your payslip lists each one.', ['tutor']],
    ['I logged the wrong session.', 'Open it from Home and edit it the same day. After that, ask LHQ.', ['tutor']],
    ['Who marks the SRA when no tutor is there?', 'The student marks their own: at school, at Marathon, or on a tracker set to self-marking.', ['tutor', 'student', 'lsc']],
    ['Why do I have more than one SRA today?', 'Each topic has its own dates. The Hub keeps it to at most {cap} a day.', ['student']],
    ['Who sees my scores?', 'You, your tutor, your parents and the LHQ staff who look after you.', ['student']],
    ['I lost my SRA sheet.', 'Ask your tutor for a reprint. The dates stay the same.', ['student']],
    ['What happens after Review {reviews}?', 'ARS {arsSecure}% and SRA {secure}% or more and the topic is Secure: no more SRAs; it comes back in weekly, monthly and past-paper assessments. Below that, your tutor sets a follow-up and you get one more review about 14 days later. Still below: Needs work.', ['student', 'parent', 'tutor']],
    ['How do I see my sessions in my phone\'s calendar?', 'Calendar › Phone calendar link. Google: Other calendars › From URL. iPhone: Settings › Calendar › Accounts › Add Subscribed Calendar. Google updates it every few hours. Keep the link private; New link stops the old one.', ['tutor', 'student', 'parent']],
    ['How often will I get a report?', 'Every week. Ask LHQ if you prefer every 2 weeks or monthly.', ['parent']],
    ['What is an SRA?', 'A Spaced Repetition Assessment: short questions on a topic {child} has learned, done {reviews} times over {last} days so it sticks.', ['parent']],
    ['A session was missed. Is it made up?', 'Yes, whether LHQ or {child} missed it. The make-up appears on the calendar.', ['parent']],
    ['Can my partner have an account too?', 'Yes. Ask LHQ for a second parent account.', ['parent']],
    ['A parent paid the wrong amount.', 'Record what they paid. The rest stays due on the invoice.', ['admin', 'accountant']],
    ['Can I delete an invoice?', 'No. Cancel it instead, so the number is not reused.', ['admin', 'accountant']],
    ['Who sees money figures?', 'Only what your access allows. The Director sets it.', ['admin', 'accountant', 'bdo']],
    ['A student hasn\'t ticked Welcome to LHQ.', 'Go through it with them in their next session. Team › Getting started shows who hasn\'t.', ['lsc', 'director']]
  ].map(([q, a, fr], i) => ({id: 'q' + (i + 1), q, a, for: fr}));

  const WORDS = [
    ['ARS', 'Active Recall Sheet: write everything you remember about a topic, without notes. The same sheet at every review.'],
    ['SRA', 'Spaced Repetition Assessment: questions on a topic, a different one at each review (SRA 1 to {reviews}).'],
    ['Learning Day', 'The session where a topic is finished. It is Review 1; every other date counts from it.'],
    ['Review 1 to {reviews}', 'The Learning Day, then after {spacing} days.'],
    ['Due', 'The day after a review\'s date. Not in by then: not handed in.'],
    ['Late', 'Handed in after the due day, with a reason. {excused} is excused.'],
    ['Secure', 'The last review at ARS {arsSecure}% and SRA {secure}% or more. No more SRAs after it.'],
    ['Intervention', 'What the tutor does about a flagged score: reteach, retest, take-home sheets, recall practice, practice questions or an extra review. It closes with the next result.'],
    ['Run-up review', 'A Secure topic\'s one review in the weeks before the subject\'s first paper.'],
    ['Spacing', 'The days between reviews. LHQ\'s: {spacing}.'],
    ['Tracker', 'A printed review plan, for a student without a Hub account or a Marathon pack.'],
    ['Make-up', 'A session to replace one that was missed, whoever missed it.'],
    ['Tuition card', 'A student\'s days, times, subjects and tutors.'],
    ['Setup code', 'A one-time code from LHQ to choose your own password.'],
    ['L&S Coordinator', 'The Learning & Study Coordinator: takes students through the Learn and Study System and checks they keep it up.'],
    ['Tuition Coordinator', 'Looks after tutors and the quality of tuition.']
  ].map(([w, d], i) => ({id: 'w' + (i + 1), w, d}));

  const ON = {};   // tour and Getting started shown to each account (on unless switched off)

  /* ---------- merging the Director's edits ---------- */
  /* How LHQ works (D4, Mockup 53): short cards for each staff role, what is expected of them and what to expect from LHQ.
     First drafts from what the Hub expects of each role; the Director edits them in Settings › How LHQ works.
     kind: 'kpi' shows the tutor KPIs and targets from Settings › Tutor KPIs; 'ask' shows Who to ask. */
  const c = (id, t, x, kind) => Object.assign({id, t, x}, kind ? {kind} : {});
  const ASKC = id => c(id, 'Who to ask', 'For each kind of question, the person who answers it. It follows People and access and Who does what, so it is always current.', 'ask');
  const HOW = {
    tutor: [
      c('t1', 'Your week at LHQ', 'Your timetable comes from your students\' tuition cards: Calendar shows it, with any clashes and the times you said you can\'t teach.\n\nEach teaching day: teach, log every session the same day, and send your daily report before you leave.'),
      c('t2', 'How you are measured', 'These are your KPIs over the last 4 weeks. Below target two weeks running, or several at once, and you are Falling short; one below target and you are Slipping. You see your own figures in My performance when LHQ switches it on.', 'kpi'),
      c('t3', 'Logging and confirmation', 'Log each session the day it happens: who came, the times, topics finished. The student (or a parent) confirms it happened. If nobody answers, it confirms itself after 48 hours.\n\nIf a family says it wasn\'t right, you answer; LHQ settles it if you can\'t agree. A session that isn\'t logged counts as not taught.'),
      c('t4', 'ARS and SRAs', '1. Mark a topic finished in the session it is completed: that day is its Learning Day (Review 1).\n2. Give the ARS and SRA at your last session before each review date. Couldn\'t? Move the date and say why.\n3. Mark them the day they come in, or the next day; ARS and SRA scored separately.\n4. Marks falling? Reteach, retest or a take-home sheet.'),
      c('t5', 'Make-ups', 'A session a student missed is owed. Book the make-up from My students within 7 days; LHQ confirms it, or books one for you. A booked make-up shows on your Calendar.'),
      c('t6', 'Pay and payslips', 'Your payslip is in the Hub each month, built from your logged sessions. Check it and sign it; if something is wrong, query it there and the accountant answers.'),
      c('t7', 'What LHQ gives you', 'Printed ARS and SRA packs, guides and supplies: ask in your daily report.\n\nObservations with your scores and a note, a monthly review with 1–2 things to focus on, and a make-up slot when a student misses.'),
      c('t8', 'Your monthly review', 'Each month the Director writes you a short note and picks 1–2 KPIs to focus on, with a date. Tap Seen so LHQ knows you have read it.'),
      ASKC('t9')],
    admin: [
      c('a1', 'Your day', 'Start with Needs attention on Home and clear it every day. Your Today list shows the jobs for today; tick them as you go.'),
      c('a2', 'Quotes, invoices and payments', 'Make quotes and invoices from a student\'s page. Record each payment the day it arrives, so families and the accountant see the same balance.'),
      c('a3', 'Families', 'Tell families of every change: times, tutors, make-ups. Keep student and parent details up to date.'),
      c('a4', 'Calendar · To decide', 'Disputed sessions, make-ups to confirm, clashes and move requests that are yours in Who does what. Decide them within a day.'),
      c('a5', 'Today\'s report', 'Before you leave: the Hub fills in the day; you add anything the Director should know.'),
      ASKC('a6')],
    accountant: [
      c('m1', 'Money in and payments', 'Record money in and out the day it happens. Check parents\' “Paid” messages in To check and record the receipt.'),
      c('m2', 'Balances', 'Enter the day\'s balances for each account. Match the bank statement every month.'),
      c('m3', 'Tutor pay and payslips', 'Work out tutor pay from the logs each month, prepare the payslips and answer queries.'),
      c('m4', 'Requisitions', 'Price what tutors ask for; the Director approves; you buy it and record the cost.'),
      ASKC('m5')],
    tc: [
      c('c1', 'Intake and placement', 'From yes to well taught: place each new student with a tutor, approve the plan, check the first week and review at 4 weeks.'),
      c('c2', 'Tutors\' quality', 'Observe each tutor and review them every month. Check they start and finish on time and that SRAs are given and marked.'),
      c('c3', 'Calendar · To decide', 'Make-ups, disputes and timetable changes that are yours in Who does what. Decide them within a day.'),
      c('c4', 'Complaints and end-of-tuition reviews', 'Follow complaints about tutoring to the end, and write the review when tuition ends.'),
      ASKC('c5')],
    lsc: [
      c('l1', 'Getting students started', 'Take each new student through Welcome to LHQ and the Learn & Study system in their first session.'),
      c('l2', 'Keeping the system', 'Check in with each student every 2 weeks, weekly when slipping. Log every session with next steps.'),
      c('l3', 'Is it working?', 'Check reports, SRAs and study plans are kept up, and suggest changes where families get stuck.'),
      ASKC('l4')],
    bdo: [
      c('b1', 'Enquiries', 'Log every enquiry the day it comes in, with where they heard about LHQ, and follow up on the date you set.'),
      c('b2', 'Partners and schools', 'Keep partner and school visits up to date in the Plan.'),
      c('b3', 'Your week', 'Send your weekly report. Your scorecard shows your figures against the plan.'),
      ASKC('b4')],
    content: [
      c('n1', 'The content map', 'What LHQ teaches and what each resource is: guides, ARS, SRAs, mark schemes. Keep it current as resources are written and reviewed.'),
      c('n2', 'Syllabuses', 'One name per topic, used everywhere. Edit names in Settings › Syllabuses; link the topics tutors type.'),
      c('n3', 'Reviews', 'Review each resource against its syllabus objectives before it is used, and send it back with notes when it needs work.'),
      ASKC('n4')]};
  TOUR.content = TOUR.content || JSON.parse(JSON.stringify(TOUR.admin || []));
  const DEF = {sys: SYS, part: PART, tour: TOUR, steps: STEPS, pages: PAGES, faq: FAQ, words: WORDS, on: ON, how: HOW};
  const clone = o => JSON.parse(JSON.stringify(o));
  function content(c){ c = c || {}; const out = clone(DEF);
    if(c.sys) out.sys = c.sys;
    ['part', 'tour', 'steps', 'on', 'how'].forEach(s => Object.assign(out[s], c[s] || {}));
    ['pages', 'faq', 'words'].forEach(s => { if(Array.isArray(c[s])) out[s] = c[s]; });
    out.stepT = Object.assign({}, c.stepT || {}); out.sysv = +c.sysv || 0; return out; }
  const version = (C, kind) => ((C.part[kind] || {}).v || 1) + (C.sysv || 0);
  const isOn = (C, kind, what) => ((C.on[kind] || {})[what]) !== false;
  const pageFor = (C, key, kind) => { const k = String(key || '').replace(/^#/, ''), page = k.split('/')[0];
    const fit = x => !x.for || !x.for.length || x.for.includes(kind);
    return C.pages.find(x => x.key === k && fit(x)) || C.pages.find(x => x.key === page && fit(x)) || null; };
  const faqFor = (C, kind) => C.faq.filter(x => !x.for || !x.for.length || x.for.includes(kind));
  const stepsFor = (C, kind) => (C.steps[kind] || []).filter(k => STEP[k]).map(k => Object.assign({k}, STEP[k], (C.stepT || {})[k] ? {t: C.stepT[k]} : {}));

  /* fill-ins: {spacing} {reviews} {last} {secure} {arsSecure} {cap} {excused} {late} {child} */
  const and = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1];
  function fill(t, x){ x = x || {}; const rev = Array.isArray(x.rev) && x.rev.length ? x.rev : [0, 2, 5, 14, 45];
    const V = {spacing: and(rev.slice(1).map(String)), reviews: String(rev.length), last: String(rev[rev.length - 1]), secure: String(x.secure || 70), arsSecure: String(x.arsSecure || 80), cap: String(x.cap || 3),
      excused: and(x.excused || ['Weekend']), late: and(x.reasons || ['Weekend', 'Sick', 'School workload', 'Forgot', 'Lost the sheet', 'Other']), child: x.child || 'your child'};
    return String(t == null ? '' : t).replace(/\{(\w+)\}/g, (m, k) => k in V ? V[k] : m); }
  const FILLS = ['{spacing}', '{reviews}', '{last}', '{secure}', '{arsSecure}', '{cap}', '{excused}', '{late}', '{child}'];

  /* a section and key a suggestion or an edit points at; returns the value now in force */
  const SECS = ['sys', 'part', 'tour', 'steps', 'on', 'pages', 'faq', 'words', 'stepT', 'how'];
  function valueAt(C, sec, key){ if(sec === 'sys') return C.sys; if(['part', 'tour', 'steps', 'on', 'how'].includes(sec)) return (C[sec] || {})[key];
    if(sec === 'stepT') return (C.stepT || {})[key]; return (C[sec] || []).find(x => x.id === key) || null; }
  /* apply an edit to the stored overrides (not the merged content): val null resets to LHQ's text */
  function applyTo(stored, sec, key, val, opt){ const o = clone(stored || {}); opt = opt || {}; const C = content(stored);
    if(sec === 'sys'){ if(val == null) delete o.sys; else o.sys = val; if(opt.ver) o.sysv = (+o.sysv || 0) + 1; return o; }
    if(['part', 'tour', 'steps', 'on', 'stepT', 'how'].includes(sec)){ o[sec] = Object.assign({}, o[sec]);
      if(val == null) delete o[sec][key]; else { if(sec === 'part'){ const was = (C.part[key] || {}).v || 1; val = Object.assign({}, val, {v: opt.ver ? was + 1 : was}); } o[sec][key] = val; } return o; }
    if(['pages', 'faq', 'words'].includes(sec)){ const L = (Array.isArray(o[sec]) ? o[sec] : C[sec]).slice(), i = L.findIndex(x => x.id === key);
      if(opt.del){ if(i >= 0) L.splice(i, 1); } else if(val){ const v = Object.assign({}, val, {id: key}); if(i >= 0) L[i] = v; else L.push(v); }
      if(opt.order && Array.isArray(opt.order)){ const by = new Map(L.map(x => [x.id, x])); const N = opt.order.map(id => by.get(id)).filter(Boolean); L.forEach(x => { if(!N.includes(x)) N.push(x); }); o[sec] = N; } else o[sec] = L;
      return o; }
    return o; }

  /* a card's fingerprint: read cards whose text changed since show "Updated" */
  const hashOf = c => { const t = JSON.stringify([c.t, c.x, c.kind || '']); let h = 0; for(let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const howFor = (C, kind) => ((C.how || {})[kind] || []).filter(c => c && c.t);
  const api = {KINDS, hashOf, howFor, ACCEPT, kindOf, STEP, SETUP, TIPS, PINS, tipsFor, DEF, content, version, isOn, pageFor, faqFor, stepsFor, fill, FILLS, SECS, valueAt, applyTo, and};
  if(typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HELP = api;
})(typeof window !== 'undefined' ? window : globalThis);
