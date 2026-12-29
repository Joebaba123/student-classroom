-- New teachers and principals wait until someone has compared their ID with their
-- face. Everyone from before, and every student, counts as approved.
alter table students add column approval text not null default 'approved' check (approval in ('photos', 'waiting', 'approved'));
-- Why the last pictures were sent back.
alter table students add column review_note text;

-- Encrypted by the app, and deleted as soon as there is a decision.
create table id_photos (
  student_id integer primary key references students(id) on delete cascade,
  id_card bytea not null,
  selfie bytea not null,
  sent_at timestamptz not null default now()
);
alter table id_photos enable row level security;
