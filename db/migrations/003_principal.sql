alter table students drop constraint students_role_check;
alter table students add constraint students_role_check check (role in ('student', 'teacher', 'principal'));
