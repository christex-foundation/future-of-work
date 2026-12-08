<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# auth

Kept Earn sign-in. Privy token helpers and wrappers live here until they move into `src/sldtp/auth`.

The client auth facade (`auth-facade.ts`, `AuthFacadeProvider`, `useAuth`) is the load-on-intent owner. Public routes do not mount Privy on first paint. Privy mounts on sign-in intent, or after load for a returning session. Server wrappers are unchanged.

Do not add SLDTP roles or new product flows here. Those go in `src/sldtp/auth`.
