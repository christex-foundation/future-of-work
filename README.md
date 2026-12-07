<div align="center">

![Superteam Earn Icon](/public/assets/square-logo-color.svg)

  <h2>Superteam Earn</h2>
  <p>
    <strong>An open source platform connecting crypto founders with elite talent to create bounties, and accelerate project completion</strong>
  </p>
  
  ![Project Status: Active](https://www.repostatus.org/badges/latest/active.svg)
  ![GitHub issues](https://img.shields.io/github/issues-raw/SuperteamDAO/earn)
  ![GitHub pull requests](https://img.shields.io/github/issues-pr/SuperteamDAO/earn)
  [![Follow](https://img.shields.io/twitter/follow/superteamearn.svg?style=social)](https://twitter.com/superteamearn)
</div>

## Fork and upstream sync

This repository is a public fork of [SuperteamDAO/earn](https://github.com/SuperteamDAO/earn). It is licensed under the GNU AGPL version 3. The terms are the verbatim [`LICENSE`](LICENSE) file. Christex Foundation maintains the fork as the SLDTP platform. The integration line is `main`: the Daybreak work, formerly the `redesign` branch.

- [Fork and upstream-sync strategy](docs/fork-and-upstream-sync.md)
- [Upstream leverage review](docs/upstream-leverage-review.md)
- [ADR 0002: Fork code rules](docs/adr/0002-fork-code-rules.md)

The setup notes below are the upstream Earn instructions and still describe this tree.

## 🔗Official Links

- <img src="https://earn.superteam.fun/favicon.ico" title="Superteam Earn Icon" alt="superteam-earn-icon" width="24" height="24" /> Superteam Earn website - [https://earn.superteam.fun](https://earn.superteam.fun)
- <img src="https://superteam.fun/favicon.png" title="Superteam Icon" alt="superteam-icon" width="24" height="24" /> Superteam website - [https://superteam.fun](https://superteam.fun)
- <img src="https://x.com/favicon.ico" title="Superteam Earn X Icon" alt="superteam-earn-x-icon" width="24" height="24" /> Superteam Earn X/Twitter - [https://x.com/superteamearn](https://x.com/superteamearn)

## 🛠️Development Setup

### Prerequisites

- <img src="https://avatars.githubusercontent.com/u/9950313" title="NodeJS" alt="nodejs" width="28" height="28" /> [NodeJS](https://nodejs.org/en)
- <img src="https://avatars.githubusercontent.com/u/1775323" title="Postgres" alt="postgres" width="28" height="28" /> [PostgreSQL 17](https://www.postgresql.org)
- <img src="https://avatars.githubusercontent.com/u/21320719" title="pnpm" alt="pnpm" width="28" height="28" /> [pnpm](https://pnpm.io)
- <img src="https://avatars.githubusercontent.com/u/81824329" title="Privy" alt="privy" width="28" height="28" /> [Privy](https://www.privy.io)
- <img src="https://avatars.githubusercontent.com/u/1460763" title="Cloudinary" alt="cloudinary" width="28" height="28" /> [Cloudinary](https://cloudinary.com)
- <img src="https://avatars.githubusercontent.com/u/109384852" title="Resend" alt="resend" width="28" height="28" /> [Resend](https://resend.com)

### Getting Started

1. Clone the repository into a public Github repository (or fork it):

   ```bash
   git clone https://github.com/SuperteamDAO/earn.git
   ```

2. Navigate to the project directory:

   ```bash
   cd earn
   ```

3. Install the dependencies:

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

- <img src="https://avatars.githubusercontent.com/u/81824329" title="Privy" alt="privy" width="28" height="28" /> [Privy](https://www.privy.io/) setup:
  - Create a new privy app, Client Side Web App
  - Add env variables `NEXT_PUBLIC_PRIVY_APP_ID` and `PRIVY_APP_SECRET`
  - Update the setting to include server side environment
  - Add env variable `PRIVY_VERIFICATION_KEY` (hidden under 'Verify with key instead' in Privy App settings)
  - Enable Solana External Wallets and Google social sign in
  -
- <img src="https://avatars.githubusercontent.com/u/109384852" title="Resend" alt="resend" width="28" height="28" /> [Resend](https://resend.com) setup:
  - Production only. Do not set `RESEND_API_KEY` outside production.
  - Outside production the app logs the template and recipient domain and does not send.
- <img src="https://avatars.githubusercontent.com/u/1460763" title="Cloudinary" alt="cloudinary" width="28" height="28" /> [Cloudinary](https://cloudinary.com/) setup:
  - To obtain your `CLOUDINARY_*` API keys, visit the Cloudinary dashboard.
- <img src="https://avatars.githubusercontent.com/u/109384852" title="Jupiter" alt="jupiter" width="28" height="28" /> [Jupiter](https://jup.ag/) API setup:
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

❗NOTE: If you are facing any issues with setup, feel free to contact [Abhishek](https://twitter.com/abhwshek) or [Jayesh](https://twitter.com/jayeshvp24)

6. Run the development server
   ```bash
   pnpm dev
   ```

## ⭐Contributing

We welcome contributions from everyone! Whether it's submitting an issue, a pull request, or suggesting new ideas, your input is highly valued. Check out our [contributing guide](CONTRIBUTING.md) for guidelines on how to proceed.

Facing an issue? Please feel free to reach out to [Abhishek](https://twitter.com/abhwshek), [Jayesh](https://twitter.com/jayeshvp24) or [Pratik](https://twitter.com/jayeshvp24)

### Why should you contribute to Earn?

- Consistent, good-quality contributions will earn you [contributor](https://docs.superteam.fun/the-superteam-handbook/getting-started/community-structure) status in the Superteam of your preference! Contributors get special access to channels on Discord, preferential entry to events, and is a great stepping stone to becoming a Superteam member.
- Get [XP](https://docs.superteam.fun/the-superteam-handbook/community/the-reputation-system) if you're already a Superteam Member or Contributor
- Unwavering love and support from the Superteam Earn team!

### Contributors

<a href="https://github.com/SuperteamDAO/earn/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=SuperteamDAO/earn" />
</a>

## 📊Repo Activity

<img width="100%" src="https://repobeats.axiom.co/api/embed/a82375612cac34000c44afc158c634bc0802a712.svg" />
