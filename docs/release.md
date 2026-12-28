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
| | | | | | Not practiced yet |

## One-time setup

1. **GitHub**: a public repository. On the free plan, required reviewers don't work in private ones, and Deploy refuses to continue without a reviewer.
2. **Databases**: two separate Postgres databases, one per site.
3. **Vercel**: two projects, one per site, not connected to Git (GitHub Actions deploys them). In each, set `DATABASE_URL` for Production as a sensitive variable.
4. **GitHub > Settings > Environments**: create `staging` and `production`. Allow only the `main` branch in both. In `production`, add a required reviewer. In each, set:
   - Secrets: `VERCEL_TOKEN`, `DATABASE_URL`, and `DATABASE_CA_CERT` if the database needs it (also set it in Vercel)
   - Variables: `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `APP_URL`
5. **GitHub > Settings > Rules**: on `main`, require a pull request and the checks `Types and core tests` and `Browser tests`.
