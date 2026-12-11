<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# OFL-00 offline shell spike

- Status: filed for [#113](https://github.com/christex-foundation/future-of-work/issues/113). Emulated devices only.
- Relates to: spec §19.2, §19.3, §19.7, §19.11, ADR-0011, Serwist shell [#246](https://github.com/christex-foundation/future-of-work/pull/246)

This is the written result for I113-1. It names the profiles, the method, the numbers, and a confirmed or changed verdict for each of the four spec sections.

## Devices

Both profiles ran against a local `pnpm build` then `pnpm start` production server (Playwright 1.65.1, Serwist 9.6). The database was an empty Postgres 17 with migrations applied. `APP_ENV` was `test`. Service workers need that production build.

| Profile | Engine | Viewport | Extra |
| --- | --- | --- | --- |
| Playwright `devices['Moto G4']` | Chromium 159 | 360 × 640, device scale 3, touch | CDP Slow 4G (150 ms RTT, 1.6 Mbps down, 750 kbps up) and `Emulation.setCPUThrottlingRate` 4 |
| Playwright `devices['iPhone 13']` | WebKit 27.2 | 390 × 664, device scale 3, touch | No CDP. Throttle APIs are Chromium only |

A later real-device check on David's phones is pending in the QA pass. It is not part of this filing.

## Method

Each Chromium first-load figure is three runs in a fresh context. Each repeat-load figure is three reloads of a context that already controlled the worker. WebKit first and repeat loads used the same pattern over HTTPS, three runs each. The limiter for the Chromium first load is Slow 4G plus 4× CPU on first-load JavaScript, not the 937-byte precache. Repeat loads are faster because the browser HTTP cache keeps the JS chunks. The worker does not precache those chunks.

The script waited for `navigator.serviceWorker.ready`, then reloaded once so the worker could control the page (`skipWaiting` and `clientsClaim` are false). Offline checks used `browserContext.setOffline(true)`, then reloaded `/`, opened `/offline.html`, and opened `/earn/jobs`. A same-origin `fetch` of `/healthz` probed whether offline also cuts non-navigation requests. Storage used `navigator.storage.estimate()` and `persist()`. Cloudinary CORS used a public progressive MP4 on the delivery origin: `HEAD`, then `GET` with `Range: bytes=0-1`. The update check appended bytes to `public/sw.js` and reloaded.

WebKit against loopback HTTP never registered the worker. `NODE_ENV=production` adds `upgrade-insecure-requests` to the CSP, and WebKit upgrades those requests to HTTPS. Chromium does not upgrade loopback HTTP. The WebKit numbers below are from a local HTTPS reverse proxy with `ignoreHTTPSErrors`. TST-09 must not point a WebKit project at plain HTTP.

## Results

Precache budget, from `scripts/check-bundle-budget.mjs` after this build: 10,982 bytes gzip for `public/sw.js` plus one precache URL, against a 307,200 byte cap. `public/sw.js` is 32,426 bytes raw (10,541 gzip). `public/offline.html` is 937 bytes raw (457 gzip). `/sw.js` is served with `Cache-Control: no-cache`. The precache holds `/offline.html` only.

| Measurement | Chromium, Moto G4, Slow 4G, 4× CPU | WebKit, iPhone 13, HTTPS, no throttle |
| --- | --- | --- |
| First load, DOMContentLoaded | median 4,434 ms, range 4,423 to 4,482 ms, three runs | median 204 ms, range 192 to 327 ms, three runs |
| First load, load event | median 4,702 ms, range 4,678 to 4,726 ms | first run 468 ms, then 264 and 279 ms |
| Reload that takes control | 311 to 362 ms | 154 to 185 ms |
| Repeat load, DOMContentLoaded | median 249 ms, range 239 to 254 ms, three runs | median 99 ms, range 84 to 192 ms, three runs |
| Origin storage after install | 38,868 bytes used (32,426 worker, 6,442 Cache API). Quota about 10 GiB on this desktop Chromium | 937 bytes used. Quota 1,048,576,000 bytes |
| `navigator.storage.persist()` | false | false |

Offline, Chromium `setOffline(true)` with no prior CDP throttle: `fetch('/healthz')` throws `TypeError`, a reload of `/` shows **You need a connection** in 33 ms, `/offline.html` still shows that page, and `/earn/jobs` shows the same fallback. Caches still hold only `/offline.html`. The already-rendered home page stays on screen if you go offline without a reload.

Mixing CDP Slow 4G and then `setOffline(true)` leaves `fetch()` online (200 from `/healthz`) while navigation still falls back. CDP `Network.emulateNetworkConditions` with `offline: true` cuts `fetch()` but served the live home page on reload, so it did not fail the worker's navigation fetch. TST-09 should use `setOffline(true)` alone for offline journeys, and CDP Slow 4G only on online throttled journeys.

`Storage.overrideQuotaForOrigin` at 1 MiB and at 5 MiB did not change `estimate().quota` in this Chromium. Low-quota tests cannot use that call as written.

After `public/sw.js` changed, `registration.waiting` was set and the open tab stayed on the previous worker. That matches `skipWaiting: false`.

Cloudinary delivery: `HEAD` returned 200, `Access-Control-Allow-Origin: *`, `Accept-Ranges: bytes`, body 9,094,354 bytes. `Range: bytes=0-1` returned 206 with `Content-Range: bytes 0-1/9094354`. A CORS `fetch` from the page did not throw. Opaque responses are not required for that origin.

This lab used a placeholder Privy app id. No Privy iframe mounted. The fallback page has no Privy script and does not wait for one. `getAccessToken()` against a real Privy session is pending on the real-device pass.

## Spec verdicts

| Section | Verdict | Reason |
| --- | --- | --- |
| §19.2 Service worker and PWA | confirmed | Serwist config mode emits `sw.js`. The worker registers at `/`, precaches `/offline.html`, and stays under 1.5 MB by a wide margin (10,982 bytes gzip). `/sw.js` is `Cache-Control: no-cache`. `worker-src 'self'` and `manifest-src 'self'` are present. A new worker waits. `/learn` HTML is not in the precache yet. That is OFL-01b, not a change to this section. |
| §19.3 What gets cached, and downloads | confirmed | The shell cache is the offline page only. CORS fetches of a progressive MP4 from the Cloudinary delivery origin return `Access-Control-Allow-Origin: *` and answer byte ranges with 206. Whole-file retry (OFL-02f) is not indicated. Lesson packs are not in this slice. |
| §19.7 Auth while offline | confirmed | The fallback page does not load Privy. The already-rendered shell stayed visible after `setOffline` without a reload. The worker must not wait for Privy. A real refresh-token failure is pending on devices. |
| §19.11 Test approach | changed | `browserContext.setOffline(true)` in Playwright 1.65.1 does cut the worker's fetches when CDP network emulation is not also applied. Keep that as the offline switch. Do not chain CDP Slow 4G into `setOffline` if `fetch()` must fail. Do not use CDP `offline: true` in place of `setOffline` for navigation fallback. `Storage.overrideQuotaForOrigin` did not change quota here, so low-quota tests need another method. A WebKit project against HTTP never installs the worker, because production CSP includes `upgrade-insecure-requests`. Serve HTTPS for WebKit. |

## I113-2 was missed

I113-2 required this spike result before OFL-01a merged. OFL-01a merged as [#246](https://github.com/christex-foundation/future-of-work/pull/246) first. This filing measures that shell after the fact.

## Pending real-device check

A check on David's phones remains for the QA pass: a low-end Android Chrome and iPhone Safari, including Privy with a real app, `persist()` under a real engagement signal, and a live Slow 4G or 3G network. This document does not replace that pass.
