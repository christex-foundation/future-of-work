# Journey map

The Playwright harness lives in `tests/e2e`. Specs are in `tests/e2e/journeys`. This file is the map. [README.md](README.md) is the Privy and database setup.

Journeys 1–4 run against today's `/earn` routes. Journey 5 is scripted against the admin step-up design and stays red until that screen exists. Journeys 6–8 are not scripted yet. No auth bypass and no test-only endpoint is added for any of them.

The Playwright step is capped at 3 minutes (`timeout-minutes: 3` on that CI step, and `globalTimeout` in `playwright.config.ts`). `pnpm install` and `pnpm build` sit outside the cap. If a scripted run goes over the cap, drop journey 8 first.

## UAT

Acceptance is signed off by a named Christex Foundation owner.

Playwright does not wait out code expiry and does not change the clock. Privy's dashboard documents the email one-time password as valid for **10 minutes** (Authentication, email login: "This password is valid for 10 minutes"). At UAT, confirm that setting on the Privy app, then enter a code after those 10 minutes and confirm it is rejected.

When a person walks the journeys by hand, the order is 6, 7, 1, 5, 8, then 2, 3, 4.

## 1. Talent email sign-in

Spec: `tests/e2e/journeys/01-talent-signin.spec.ts`. Scripted.

This spec walks the email-code screen for the talent, the employer, and the second employer, and saves those sessions. Journey 5 walks it again for the admin. The wrong-code and sign-out cases use a fresh login so they do not sign out the saved talent session. Expiry is not tested.

- A new email gets a code and lands on onboarding.
- An existing user lands on the dashboard.
- A wrong code is rejected.
- Sign-out ends the session.

## 2. Talent browses, filters, and submits

Spec: `tests/e2e/journeys/02-browse-and-submit.spec.ts`. Scripted.

- Listings load.
- A filter narrows the results.
- Submitting with the required fields succeeds.
- Missing fields block the submit, with a message.
- A duplicate submission to the same listing is blocked.
- The submission shows as Submitted.

The duplicate case uses the second sponsor's seeded listing, which already has one talent submission. Journey 4 marks a different listing as winner, so the two tests do not share that row.

## 3. Employer posts and publishes

Spec: `tests/e2e/journeys/03-employer-posts.spec.ts`. Scripted.

- An employer posts and publishes a listing, and it appears publicly.
- A non-employer cannot reach the create page, including by direct URL.
- The same refusal covers the sponsor dashboard routes by direct URL. The talent `storageState` is the non-employer.

## 4. Employer reviews a submission

Spec: `tests/e2e/journeys/04-review-submission.spec.ts`. Scripted.

- An employer sees submissions only for their own listings.
- Another employer cannot see them.
- Selecting a submission as winner shows it as selected or won on the talent's side.
- There is no `HIRED` status. The journey uses Select Winner.

## 5. Admin step-up

Spec: `tests/e2e/journeys/05-admin-step-up.spec.ts`. Scripted against the design. It stays red until the feature exists.

Follow the 28 Nov 2026 amendment of [ADR-0006](../../docs/adr/0006-identity-with-privy-roles-in-sldtp.md) on `integration` (`b29b56c`): a second Privy emailed code, not an authenticator app. The login sequence is in [data-flow.md](../../docs/architecture/data-flow.md) at that same commit. The copy of those docs on this branch is the earlier TOTP text.

The screen is not built yet. The spec assumes:

- Privileged page: `/admin/users/` is a gated stub. After step-up the only assertion is the heading `Users`.
- Step-up prompt: the emailed code is sent when the prompt opens. There is no Send button. The flow is heading `Enter the emailed code`, then the field labelled `Emailed code`. The static OTP is that code.
- A missing code shows `Enter the code from your email.` A wrong code shows `That code was not accepted.`
- A non-admin opening that URL sees heading `You do not have access`, or is sent back to the earn home. They are not offered the step-up prompt.
- Cookie name `sldtp-step-up`. SameSite is `Strict`. `Secure` is asserted only when the Playwright baseURL is `https:`. Logout is the existing user menu (`Log out`) on a button named `Admin`.
- The 8 hour and 15 minute lifetimes are not waited out.

- An admin signs in with the Privy code and attempts a privileged action, which prompts for a second emailed code (Privy email MFA in test mode).
- A correct code sets the step-up cookie and the action proceeds.
- A missing or wrong code is blocked.
- A non-admin is refused on admin routes, including by direct URL.
- The cookie is `HttpOnly` and `SameSite=Strict`, has a `Max-Age` of 8 hours or less, and is cleared on logout. `Secure` is asserted only when the Playwright baseURL is `https:`.
- A tampered or removed cookie is blocked on a privileged action.
- Do not test the 8 hour or 15 minute age limits, and do not change the clock. Those belong in Vitest.

The admin row is already in the seed (`role` string `ADMIN`). After a successful step-up the spec saves `tests/e2e/.auth/admin.json`.

## 6. Learner enrols and passes a quiz

Spec to add: `tests/e2e/journeys/06-learner-course.spec.ts`. Not scripted yet.

- A learner enrols.
- The learner completes a lesson.
- The learner passes a quiz scored on the server.
- The pass mark is enforced. `Quiz.passMark` is a percent ([data-model-final.md](../../docs/data-model-final.md)).
- The attempt limit is enforced. `Quiz.maxAttempts` defaults to 3.
- Progress persists.
- The learner resumes.

The learner row is already in the seed (`role` string `LEARNER`).

## 7. Offline lesson sync

Spec to add: `tests/e2e/journeys/07-offline-sync.spec.ts`. Not scripted yet.

- A downloaded course's lesson is completed offline.
- It syncs on reconnect without loss or duplicates.
- A quiz cannot be submitted offline. That is the current default. TODO tied to OFL-04.

[ADR-0011](../../docs/adr/0011-offline-learning-service-worker.md) describes scoring a quiz at sync. Until OFL-04 changes the default, this journey treats an offline quiz submit as refused.

## 8. Certificate

Spec to add: `tests/e2e/journeys/08-certificate.spec.ts`. Not scripted yet. Drop this journey first if the Playwright step exceeds 3 minutes.

- A certificate is issued on completion, as a PDF with a QR code.
- `/verify` shows it valid.
- After an admin revokes it, `/verify` shows it revoked.
- The current completion rule is every lesson plus a quiz pass. TODO tied to Q9.

`Certificate.serial` is the public id on the QR and on `/verify/[serial]` ([data-model-final.md](../../docs/data-model-final.md) §2.3). Revoke sets `revokedAt`.
