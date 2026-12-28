# Student Classroom

Students get a unique ID, join classes with a code, form groups, and message their class, group or a classmate.

## Run it

Install Node.js 24, then:

```
npm install
npm run dev
```

Open http://localhost:3000. Try these class codes: `MATH-7K2`, `SCI-4QX`, `ENG-9TB`, `ICT-3HV`.

All data is made up. Please keep it that way.

For tests and conventions see [CLAUDE.md](CLAUDE.md). For releases and rollback see [docs/release.md](docs/release.md).

## Not in this version

- Teacher accounts. Classes come from `lib/seed.ts`.
- Password reset. A student who forgets their password needs a new ID.
- Limits on how many IDs one person can create.
