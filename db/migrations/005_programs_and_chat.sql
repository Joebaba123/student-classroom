-- What a school offers: a college course, a senior high strand, or junior high.
create table programs (
  id integer generated always as identity primary key,
  level text not null check (level in ('college', 'shs', 'jhs')),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  short text not null,
  name text not null,
  field text not null
);
create table school_programs (
  school_id integer not null references schools(id) on delete cascade,
  program_id integer not null references programs(id) on delete cascade,
  primary key (school_id, program_id)
);
create index on school_programs (program_id);
alter table programs enable row level security;
alter table school_programs enable row level security;

insert into programs (level, slug, short, name, field) values
  ('jhs', 'junior-high', 'Junior High School', 'Junior High School', 'Grades 7 to 10'),
  ('shs', 'stem', 'STEM', 'Science, Technology, Engineering and Mathematics', 'Academic'),
  ('shs', 'abm', 'ABM', 'Accountancy, Business and Management', 'Academic'),
  ('shs', 'humss', 'HUMSS', 'Humanities and Social Sciences', 'Academic'),
  ('shs', 'gas', 'GAS', 'General Academic Strand', 'Academic'),
  ('shs', 'tvl-ict', 'TVL-ICT', 'Information and Communications Technology', 'Technical-Vocational-Livelihood'),
  ('shs', 'tvl-he', 'TVL-HE', 'Home Economics', 'Technical-Vocational-Livelihood'),
  ('shs', 'tvl-ia', 'TVL-IA', 'Industrial Arts', 'Technical-Vocational-Livelihood'),
  ('shs', 'arts-design', 'Arts and Design', 'Arts and Design Track', 'Arts and Sports'),
  ('shs', 'sports', 'Sports', 'Sports Track', 'Arts and Sports'),
  ('college', 'bs-accountancy', 'BS Accountancy', 'Bachelor of Science in Accountancy', 'Business and Hospitality'),
  ('college', 'bs-business-administration', 'BS Business Administration', 'Bachelor of Science in Business Administration', 'Business and Hospitality'),
  ('college', 'bs-hospitality-management', 'BS Hospitality Management', 'Bachelor of Science in Hospitality Management', 'Business and Hospitality'),
  ('college', 'bs-tourism-management', 'BS Tourism Management', 'Bachelor of Science in Tourism Management', 'Business and Hospitality'),
  ('college', 'bs-computer-science', 'BS Computer Science', 'Bachelor of Science in Computer Science', 'Computing'),
  ('college', 'bs-information-technology', 'BS Information Technology', 'Bachelor of Science in Information Technology', 'Computing'),
  ('college', 'bs-architecture', 'BS Architecture', 'Bachelor of Science in Architecture', 'Engineering and Architecture'),
  ('college', 'bs-civil-engineering', 'BS Civil Engineering', 'Bachelor of Science in Civil Engineering', 'Engineering and Architecture'),
  ('college', 'bs-electrical-engineering', 'BS Electrical Engineering', 'Bachelor of Science in Electrical Engineering', 'Engineering and Architecture'),
  ('college', 'bs-mechanical-engineering', 'BS Mechanical Engineering', 'Bachelor of Science in Mechanical Engineering', 'Engineering and Architecture'),
  ('college', 'bs-medical-technology', 'BS Medical Technology', 'Bachelor of Science in Medical Technology', 'Health'),
  ('college', 'bs-nursing', 'BS Nursing', 'Bachelor of Science in Nursing', 'Health'),
  ('college', 'bs-pharmacy', 'BS Pharmacy', 'Bachelor of Science in Pharmacy', 'Health'),
  ('college', 'bs-criminology', 'BS Criminology', 'Bachelor of Science in Criminology', 'Law and Public Service'),
  ('college', 'ab-political-science', 'AB Political Science', 'Bachelor of Arts in Political Science', 'Law and Public Service'),
  ('college', 'ab-communication', 'AB Communication', 'Bachelor of Arts in Communication', 'Arts and Social Sciences'),
  ('college', 'bs-psychology', 'BS Psychology', 'Bachelor of Science in Psychology', 'Arts and Social Sciences'),
  ('college', 'beed', 'BEEd', 'Bachelor of Elementary Education', 'Teaching'),
  ('college', 'bsed', 'BSEd', 'Bachelor of Secondary Education', 'Teaching');

-- Made-up schools for trying the site. The super admin can delete them for good.
insert into schools (slug, name) values
  ('bayani-sample-university', 'Bayani Sample University'),
  ('amihan-sample-university', 'Amihan Sample University'),
  ('luntian-sample-college', 'Luntian Sample College'),
  ('silangan-sample-institute-of-technology', 'Silangan Sample Institute of Technology'),
  ('perlas-sample-college-of-health', 'Perlas Sample College of Health'),
  ('habagat-sample-senior-high-school', 'Habagat Sample Senior High School'),
  ('tala-sample-science-high-school', 'Tala Sample Science High School'),
  ('narra-sample-academy', 'Narra Sample Academy'),
  ('kawayan-sample-integrated-school', 'Kawayan Sample Integrated School'),
  ('sampaguita-sample-junior-high-school', 'Sampaguita Sample Junior High School')
on conflict do nothing;

insert into school_programs (school_id, program_id)
select s.id, p.id from (values
  ('sample-high-school', 'junior-high stem abm humss gas tvl-ict'),
  ('bayani-sample-university', 'bs-accountancy bs-business-administration bs-computer-science bs-information-technology bs-architecture bs-civil-engineering bs-electrical-engineering bs-mechanical-engineering bs-nursing ab-political-science ab-communication bs-psychology beed bsed stem abm humss'),
  ('amihan-sample-university', 'bs-accountancy bs-hospitality-management bs-tourism-management bs-information-technology bs-civil-engineering bs-medical-technology bs-nursing bs-pharmacy bs-criminology bs-psychology bsed'),
  ('luntian-sample-college', 'bs-business-administration bs-hospitality-management bs-tourism-management bs-information-technology bs-criminology ab-communication beed bsed abm humss tvl-he'),
  ('silangan-sample-institute-of-technology', 'bs-computer-science bs-information-technology bs-architecture bs-civil-engineering bs-electrical-engineering bs-mechanical-engineering stem tvl-ict tvl-ia'),
  ('perlas-sample-college-of-health', 'bs-medical-technology bs-nursing bs-pharmacy bs-psychology stem'),
  ('habagat-sample-senior-high-school', 'abm humss gas tvl-ict tvl-he tvl-ia arts-design sports'),
  ('tala-sample-science-high-school', 'junior-high stem'),
  ('narra-sample-academy', 'junior-high stem abm humss gas arts-design'),
  ('kawayan-sample-integrated-school', 'junior-high gas tvl-he sports'),
  ('sampaguita-sample-junior-high-school', 'junior-high')
) as o(school, offers)
join schools s on s.slug = o.school
join programs p on p.slug = any(string_to_array(o.offers, ' '))
on conflict do nothing;

-- A student's name in parts and what they study. `name` still holds the whole
-- name. All of it is empty for staff and for students from before this.
alter table students add column last_name text;
alter table students add column first_name text;
alter table students add column middle_initial text;
alter table students add column suffix text;
alter table students add column year_level text;
alter table students add column program_id integer references programs(id);

-- Every change in a chat takes the next number, so that an open chat can ask
-- for whatever changed since the last number it saw.
alter table conversations add column revision integer not null default 0;
alter table messages add column revision integer not null default 0;
alter table messages add column kind text not null default 'text' check (kind in ('text', 'poll', 'pick'));
alter table messages add column poll_options text[];
alter table messages add column reply_to integer references messages(id) on delete set null;
alter table messages add column pinned_at timestamptz;
-- The text of a deleted message is really erased; only the row stays.
alter table messages add column deleted_at timestamptz;
create index on messages (reply_to) where reply_to is not null;
create index on messages (conversation_id) where pinned_at is not null;

create table message_reactions (
  message_id integer not null references messages(id) on delete cascade,
  student_id integer not null references students(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, student_id, emoji)
);
create table poll_votes (
  message_id integer not null references messages(id) on delete cascade,
  student_id integer not null references students(id) on delete cascade,
  choice integer not null,
  primary key (message_id, student_id)
);
alter table message_reactions enable row level security;
alter table poll_votes enable row level security;
