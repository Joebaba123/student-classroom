create table students (
  id integer generated always as identity primary key,
  student_no text not null unique,
  name text not null check (char_length(name) between 1 and 60),
  password_hash text not null,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  student_id integer not null references students(id) on delete cascade,
  expires_at timestamptz not null
);

create table classes (
  id integer generated always as identity primary key,
  code text not null unique,
  name text not null,
  teacher text not null,
  schedule text not null
);

create table enrollments (
  class_id integer not null references classes(id) on delete cascade,
  student_id integer not null references students(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index on enrollments (student_id);

create table groups (
  id integer generated always as identity primary key,
  class_id integer not null references classes(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  max_members integer not null default 5,
  unique (id, class_id)
);
create unique index groups_class_name on groups (class_id, lower(name));

-- The primary key allows one group per student per class. The foreign keys keep
-- a member's group in that class, and the member enrolled in it.
create table group_members (
  class_id integer not null,
  student_id integer not null,
  group_id integer not null,
  primary key (class_id, student_id),
  foreign key (group_id, class_id) references groups(id, class_id) on delete cascade,
  foreign key (class_id, student_id) references enrollments(class_id, student_id) on delete cascade
);
create index on group_members (group_id);

-- Exactly one of: a class chat, a group chat, or a direct chat between two students.
create table conversations (
  id integer generated always as identity primary key,
  class_id integer unique references classes(id) on delete cascade,
  group_id integer unique references groups(id) on delete cascade,
  student_a integer references students(id) on delete cascade,
  student_b integer references students(id) on delete cascade,
  unique (student_a, student_b),
  check (num_nonnulls(class_id, group_id, student_a) = 1),
  check ((student_a is null) = (student_b is null)),
  check (student_a < student_b)
);

create table messages (
  id integer generated always as identity primary key,
  conversation_id integer not null references conversations(id) on delete cascade,
  sender_id integer not null references students(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on messages (conversation_id, id);

create table conversation_reads (
  conversation_id integer not null references conversations(id) on delete cascade,
  student_id integer not null references students(id) on delete cascade,
  last_message_id integer not null,
  primary key (conversation_id, student_id)
);

-- Supabase publishes the public schema over its Data API. RLS with no policies
-- shuts that door; the app connects as the table owner, which RLS does not affect.
alter table students enable row level security;
alter table sessions enable row level security;
alter table classes enable row level security;
alter table enrollments enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
alter table conversation_reads enable row level security;
