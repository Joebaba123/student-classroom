create table schools (
  id integer generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index schools_name on schools (lower(name));
insert into schools (slug, name) values ('sample-high-school', 'Sample High School');

-- Everything made before there were schools belongs to the first one. The
-- defaults are for the previous version of the app, which doesn't know about
-- schools; this version always names one.
alter table students drop constraint students_role_check;
alter table students add constraint students_role_check check (role in ('student', 'teacher', 'principal', 'admin'));
alter table students add column school_id integer default 1 references schools(id);
alter table students add constraint students_school_check check ((role = 'admin') = (school_id is null));
alter table students add column last_seen_at timestamptz;
create index on students (school_id, role);
alter table classes add column school_id integer not null default 1 references schools(id);
create index on classes (school_id);

-- One-time codes: a principal makes them for teachers, the super admin for principals.
create table invites (
  id integer generated always as identity primary key,
  school_id integer not null references schools(id) on delete cascade,
  role text not null check (role in ('teacher', 'principal')),
  code text not null unique,
  label text not null check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index on invites (school_id);

-- What people did, for the super admin. Never holds what a message says.
create table activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  school_id integer references schools(id) on delete cascade,
  actor_id integer references students(id) on delete set null,
  actor text not null,
  kind text not null,
  what text not null
);
create index on activity (at);

-- Errors, with repeats of the same one counted together.
create table problems (
  id integer generated always as identity primary key,
  fingerprint text not null unique,
  source text not null check (source in ('server', 'browser')),
  message text not null,
  place text not null,
  times integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  first_version text not null,
  last_version text not null,
  last_person text,
  fixed_at timestamptz
);

alter table schools enable row level security;
alter table invites enable row level security;
alter table activity enable row level security;
alter table problems enable row level security;
