-- How often something was tried, such as wrong passwords from one connection.
-- `key` says what and by whom. Connections are stored only as a hash.
create table limits (
  key text primary key,
  n integer not null,
  resets_at timestamptz not null
);
create index on limits (resets_at);
alter table limits enable row level security;
