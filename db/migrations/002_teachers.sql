-- Teachers are accounts in the students table with a different role.
alter table students add column role text not null default 'student' check (role in ('student', 'teacher'));

-- Null for the made-up classes, whose teachers have no account.
alter table classes add column teacher_id integer references students(id);
create index on classes (teacher_id);

-- Students a teacher removed. They can't rejoin until the teacher allows it.
create table class_removals (
  class_id integer not null references classes(id) on delete cascade,
  student_id integer not null references students(id) on delete cascade,
  removed_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
alter table class_removals enable row level security;
