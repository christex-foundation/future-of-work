# ADR-0023: Baseline security headers

- Status: Accepted
- Date: 2026-12-01
- Deciders: CTO readiness criterion R-20
- Relates to: [ADR-0004](0004-hosting-on-prem-primary-cloud-standby-cdn.md), [deployment](../architecture/deployment.md)

Updated: cleanup PR 5 removes the identity-check, spreadsheet, and analytics hosts from the policy and denies camera, microphone, and geolocation.
Updated: FND-16 removes Google Fonts and unpkg from style-src and font-src. Fonts are self-hosted woff2 with font-display: swap.
Updated: ADR-0039. Production script-src is hashed. `headers()` no longer sends Content-Security-Policy.
Updated: 12 Dec 2026. ADR-0039 superseded. `src/proxy.ts` sends a short enforced `Content-Security-Policy` (`frame-ancestors`, `base-uri`, `object-src`, `form-action`) and the full policy as `Content-Security-Policy-Report-Only`. The hash pipeline is removed.

## Context and problem statement

Responses from `next.config.ts` sent `X-Frame-Options` and a Content Security Policy. They did not send HSTS, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy`. The policy also named `wss://earn-vibe-production.up.railway.app`, an upstream Superteam host.

Readiness criterion R-20 requires those headers on every response, and a Content Security Policy that names only live third parties. At the data centre, Nginx terminates TLS and sends the same HSTS value. The app still sends it, so a response is covered when the proxy does not add the header.

## Decision drivers

- One list of header values, sent from `headers()`
- The existing Content Security Policy stays as strict as it is now
- Sumsub KYC, Privy, Cloudinary, and the YouTube embeds keep working
- HSTS is not submitted to the browser preload list

## Considered options

1. Leave the values inline in `next.config.ts` and add the missing headers there
2. One function, `baselineSecurityHeaders` in `src/lib/security-headers.ts`, and `headers()` only attaches that list (chosen)
3. Copy the upstream commit that added the headers and then removed HSTS and `Permissions-Policy`

Option 3 drops HSTS because Vercel sends it. This app also runs behind Nginx, which is not Vercel. R-20 names the HSTS value, so the app sends it.

## Decision outcome

Option 2. `baselineSecurityHeaders` returns this list for source `/:path*`:

- `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` denying unused features, listed below
- `X-Frame-Options: SAMEORIGIN`
- `Content-Security-Policy` is not on this list. `src/proxy.ts` sets a short enforced policy (`frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, `form-action 'self'`) and the full policy, including `script-src` without hashes, as `Content-Security-Policy-Report-Only`. See [ADR-0039](0039-csp-method.md).

`max-age` is 31536000 seconds (one year). `includeSubDomains` is the R-20 value. There is no `preload`. Preload is a one-way public list, and R-20 does not ask for it.

`Referrer-Policy` stays `strict-origin-when-cross-origin`. A stricter value such as `no-referrer` was not shown to be safe for Privy.

`Permissions-Policy` denies accelerometer, ambient-light-sensor, bluetooth, browsing-topics, clipboard-read, display-capture, gamepad, gyroscope, hid, interest-cohort, magnetometer, midi, payment, screen-wake-lock, serial, speaker-selection, usb, and xr-spatial-tracking.

Camera, microphone, and geolocation are not denied. `@sumsub/websdk` 2.5.0 sets its iframe `allow` to `camera; microphone; geolocation; clipboard-write`. A parent `camera=()` (or the same for microphone or geolocation) would block that iframe. The app does not call `getUserMedia` or `navigator.geolocation` itself. KYC still mounts `SumsubWebSdk`. `clipboard-write`, `autoplay`, `encrypted-media`, and `fullscreen` are not denied, because copy buttons and the YouTube iframes use them.

The Content Security Policy no longer names `wss://earn-vibe-production.up.railway.app`. No rendered page opens that socket. `VibeCard` still contains the URL, and no other file imports `VibeCard`. `upgrade-insecure-requests` stays production only on the report-only policy. `src/proxy.ts` sets the two CSP headers. `headers()` in `next.config.ts` does not, so Next cannot AND a second policy with them.

`src/pages/api/token-icon.ts` no longer sets `X-Content-Type-Options`. The shared list already does.

## Consequences

- Good: one function owns the values. The unit test fails if a required header changes, if the earn-vibe host returns, or if camera, microphone, or geolocation is denied.
- Bad: HSTS with `includeSubDomains` applies to every subdomain of the hostname that sends it. A subdomain that still serves plain HTTP will break for browsers that have seen this header. `preload` is omitted so that effect stays reversible.
- Bad: Nginx should send the same HSTS value. Two different `max-age` values on one response are ambiguous. The proxy config is not in this repository.

### Confirmation

`tests/unit/security-headers.test.ts` calls `baselineSecurityHeaders`, `contentSecurityPolicy`, and `next.config.ts` `headers()`.
