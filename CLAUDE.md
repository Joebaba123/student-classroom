# Student Classroom

Teachers create classes and share the code. Students get an ID, join by code, form groups and chat. First version due January 11, 2027.

## Rules
- **Made-up data only.** Never add real student names, IDs or messages, in seeds, tests or screenshots.
- Changes reach `main` by pull request with passing tests. Never deploy by hand: merging deploys staging, and a person approves production.
- Never edit a migration that has been merged. Add the next numbered file in `db/migrations/`.
- Migrations must work with the previous version of the app, because a rollback restores code and not data. Add first; remove in a later release.
- Every new table needs `enable row level security`, or Supabase exposes it publicly.
- Students enter at `/student`, teachers at `/teacher`, the principal at `/principal`. Student and teacher pages never link to another side.
- A principal can delete anyone, so becoming one needs the `PRINCIPAL_CODE` secret. Never write the real one in the repo.
- Teachers and principals are rows in `students` with that `role`. Teachers manage only classes whose `teacher_id` is theirs.
- Check membership in `lib/`, not in pages. `VISIBLE` in `lib/messages.ts` decides who can see a chat.

## Commands
- `npm run dev`: run locally. No setup; data lives in `.data/` (`npm run db:reset` clears it).
- `npm run typecheck`, `npm test`: types and core tests.
- `npm run build && npm run test:e2e`: browser tests, which use the built app.

## Layout
- `lib/`: all rules and SQL. Throw `UserError` for messages students should see.
- `app/`: pages, plus server actions in `app/actions.ts`. `components/`: shared UI.
- `docs/release.md`: setup, releases and rollback.
