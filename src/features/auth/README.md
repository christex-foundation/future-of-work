<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# auth

Kept Earn sign-in. Privy token helpers and wrappers live here until they move into `src/sldtp/auth`.

The client auth facade (`auth-facade.ts`, `AuthFacadeProvider`, `useAuth`) is the load-on-intent owner. Public routes do not mount Privy on first paint. Privy mounts on sign-in intent, or after load for a returning session. The facade loads `privy-tree-lazy`, which loads `privy-tree`, so Privy and the Solana kit are two hops from `_app` and are not in measured route total. `requestAuth()` records a consume-once login intent so Header can reopen the dialog after that mount remounts the page tree. `/earn/signin` does not render `login-lazy` or call `requestAuth()` until the user taps Sign in; the tap shows a loading state immediately, then loads Privy (P5, P2). The sponsor layout still shows Login whenever the session is signed-out. `Header`, `AuthWrapper`, and the sponsor layout load `Login` through `login-lazy` (two hops), so the Login tree is not in listing-page total. Server wrappers are unchanged.

Do not add SLDTP roles or new product flows here. Those go in `src/sldtp/auth`.
