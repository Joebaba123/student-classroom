-- Filled in only after a code sent there came back.
alter table students add column email text check (char_length(email) <= 254);

-- One unfinished step that needs a code from an email. Only hashes of the
-- browser's token and of the code are stored. A reset for an ID that doesn't
-- exist has no student, so that it looks the same from outside.
create table challenges (
  token_hash text primary key,
  student_id integer references students(id) on delete cascade,
  purpose text not null check (purpose in ('email', 'sign-in', 'reset')),
  next text not null check (next in ('welcome', 'dashboard', 'security')),
  email text,
  code_hash text,
  code_expires_at timestamptz,
  tries integer not null default 0,
  expires_at timestamptz not null
);
create index on challenges (student_id);
create index on challenges (expires_at);

-- Browsers that skip the code for a while.
create table trusted_devices (
  token_hash text primary key,
  student_id integer not null references students(id) on delete cascade,
  expires_at timestamptz not null
);
create index on trusted_devices (student_id);

alter table challenges enable row level security;
alter table trusted_devices enable row level security;
