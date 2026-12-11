# Contributing to Earn

### How to Contribute

1. Fork this repository to your own GitHub account and then clone it to your local device.

2. Create a new branch where you'll do your work.
   ```bash
   git checkout -b my-new-feature
   ```
3. Install Node 24 and pnpm 10.34.9 from `mise.toml` (`mise install`, or any matching Node 24 and pnpm), then install the dependencies with:
   ```bash
   pnpm i
   ```
4. Set up your `.env` file.

- Start by copying the `.env.example` file to a new file named `.env`. This file will store your local environment settings.

- Database setup (Postgres 17). The app uses pooled `DATABASE_URL`. Migrate and Prisma CLI use `DATABASE_URL_UNPOOLED`. Locally they may be the same value.

  ```bash
  # macOS
  brew install postgresql@17
  brew services start postgresql@17
  createdb earn_db

  # Ubuntu/Debian
  sudo apt update
  sudo apt install postgresql-17
  sudo -u postgres createdb earn_db
  ```

  Set both URLs in `.env`:

  ```
  DATABASE_URL='postgresql://USER:PASSWORD@127.0.0.1:5432/earn_db'
  DATABASE_URL_UNPOOLED='postgresql://USER:PASSWORD@127.0.0.1:5432/earn_db'
  ```

  Apply migrations to an empty Postgres 17 database:

  ```bash
  pnpm exec prisma generate
  pnpm exec prisma migrate deploy
  ```

  Load the synthetic QA seed. The command refuses unless `SEED_ALLOW` is exactly `staging`, and unless `STAGING_NEON_ENDPOINT` matches `DATABASE_URL` when `PRODUCTION_DATABASE_URL` is unset. See [Load synthetic QA data](docs/dev-staging-data.md).

  ```bash
  SEED_ALLOW=staging pnpm db:seed
  ```

- Resend is production only. Do not set `RESEND_API_KEY` in development, staging, or preview. Outside production the app logs the template name and does not send. Sign-in uses Privy email, not Resend.

- Set up Jupiter API:
  - Visit [portal.jup.ag](https://portal.jup.ag) to generate a free API key
  - Add `JUPITER_API_KEY` to your `.env` file
  - Required for token price fetching functionality

- Set up Solana RPC:
  - Set `NEXT_PUBLIC_RPC_URL` (host only, no scheme) and `NEXT_PUBLIC_RPC_WS_URL` in your `.env` file. Both are required for wallet-related features.
  - You can use a public RPC endpoint or get one from providers like [Helius](https://helius.dev/), [Triton.one](https://triton.one/).
    ```
    NEXT_PUBLIC_RPC_WS_URL='wss://api.mainnet-beta.solana.com?api-key=abc-xyz'
    ```
    > **Note:** Public endpoints have rate limits. For development, consider using devnet: `wss://api.devnet.solana.com`

6. Start Developing
   ```bash
   pnpm dev
   ```

## Making a Pull Request

- Open the pull request against `develop`.
- Title it as a Conventional Commit, for example `feat(auth): add emailed step-up`. Allowed types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`, and `ops`.
- Fill the seven template sections: Why, What changed, Scope, Tradeoffs, Blast radius, Verification, Skills.
- Start the body with `Part of #N`. Do not use `Closes`, `Fixes`, or `Resolves`.
- A pull request into `main` must come from `develop`, or from `hotfix/<name>` or `ops/<name>`.
- Gated paths in `.github/gates.yml` need their label. `cto-approved` covers auth, wallet, prisma, sponsor-dashboard payment and payout files, workflows, licence files, and waivers. `qa-approved` covers `tests/acceptance/**`. `deps-approved` covers `package.json` and `pnpm-lock.yaml`. `security-cleared` is never required on pull requests into `develop` or `release/*`, for any path. It is required only on pull requests into `main` (`release/*` and `hotfix/*`), for every path. Only a GitHub account on that label's allowlist in `.github/gates.yml` counts. On a pull request into `main`, `security-cleared` counts only at the exact current head. Any later commit does not count. Other labels are tied to the gated patch at the head when they were added, and on `main` that patch includes `.github/workflows/**`. After a gated change, an allowed account removes the label and adds it again at the current head. Adding the label re-runs `gates`. A pull request from `release/*` into `main` also needs `cto-approved` and a head that is an ancestor of `origin/develop`. The evaluator runs `git fetch --no-tags origin develop` and `git merge-base --is-ancestor HEAD origin/develop`. Fetch or check errors fail closed. Path gates stay skipped only in that ancestor case. `hotfix/*` into `main` uses the path gates plus `security-cleared`.
- GitHub runs `.github/workflows/gates.yml` from `main` because `pull_request_target` workflows come from the default branch. The job checks out the pull request base and reads `scripts/ci/pr-gates.mjs` and `.github/gates.yml` from `BASE_SHA`. A config or evaluator change applies to pull requests into `develop` once it is on `develop`, and to pull requests into `main` once it is on `main`. Only a change to `.github/workflows/gates.yml` itself needs a `hotfix/*` pull request into `main` before it runs.
- After you open a non-draft pull request into `develop`, run `gh pr merge --auto --squash`. There is no merging bot.
- Check "Allow edits from maintainers" so reviewers can push fixes. See [Allowing changes to a pull request branch created from a fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/allowing-changes-to-a-pull-request-branch-created-from-a-fork).

## Guidelines for committing pnpm lockfile

Do not commit your `pnpm-lock.yaml` unless you've made changes to the `package.json`. If you've already committed `pnpm-lock.yaml` unintentionally, follow these steps to undo:

If your last commit has the `pnpm-lock.yaml` file alongside other files and you only wish to uncommit the `pnpm-lock.yaml`:

```bash
git checkout HEAD~1 pnpm-lock.yaml
git commit -m "Revert pnpm-lock.yaml changes"
```

If you've pushed the commit with the `pnpm-lock.yaml`:

1.  Correct the commit locally using the above method.
2.  Carefully force push:

```bash
git push origin <your-branch-name> --force
```

If `pnpm-lock.yaml` was committed a while ago and there have been several commits since, you can use the following steps to revert just the `pnpm-lock.yaml` changes without impacting the subsequent changes:

1. **Checkout a Previous Version**:
   - Find the commit hash before the `pnpm-lock.yaml` was unintentionally committed. You can do this by viewing the Git log:
     ```bash
     git log pnpm-lock.yaml
     ```
   - Once you have identified the commit hash, use it to checkout the previous version of `pnpm-lock.yaml`:
     ```bash
     git checkout <commit_hash> pnpm-lock.yaml
     ```

2. **Commit the Reverted Version**:
   - After checking out the previous version of the `pnpm-lock.yaml`, commit this change:
     ```bash
     git commit -m "Revert pnpm-lock.yaml to its state before unintended changes"
     ```

3. **Proceed with Caution**:
   - If you need to push this change, first pull the latest changes from your remote branch to ensure you're not overwriting other recent changes:
     ```bash
     git pull origin <your-branch-name>
     ```
   - Then push the updated branch:
     ```bash
     git push origin <your-branch-name>
     ```
