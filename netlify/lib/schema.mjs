/* LHQ Hub records (Postgres). One row per real thing: a session, an SRA, a make-up, a payslip.
   Every table has:
     id   text   made by the app (so a phone can create a record offline and send it later)
     rev  bigint taken from one shared counter on every insert and update: "what changed since rev N" is how devices sync
     ver  int    goes up by one on every update: a save that started from an older ver is refused (no silent overwrite)
     del  bool   records are never removed, only marked deleted, so a device that missed the change can't bring them back
   Migrations run in order, once each, inside a transaction, under a lock (see db.mjs). Never edit a migration that has run:
   add a new one. */

const BASE = `
  id text PRIMARY KEY,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  ver int NOT NULL DEFAULT 1,
  del boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()`;

export const TABLES = ["settings", "people", "setup_codes", "devices", "students", "guardians", "periods", "groups", "group_students", "slots",
  "sessions", "attendance", "makeups", "sras", "assessments", "marks", "requisitions", "events", "reports", "feedback",
  "pay_profiles", "pay_items", "payslips", "activity"];

const t = (name, cols) => `CREATE TABLE ${name} (${BASE},\n${cols});\nCREATE TRIGGER ${name}_touch BEFORE UPDATE ON ${name} FOR EACH ROW EXECUTE FUNCTION lhq_touch();`;

export const MIGRATIONS = [
  { id: 1, name: "shared records", sql: `
CREATE SEQUENCE lhq_rev;
CREATE FUNCTION lhq_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.rev := nextval('lhq_rev');
  NEW.ver := OLD.ver + 1;
  NEW.updated_at := now();
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END $$;

-- LHQ-wide settings: term dates, holidays, session lengths, time zone, pay rules (scope 'pay' is read only by the Director and pay admins)
${t("settings", `  key text NOT NULL UNIQUE,
  scope text NOT NULL DEFAULT 'all' CHECK (scope IN ('all','staff','pay')),
  value jsonb NOT NULL`)}

-- everyone who signs in. role decides which account opens. Password and PIN hashes never leave the server.
${t("people", `  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('director','admin','tutor','student','parent','bdo')),
  username text UNIQUE,
  email text,
  phone text,
  perms jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'setup' CHECK (status IN ('setup','pin','active','locked','off')),
  pw_salt text, pw_hash text,
  pin_salt text, pin_hash text,
  pv int NOT NULL DEFAULT 1,
  fails int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_seen timestamptz,
  also_tutor boolean NOT NULL DEFAULT false,
  prefs jsonb NOT NULL DEFAULT '{}'`)}
CREATE UNIQUE INDEX people_email ON people (lower(email)) WHERE email IS NOT NULL AND email <> '';

${t("setup_codes", `  person_id text NOT NULL REFERENCES people(id),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  made_by text REFERENCES people(id)`)}

-- one row per signed-in device, so "Signed in on" can list and sign out each one
${t("devices", `  person_id text NOT NULL REFERENCES people(id),
  label text,
  keep boolean NOT NULL DEFAULT false,
  last_used timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz`)}

-- a student, whether or not they have their own sign-in yet. key = the normalised name the documents (quotes, invoices, cards) use
${t("students", `  person_id text UNIQUE REFERENCES people(id),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  level text, school text, exam text,
  info jsonb NOT NULL DEFAULT '{}'`)}

${t("guardians", `  parent_id text NOT NULL REFERENCES people(id),
  student_id text NOT NULL REFERENCES students(id),
  UNIQUE (parent_id, student_id)`)}

-- a tuition period (from an invoice): term, holiday or a programme. fee is money: hidden from tutors and students
${t("periods", `  student_id text NOT NULL REFERENCES students(id),
  kind text NOT NULL DEFAULT 'term' CHECK (kind IN ('term','holiday','programme')),
  programme text,
  starts date NOT NULL, ends date NOT NULL,
  fee numeric,
  invoice_id text, card_id text`)}

-- who is taught together: one student (one-to-one) or a class. Sessions, SRAs and assessments hang off a group.
${t("groups", `  tutor_id text REFERENCES people(id),
  kind text NOT NULL DEFAULT 'one' CHECK (kind IN ('one','class')),
  name text,
  subject text NOT NULL,
  mode text NOT NULL DEFAULT 'in person' CHECK (mode IN ('in person','online')),
  programme text,
  topics jsonb NOT NULL DEFAULT '[]'`)}

${t("group_students", `  group_id text NOT NULL REFERENCES groups(id),
  student_id text NOT NULL REFERENCES students(id),
  period_id text REFERENCES periods(id),
  target text,
  UNIQUE (group_id, student_id)`)}

-- the timetable: weekday 0 = Sunday. per = 2 for a double. A slot applies between from_date and to_date.
${t("slots", `  group_id text NOT NULL REFERENCES groups(id),
  weekday int NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts time NOT NULL, ends time NOT NULL,
  per int NOT NULL DEFAULT 1 CHECK (per IN (1,2)),
  from_date date NOT NULL, to_date date NOT NULL`)}

-- one taught (or missed) session. status: planned | done | missed (nobody came / tutor cancelled) | cancelled (LHQ)
${t("sessions", `  group_id text NOT NULL REFERENCES groups(id),
  day date NOT NULL,
  plan_start time NOT NULL, plan_end time NOT NULL,
  per int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','done','missed','cancelled')),
  reason text,
  actual_start time, actual_end time,
  topics jsonb NOT NULL DEFAULT '[]',
  finished jsonb NOT NULL DEFAULT '[]',
  note text,
  makeup_id text,
  logged_by text REFERENCES people(id),
  logged_at timestamptz`)}
CREATE UNIQUE INDEX sessions_slot ON sessions (group_id, day, plan_start) WHERE NOT del;

-- each student's part in a session. The tutor logs it; the student confirms it or says what was wrong.
-- confirm: pending -> confirmed | disputed -> (tutor) fixed | kept -> (Admin) settled
${t("attendance", `  session_id text NOT NULL REFERENCES sessions(id),
  student_id text NOT NULL REFERENCES students(id),
  present text NOT NULL DEFAULT 'present' CHECK (present IN ('present','late','absent')),
  confirm text NOT NULL DEFAULT 'pending' CHECK (confirm IN ('pending','confirmed','disputed','fixed','kept','settled')),
  dispute_note text, tutor_note text, settle_note text,
  settled_by text REFERENCES people(id),
  UNIQUE (session_id, student_id)`)}

-- a session owed to a student, and the session that makes it up. status: owed | booked (waiting for Admin) | confirmed | declined | done | waived
${t("makeups", `  student_id text NOT NULL REFERENCES students(id),
  group_id text NOT NULL REFERENCES groups(id),
  owed_session_id text REFERENCES sessions(id),
  per int NOT NULL DEFAULT 1,
  why text,
  status text NOT NULL DEFAULT 'owed' CHECK (status IN ('owed','booked','confirmed','declined','done','waived')),
  day date, starts time, ends time,
  booked_by text REFERENCES people(id),
  decided_by text REFERENCES people(id),
  decide_note text,
  made_up_session_id text REFERENCES sessions(id)`)}

-- spaced repetition: review 0 = learning day, then 1..5. status: due | given | in | marked | missed | moved
${t("sras", `  student_id text NOT NULL REFERENCES students(id),
  group_id text NOT NULL REFERENCES groups(id),
  topic text NOT NULL,
  review int NOT NULL CHECK (review BETWEEN 0 AND 5),
  due date NOT NULL,
  back date,
  status text NOT NULL DEFAULT 'due' CHECK (status IN ('due','given','in','marked','missed','moved')),
  score numeric, out_of numeric,
  self_marked boolean NOT NULL DEFAULT false,
  marked_by text REFERENCES people(id),
  UNIQUE (student_id, group_id, topic, review)`)}

${t("assessments", `  group_id text NOT NULL REFERENCES groups(id),
  day date NOT NULL,
  kind text NOT NULL,
  topics jsonb NOT NULL DEFAULT '[]',
  out_of numeric,
  set_by text REFERENCES people(id)`)}

${t("marks", `  assessment_id text NOT NULL REFERENCES assessments(id),
  student_id text NOT NULL REFERENCES students(id),
  score numeric,
  absent boolean NOT NULL DEFAULT false,
  UNIQUE (assessment_id, student_id)`)}

-- status: asked | approved | declined | bought
${t("requisitions", `  tutor_id text NOT NULL REFERENCES people(id),
  item text NOT NULL, qty text, needed_by date, why text,
  status text NOT NULL DEFAULT 'asked' CHECK (status IN ('asked','approved','declined','bought')),
  decided_by text REFERENCES people(id), decide_note text,
  cost numeric, bought_by text REFERENCES people(id)`)}

-- calendar entries that aren't sessions: a student's own (school test, trip), a tutor's for a student, or LHQ's for everyone
${t("events", `  owner_id text REFERENCES people(id),
  student_id text REFERENCES students(id),
  audience text NOT NULL DEFAULT 'me' CHECK (audience IN ('me','shared','lhq')),
  kind text NOT NULL,
  title text NOT NULL,
  day date NOT NULL, at time,
  info jsonb NOT NULL DEFAULT '{}'`)}

-- daily reports: a tutor's (kind 'tutor') or a student's (kind 'student'). body is the form.
${t("reports", `  author_id text NOT NULL REFERENCES people(id),
  student_id text REFERENCES students(id),
  kind text NOT NULL CHECK (kind IN ('tutor','student')),
  day date NOT NULL,
  body jsonb NOT NULL DEFAULT '{}',
  sent_at timestamptz,
  UNIQUE (author_id, kind, day)`)}

-- what a student thinks of a session. Only the student sees their own; LHQ sees averages, never single answers.
${t("feedback", `  student_id text NOT NULL REFERENCES students(id),
  session_id text REFERENCES sessions(id),
  tutor_id text REFERENCES people(id),
  rating int CHECK (rating BETWEEN 1 AND 5),
  prepared boolean, on_time boolean,
  note text`)}

-- how a tutor is paid, from a date. placement: full | part. rates and allowances are the Director's numbers (see calc.mjs)
${t("pay_profiles", `  tutor_id text NOT NULL REFERENCES people(id),
  placement text NOT NULL CHECK (placement IN ('full','part')),
  starts date NOT NULL,
  salary numeric,
  rates jsonb NOT NULL DEFAULT '{}',
  allowances jsonb NOT NULL DEFAULT '[]',
  UNIQUE (tutor_id, starts)`)}

-- one-off money for a month: allowance | bonus | deduction | advance (advances and deductions come off)
${t("pay_items", `  tutor_id text NOT NULL REFERENCES people(id),
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
  kind text NOT NULL CHECK (kind IN ('allowance','bonus','deduction','advance')),
  label text NOT NULL,
  amount numeric NOT NULL CHECK (amount >= 0),
  added_by text REFERENCES people(id)`)}

-- a month's payslip: worked out by calc.mjs, confirmed by the Director (or a pay admin), signed by the tutor
${t("payslips", `  tutor_id text NOT NULL REFERENCES people(id),
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','confirmed','signed')),
  lines jsonb NOT NULL DEFAULT '[]',
  gross numeric NOT NULL DEFAULT 0, off numeric NOT NULL DEFAULT 0, net numeric NOT NULL DEFAULT 0,
  confirmed_by text REFERENCES people(id), confirmed_at timestamptz,
  signed_at timestamptz,
  UNIQUE (tutor_id, month)`)}

-- who did what. area 'pay' entries are only for the Director and pay admins.
${t("activity", `  actor_id text REFERENCES people(id),
  action text NOT NULL,
  area text NOT NULL DEFAULT 'teaching',
  entity text, entity_id text,
  summary text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'`)}

-- a command sent twice (a phone retrying after losing signal) is done once: the first result is kept here
CREATE TABLE ops (op_id text PRIMARY KEY, person_id text, name text, result jsonb, at timestamptz NOT NULL DEFAULT now());

CREATE INDEX ON groups (tutor_id);
CREATE INDEX ON group_students (student_id);
CREATE INDEX ON sessions (group_id, day);
CREATE INDEX ON attendance (student_id);
CREATE INDEX ON sras (student_id, due);
CREATE INDEX ON sras (group_id, due);
CREATE INDEX ON makeups (student_id);
CREATE INDEX ON periods (student_id);
CREATE INDEX ON activity (actor_id);
CREATE INDEX ON guardians (student_id);
${TABLES.map(x => `CREATE INDEX ON ${x} (rev);`).join("\n")}
` },
  /* Step 1 of "one system": everything the Hub keeps today (documents, history, the deleted bin, settings lists, money,
     tutors' logs) moves from Netlify Blobs into this database, in the same shape, so every screen keeps working unchanged.
     Later migrations move each kind into its own table, one at a time. */
  { id: 2, name: "hub store", sql: `
CREATE TABLE hub_kv (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  etag text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hub_kv_prefix ON hub_kv (key text_pattern_ops);
` },
  /* Step 2: documents (quotes, invoices, receipts, tuition cards) get their own table, with the fields the other accounts
     need as columns (type, number, student, dates, amounts). The whole document stays in body, so the screens don't change.
     Edit history and the deleted bin get their own tables too. Anything already copied into hub_kv moves across. */
  { id: 3, name: "documents", sql: `
CREATE FUNCTION lhq_num(t text) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN t ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN t::numeric END $$;
CREATE FUNCTION lhq_day(t text) RETURNS date LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN t ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN t::date END $$;

CREATE TABLE documents (
  id text PRIMARY KEY,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  type text NOT NULL,
  number text,
  student text,
  student_key text,
  doc_date date,
  due_date date,
  period_start date, period_end date,
  total numeric,
  received numeric,
  paid numeric,
  ref text,
  saved_at bigint,
  saved_by text,
  body jsonb NOT NULL,
  etag text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON documents (type, number);
CREATE INDEX ON documents (student_key);
CREATE INDEX ON documents (type, doc_date);
CREATE INDEX ON documents (rev);

CREATE TABLE doc_history (
  id text PRIMARY KEY,
  doc_id text NOT NULL,
  at bigint NOT NULL,
  body jsonb NOT NULL,
  etag text NOT NULL
);
CREATE INDEX ON doc_history (doc_id, at);

CREATE TABLE doc_trash (
  id text PRIMARY KEY,
  body jsonb NOT NULL,
  deleted_at bigint,
  deleted_by text,
  etag text NOT NULL
);

INSERT INTO documents (id, type, number, student, student_key, doc_date, due_date, period_start, period_end, total, received, paid, ref, saved_at, saved_by, body, etag)
SELECT substr(key, 5), coalesce(value->>'type', 'quote'), value->>'number', value->>'student',
  lower(regexp_replace(trim(coalesce(value->>'student', value->>'name', '')), '\\s+', ' ', 'g')),
  lhq_day(value->>'date'), lhq_day(value->>'dueDate'), lhq_day(value->>'periodStart'), lhq_day(value->>'periodEnd'),
  lhq_num(value->>'total'), lhq_num(value->>'receivedAmt'), lhq_num(value->>'paid'), value->>'ref',
  (lhq_num(value->>'savedAt'))::bigint, value->>'updatedBy', value, etag
FROM hub_kv WHERE key LIKE 'doc/%';
INSERT INTO doc_history (id, doc_id, at, body, etag)
SELECT substr(key, 6), split_part(substr(key, 6), '/', 1), coalesce((lhq_num(split_part(substr(key, 6), '/', 2)))::bigint, 0), value, etag
FROM hub_kv WHERE key LIKE 'hist/%';
INSERT INTO doc_trash (id, body, deleted_at, deleted_by, etag)
SELECT substr(key, 7), value, (lhq_num(value->>'deletedAt'))::bigint, value->>'deletedBy', etag FROM hub_kv WHERE key LIKE 'trash/%';
DELETE FROM hub_kv WHERE key LIKE 'doc/%' OR key LIKE 'hist/%' OR key LIKE 'trash/%';
` },
  /* Step 3: money that isn't a receipt (spending, other money in, loans and their repayments) gets its own table, one row
     per entry. Entries are never removed, only marked deleted, so a device that missed the change can't bring them back. */
  { id: 4, name: "money", sql: `
CREATE TABLE money (
  id text PRIMARY KEY,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  kind text NOT NULL CHECK (kind IN ('spend','income')),
  entry_date date,
  cat text,
  amount numeric,
  del boolean NOT NULL DEFAULT false,
  added_by text,
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON money (kind, entry_date);
CREATE INDEX ON money (rev);

INSERT INTO money (id, kind, entry_date, cat, amount, del, added_by, body)
SELECT e.key, CASE WHEN k.key = 'kv/lhq_spend' THEN 'spend' ELSE 'income' END, lhq_day(e.value->>'date'), e.value->>'cat',
  lhq_num(e.value->>'amount'), coalesce((e.value->>'del')::boolean, false), e.value->>'by', e.value
FROM hub_kv k, jsonb_each(k.value) e WHERE k.key IN ('kv/lhq_spend', 'kv/lhq_income') AND jsonb_typeof(e.value) = 'object'
ON CONFLICT (id) DO NOTHING;
DELETE FROM hub_kv WHERE key IN ('kv/lhq_spend', 'kv/lhq_income');
` },
  /* Step 4: students' details go to the students table (the Hub's record kept in info.hub, next to what the shared records
     add), and the Hub's lists, messages, numbering, report edits, tutor links and budgets to the settings table. */
  { id: 5, name: "students and settings", sql: `
INSERT INTO students (id, key, name, level, school, info)
SELECT 'st' || substr(encode(sha256(convert_to(lower(regexp_replace(trim(e.key), '\\s+', ' ', 'g')), 'UTF8')), 'hex'), 1, 16),
  lower(regexp_replace(trim(e.key), '\\s+', ' ', 'g')), coalesce(nullif(e.value->>'name', ''), e.key), e.value->>'level', e.value->>'school',
  jsonb_build_object('hub', e.value, 'hubKey', e.key)
FROM hub_kv k, jsonb_each(k.value) e WHERE k.key = 'kv/lhq_students' AND jsonb_typeof(e.value) = 'object'
ON CONFLICT (key) DO UPDATE SET info = students.info || jsonb_build_object('hub', EXCLUDED.info->'hub', 'hubKey', EXCLUDED.info->'hubKey');
DELETE FROM hub_kv WHERE key = 'kv/lhq_students';

INSERT INTO settings (id, key, scope, value)
SELECT 'hub:' || substr(key, 4), 'hub:' || substr(key, 4), 'staff', value FROM hub_kv
WHERE key IN ('kv/lhq_settings', 'kv/lhq_templates', 'kv/lhq_counters', 'kv/lhq_repEdits', 'kv/lhq_tlinks', 'kv/lhq_budget')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
DELETE FROM hub_kv WHERE key IN ('kv/lhq_settings', 'kv/lhq_templates', 'kv/lhq_counters', 'kv/lhq_repEdits', 'kv/lhq_tlinks', 'kv/lhq_budget');
` },
  /* Step 5: tutors' logs. Each line a tutor logs (a session for one student, an SRA given or handed in, weekly assessment
     marks) is one row, with student, subject, day and tutor as columns, so students, parents and staff read the same rows.
     A session row will carry the student's confirmation. Classes and tutors' daily reports get their own tables too. */
  { id: 6, name: "tutor logs", sql: `
CREATE TABLE logs (
  id text PRIMARY KEY,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  ty text,
  student_key text,
  subject text,
  day date,
  tutor text,
  del boolean NOT NULL DEFAULT false,
  at bigint,
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON logs (student_key, day);
CREATE INDEX ON logs (tutor, day);
CREATE INDEX ON logs (rev);

CREATE TABLE classes (
  id text PRIMARY KEY,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  tutor text,
  name text,
  del boolean NOT NULL DEFAULT false,
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tutor_reports (
  id text PRIMARY KEY,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  tutor text,
  day date,
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON tutor_reports (tutor, day);

INSERT INTO logs (id, ty, student_key, subject, day, tutor, del, at, body)
SELECT e.key, e.value->>'ty', nullif(lower(regexp_replace(trim(coalesce(split_part(e.value->>'k', '|', 1), e.value->>'st', '')), '\\s+', ' ', 'g')), ''),
  e.value->>'sub', lhq_day(e.value->>'d'), e.value->>'tutor', coalesce(e.value ? 'x', false), (lhq_num(e.value->>'at'))::bigint, e.value
FROM hub_kv k, jsonb_each(k.value->'e') e WHERE k.key = 'kv/lhq_logs' AND jsonb_typeof(e.value) = 'object'
ON CONFLICT (id) DO NOTHING;
INSERT INTO tutor_reports (id, tutor, day, body)
SELECT e.key, e.value->>'tutor', lhq_day(e.value->>'d'), e.value
FROM hub_kv k, jsonb_each(k.value->'e') e WHERE k.key = 'kv/lhq_treps' AND jsonb_typeof(e.value) = 'object'
ON CONFLICT (id) DO NOTHING;
INSERT INTO classes (id, tutor, name, del, body)
SELECT e.key, e.value->>'tutor', e.value->>'name', coalesce((e.value->>'del')::boolean, false), e.value
FROM hub_kv k, jsonb_each(k.value) e WHERE k.key = 'kv/lhq_classes' AND jsonb_typeof(e.value) = 'object'
ON CONFLICT (id) DO NOTHING;
INSERT INTO settings (id, key, scope, value)
SELECT 'hub:' || substr(key, 4) || ':rest', 'hub:' || substr(key, 4) || ':rest', 'staff', value - 'e' FROM hub_kv WHERE key IN ('kv/lhq_logs', 'kv/lhq_treps')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
DELETE FROM hub_kv WHERE key IN ('kv/lhq_logs', 'kv/lhq_treps', 'kv/lhq_classes');
` },
  /* Confirming sessions: the state of each logged session's confirmation as a column (the details stay in body.cf) */
  { id: 7, name: "session confirmation", sql: `
ALTER TABLE logs ADD COLUMN confirm text;
UPDATE logs SET confirm = body->'cf'->>'s' WHERE body ? 'cf';
CREATE INDEX ON logs (confirm) WHERE confirm IS NOT NULL;
` },
  /* Group B, step 1 (8 Dec 2026): the four lists that grow fastest get one row per entry instead of one big value
     rewritten on every change: printed trackers, Marathon bookings, make-ups and phone-notification devices. */
  { id: 8, name: "lists as rows", sql: `
CREATE TABLE hub_rows (
  store text NOT NULL,
  id text NOT NULL,
  rev bigint NOT NULL DEFAULT nextval('lhq_rev'),
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store, id)
);
CREATE INDEX ON hub_rows (store, rev);
INSERT INTO hub_rows (store, id, body)
SELECT substr(k.key, 4), e.key, e.value FROM hub_kv k, jsonb_each(k.value) e
WHERE k.key IN ('kv/lhq_trk', 'kv/lhq_mbk', 'kv/lhq_push') AND jsonb_typeof(k.value) = 'object' AND jsonb_typeof(e.value) = 'object'
ON CONFLICT DO NOTHING;
INSERT INTO hub_rows (store, id, body)
SELECT 'lhq_makeups', e.key, e.value FROM settings s, jsonb_each(s.value) e
WHERE s.key = 'hub:lhq_makeups' AND NOT s.del AND jsonb_typeof(s.value) = 'object' AND jsonb_typeof(e.value) = 'object'
ON CONFLICT DO NOTHING;
DELETE FROM hub_kv WHERE key IN ('kv/lhq_trk', 'kv/lhq_mbk', 'kv/lhq_push');
UPDATE settings SET del = true WHERE key = 'hub:lhq_makeups';
` },
  /* Group B, step 4 (9 Dec 2026): 18 more lists that grow with students and sessions get one row per entry: SRAs handed in,
     students' reports, notices, exams, move requests, school results, follow-ups, focus time, plans, announcements, and others.
     Only entries that are objects or lists move (every entry these lists hold is one); the old values are kept (settings marked
     deleted, hub_kv under bak/) until the launch clean-up. */
  { id: 9, name: "more lists as rows", sql: `
INSERT INTO hub_rows (store, id, body)
SELECT substr(s.key, 5), e.key, e.value FROM settings s, jsonb_each(s.value) e
WHERE s.key IN ('hub:lhq_moves', 'hub:lhq_sradone', 'hub:lhq_sreports', 'hub:lhq_notices', 'hub:lhq_myexams', 'hub:lhq_asks', 'hub:lhq_sxp', 'hub:lhq_school', 'hub:lhq_fu', 'hub:lhq_focus', 'hub:lhq_plan') AND NOT s.del AND jsonb_typeof(s.value) = 'object' AND jsonb_typeof(e.value) IN ('object', 'array')
ON CONFLICT DO NOTHING;
UPDATE settings SET del = true WHERE key IN ('hub:lhq_moves', 'hub:lhq_sradone', 'hub:lhq_sreports', 'hub:lhq_notices', 'hub:lhq_myexams', 'hub:lhq_asks', 'hub:lhq_sxp', 'hub:lhq_school', 'hub:lhq_fu', 'hub:lhq_focus', 'hub:lhq_plan');
INSERT INTO hub_rows (store, id, body)
SELECT substr(k.key, 4), e.key, e.value FROM hub_kv k, jsonb_each(k.value) e
WHERE k.key IN ('kv/lhq_ann', 'kv/lhq_mchg', 'kv/lhq_mask', 'kv/lhq_fb', 'kv/lhq_wish', 'kv/lhq_areps', 'kv/lhq_dreps') AND jsonb_typeof(k.value) = 'object' AND jsonb_typeof(e.value) IN ('object', 'array')
ON CONFLICT DO NOTHING;
UPDATE hub_kv SET key = 'bak/' || key WHERE key IN ('kv/lhq_ann', 'kv/lhq_mchg', 'kv/lhq_mask', 'kv/lhq_fb', 'kv/lhq_wish', 'kv/lhq_areps', 'kv/lhq_dreps');
` },
  /* Group B, step 5 (9 Dec 2026): each row kept in hub_rows says which student it belongs to, so a family's page reads its own
     rows instead of everyone's; profiles move to rows too */
  { id: 10, name: "rows by student", sql: `
ALTER TABLE hub_rows ADD COLUMN sk text;
INSERT INTO hub_rows (store, id, body)
SELECT 'lhq_prof', e.key, e.value FROM hub_kv k, jsonb_each(k.value) e
WHERE k.key = 'kv/lhq_prof' AND jsonb_typeof(k.value) = 'object' AND jsonb_typeof(e.value) IN ('object', 'array')
ON CONFLICT DO NOTHING;
UPDATE hub_kv SET key = 'bak/' || key WHERE key = 'kv/lhq_prof';
UPDATE hub_rows SET sk = nullif(lower(regexp_replace(trim(coalesce(
  nullif(split_part(CASE WHEN jsonb_typeof(body) = 'object' THEN body->>'k' END, '|', 1), ''),
  nullif(CASE WHEN jsonb_typeof(body) = 'object' THEN body->>'st' END, ''),
  nullif(CASE WHEN jsonb_typeof(body) = 'object' THEN body->>'student' END, ''),
  CASE WHEN store = 'lhq_trk' AND jsonb_typeof(body) = 'object' THEN nullif(body->>'key', '') END,
  CASE WHEN position('|' in id) > 0 THEN split_part(id, '|', 1) ELSE '' END)), '\\s+', ' ', 'g')), '');
CREATE INDEX ON hub_rows (store, sk);
` }];
