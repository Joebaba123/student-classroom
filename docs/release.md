# Releases

1. Open a pull request. **Tests** runs on it.
2. Merge it. **Deploy** tests again, then updates staging.
3. Look at staging. Then open the Deploy run in GitHub Actions, choose **Review deployments**, and approve production.

`<site>/api/health` shows which commit is live.

## Roll back

GitHub > Actions > **Roll back** > Run workflow > choose the site. Production also asks for approval. The run passes only when a different, healthy version is live.

- It goes back **one version**, the limit on Vercel's free plan. To go further, revert the change in a pull request.
- It restores code, not data. Database changes stay, which is why migrations must work with the previous version.
- Next, fix or revert the problem on `main`. The next deployment takes over the live site again.

### Practice log

Practice on staging before the first production release, and after any change to the release workflows: merge a small visible change, roll back staging, check the site, then deploy again.

| Date | Site | From | To | Time taken | Result |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Staging | `59dbe79` | | 91 s | Failed: the site didn't change, because `vercel rollback` without an id only reports its status. The workflow now names the version. |
| 2026-12-28 | Staging | `c898744` | `59dbe79` | 39 s | Passed. Signing up, joining a class, joining a group and chatting all worked on the older version, with the newer database. |

## One-time setup

1. **GitHub**: a public repository. On the free plan, required reviewers don't work in private ones, and Deploy refuses to continue without a reviewer.
2. **Databases**: two separate Neon projects, one per site.
3. **Vercel**: a token limited to one team. Deploy creates the two projects, `student-classroom-staging` and `student-classroom-production`, and gives each its `DATABASE_URL`.
4. **GitHub > Settings > Environments**: create `staging` and `production`. Allow only the `main` branch in both. In `production`, add a required reviewer. In each, set the secrets `VERCEL_TOKEN`, that site's own `DATABASE_URL` and `ADMIN_CODE`, and `MAIL_USER` and `MAIL_PASSWORD`: a Gmail address that sends the codes, and an app password made in that account. Gmail allows about 500 emails a day. `ID_PHOTO_KEY` is at least 32 random characters, different for each site; it encrypts ID pictures, and changing it makes the ones still waiting, and the pictures on ID cards, unreadable. `MAIL_TEST_KEY`, any long random text, goes in `staging` only.
5. **GitHub > Settings > Rules**: on `main`, require a pull request and the checks `Types and core tests` and `Browser tests`.

To change the super admin code, replace `ADMIN_CODE` in the environment, then deploy again. Existing super admins keep their accounts.

The Vercel token expires. When it does, create a new one and replace it in both environments.
