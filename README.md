# Student Classroom

Teachers create a class, share its code, and see, message or remove its students. Students get a unique ID, join classes with a code, form groups, and message their class, group, teacher or a classmate.

## Run it

Install Node.js 24, then:

```
npm install
npm run dev
```

Open http://localhost:3000. Get a teacher ID to create your own class, or a student ID to join one of these made-up classes: `MATH-7K2`, `SCI-4QX`, `ENG-9TB`, `ICT-3HV`.

All data is made up. Please keep it that way.

For tests and conventions see [CLAUDE.md](CLAUDE.md). For releases and rollback see [docs/release.md](docs/release.md).

## Not in this version

- Teacher approval. Anyone can get a teacher ID, but a teacher only controls the classes they create.
- Teacher access to group chats and to other people's direct messages.
- Password reset. A student who forgets their password needs a new ID.
- Limits on how many IDs one person can create.
