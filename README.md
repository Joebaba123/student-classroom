# Student Classroom

Many schools share one site, each closed to the others. Teachers create a class, share its code, and see, message or remove its students. Students get a unique ID, join classes with a code, form groups, and message their class, group, classmates, teachers and principal.

## Run it

Install Node.js 24, then:

```
npm install
npm run dev
```

Open http://localhost:3000 and choose a level, a course and a school, then student or teacher. The super admin starts at `/admin`; on your own computer the code is `LOCAL-SUPER-ADMIN`. The super admin adds schools and makes principal codes, principals make teacher codes, and each code works once. A student at Sample High School can join one of these made-up classes: `MATH-7K2`, `SCI-4QX`, `ENG-9TB`, `ICT-3HV`.

All data is made up. Please keep it that way.

For tests and conventions see [CLAUDE.md](CLAUDE.md). For releases and rollback see [docs/release.md](docs/release.md).

## Not in this version

- Teacher access to group chats and to other people's direct messages.
- Moving an account to another school.
- Alerts. The super admin sees problems by opening `/dashboard`; if the whole site or its database is down, look at the logs in Vercel instead.
- Password reset. A student who forgets their password needs a new ID.
- Limits on how many IDs one person can create.
