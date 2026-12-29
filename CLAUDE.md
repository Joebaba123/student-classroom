# Student Classroom

Many schools share one site. In each, teachers create classes and share the code; students get an ID, join by code, form groups and chat. First version due January 11, 2027.

## Rules
- **Made-up data only.** Never add real student names, IDs or messages, in seeds, tests or screenshots.
- Changes reach `main` by pull request with passing tests. Never deploy by hand: merging deploys staging, and a person approves production.
- Never edit a migration that has been merged. Add the next numbered file in `db/migrations/`.
- Migrations must work with the previous version of the app, because a rollback restores code and not data. Add first; remove in a later release.
- Every new table needs `enable row level security`, or Supabase exposes it publicly.
- `/` asks for a level, then `/find/<level>/<course>` shows only the schools that offer it (`school_programs`). Junior high skips the course. People enter at `/s/<school>/student`, `/teacher` or `/principal`, and the super admin at `/admin`. Nothing links to `/admin`.
- Signed-in pages are at `/<role>/...`, and each role has its own sign-in cookie, so one browser can hold several. `proxy.ts` reads the role from the address; scripts calling `/api` send it as `x-side`.
- Schools are closed to each other. Every query about people or classes must stay within one `school_id`, except for the super admin.
- Students sign up freely. A teacher needs a one-time code from their principal, and a principal one from the super admin. Codes are random and made with one click.
- A student's `name` is built from its parts in `lib/students.ts`, last name first. Staff names are one field.
- Change a chat only through `change()` in `lib/messages.ts`. It numbers each change, and open chats ask for what is newer.
- Anyone may message staff at their own school. A teacher can read the group chats of their classes but not write in them, and the group is told. Direct chats stay private to the two people. In a class chat, only the teacher runs polls, pins and random picks.
- The super admin can delete anything, so becoming one needs the `ADMIN_CODE` secret. Never write the real one in the repo.
- Signing up, signing in on a new device, resetting a password and changing an email all go through `/verify` and `lib/challenges.ts`. Nothing signs anyone in before the emailed code. `students.email` holds only confirmed addresses.
- No email is sent locally, where the page shows the code. On staging, `@example.com` addresses get a code worked out from `MAIL_TEST_KEY`. Production must never have that secret.
- New teachers and principals have `approval` other than `approved` until someone compares their ID and selfie (`lib/approvals.ts`). `requireStudent()` and `currentMember()` keep them out; queries about staff must check `approval` too. Their pictures are encrypted with `ID_PHOTO_KEY` and deleted at the decision, except that an approved selfie moves to `card_photos` for their own ID card. Never log, cache or copy them.
- Throw `WrongGuess` for a wrong password or code, and wrap the action in `limited()` from `lib/limits.ts`, which stops repeated guessing.
- `proxy.ts` sends a strict content security policy. Inline scripts and scripts or images from other sites are blocked.
- Everyone is a row in `students` with a `role`. Teachers manage only classes whose `teacher_id` is theirs.
- `record()` in `lib/watching.ts` adds to the super admin's activity list. Never pass it what a message says.
- Check membership in `lib/`, not in pages. `VISIBLE` in `lib/messages.ts` decides who can see a chat.

## Commands
- `npm run dev`: run locally. No setup; data lives in `.data/` (`npm run db:reset` clears it).
- `npm run typecheck`, `npm test`: types and core tests.
- `npm run build && npm run test:e2e`: browser tests, which use the built app.

## Layout
- `components/sections.tsx`: dashboards and class pages show one `Part` at a time, chosen in the sidebar, or in the Menu on a phone. Pass the same `sections` to `Shell` and `Sections`.
- `lib/`: all rules and SQL. Throw `UserError` for messages students should see.
- `app/`: pages, plus server actions in `app/actions.ts`. `components/`: shared UI.
- `docs/release.md`: setup, releases and rollback.
