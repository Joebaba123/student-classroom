-- The picture on a teacher's or principal's ID card: their approved selfie,
-- encrypted by the app. It's deleted with the account.
create table card_photos (
  student_id integer primary key references students(id) on delete cascade,
  photo bytea not null
);
alter table card_photos enable row level security;
