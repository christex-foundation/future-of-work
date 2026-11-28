# Browse listings

A visitor opens the board, filters by craft, and opens one published listing. No account is required.

## Sub-features

- `browse-all` opens the full board at `/earn/all`.
- `browse-home` opens the shorter board on `/earn`.
- `browse-category` keeps a Design listing visible after the Design category button.
- `browse-open-listing` opens the public listing page from a card.

## How to get to it (user POV)

- Open `/earn/all`. The level-1 heading contains `own cover`. Tabs are `Bounties`, `Projects`, and `All`. Category buttons are `All`, `Content`, `Design`, `Development`, and `Other`. Sort buttons are `Freshest`, `Biggest reward`, and `Most active`.
- Open `/earn`. The hero link `Browse all opportunities` jumps to `#listings` on that page. Category buttons are `All`, `Design`, `Development`, `Content`, and `Other`. Sort buttons are `Freshest`, `Biggest prize`, and `Most active`.
- Open `/earn/opportunities`. Cards render there. The status menu labeled `Filter` is not on this page.
- A newcomer who is signed in and has not filled a talent profile may also see `Browse all →` on `/earn`, linking to `/earn/all`. Anonymous visitors do not see that link. `StartHereRail` returns nothing when there is no user.

## Driving it with Playwright

Preconditions:

- Doctor reports `database=up` and `slug=design-fow-brand-kit rows=1`.
- `auth=blocked reason=placeholder` is allowed for this feature. The placeholder app id lets the page render. It does not sign anyone in.

- **Open the full board.** Go to `/earn/all`. Wait for `getByRole('heading', { name: /own cover/ })`. The seeded card is `getByRole('link', { name: /Design the Future of Work Brand Kit/ })`.
- **Filter by craft.** Click `getByRole('button', { name: 'Design', exact: true })`. The same link is still visible. The listing skills JSON is `Design`.
- **Open the listing.** Click that link. The URL is `/earn/listing/design-fow-brand-kit`. Wait for `getByRole('heading', { level: 1, name: 'Design the Future of Work Brand Kit' })`.
- **Confirm the row.** `GET /api/listings?context=all&tab=all&category=Design&status=open&sortBy=Date&order=asc` contains slug `design-fow-brand-kit`. `SELECT slug, title, status, isPublished, type FROM Bounties WHERE slug = 'design-fow-brand-kit'` returns status `OPEN`, `isPublished` true, and type `bounty`.
- **Run the scripted drive.** `bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh`.

## Gotchas

- The home board requests 10 listings. `/earn/all` does not set a take limit. Prove the seeded title on `/earn/all` when it is missing from the home board.
- The first paint of `/earn/all` does not select `Freshest`. The default sort is date ascending. `Freshest` is date descending.
- `ListingFilters`, the menu whose trigger text is `Filter` and whose items include `Open` and `Completed`, renders only when `ListingsSection` shows its header. That header is for sponsor, bookmarks, and pro contexts. `/earn/opportunities` and `/earn/all` do not show it. Pull request 8 journey 2 clicks `Filter` on `/earn/opportunities`. On this tree that control is absent. A category click is not a substitute, and this file does not claim the status filter was proved.
- `scripts/seed-listings.mjs` writes `scripts/.seeded-listings-ids.json`. Leave that file out of git. A second run without the slug guard inserts nothing useful and hits the unique slug.
- `CONVERSION_POPUPS_ENABLED` in `src/features/conversion-popups/atoms.ts` is false, so no popup covers the board.
- There is no `data-testid` on the cards. The link's accessible name includes the title.
