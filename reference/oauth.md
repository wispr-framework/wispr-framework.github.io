---
title: OAuth
description: Sign in with GitHub or Google — state, PKCE, and the one rule that prevents account takeover.
---

# OAuth

Requires `wispr/core ^0.2` and `wispr/database ^0.2`.

`wispr/oauth` adds "Continue with GitHub" and "Continue with Google" to an
application that already uses `wispr/countersign`. It is optional, and the kernel never
depends on it.

```php
$oauth = new OAuthController(
    providers: [
        'github' => new GitHub($http, getenv('GITHUB_CLIENT_ID'), getenv('GITHUB_CLIENT_SECRET')),
        'google' => new Google($http, getenv('GOOGLE_CLIENT_ID'), getenv('GOOGLE_CLIENT_SECRET')),
    ],
    accounts: $accounts,
    auth: $auth,
    session: $session,
    db: $db,
    afterLogin: '/dashboard',
);
```

The controller carries its own two routes, so registering it is enough:

| Route | Does |
|---|---|
| `GET /auth/{provider}` | writes `state` and the PKCE verifier to the session, redirects to the provider |
| `GET /auth/{provider}/callback` | checks `state`, exchanges the code, links or signs in, redirects |

## The three rules

Each one closes a way to take over an account.

**1. `state` is compared and then deleted.** A replayed callback fails, even if
the attacker has the whole URL.

**2. An identity that is already linked signs straight in** — whatever email the
provider returns *now*. The link is `(provider, provider_user_id)`, not the
address: an address can be recycled by a provider, a provider user id cannot.

**3. A new identity may attach to an existing account only when the provider says
the address is verified.** GitHub is read through `/user/emails` and only a
primary *verified* address counts; Google is read through `userinfo` and
`email_verified` must be true. An unverified address gets a `403`, and **nothing
is written**.

Without rule 3, any provider that hands out unverified addresses — or lets a user
type any address — would be a door into somebody else's account.

## What is stored

One row per link, in `oauth_identities`:

| Column | Meaning |
|---|---|
| `provider` | `github`, `google` |
| `provider_user_id` | the id at the provider |
| `user_id` | the account here |
| `created_at` | when the link was made |

A unique index on `(provider, provider_user_id)` is what makes the first rule
true: the second callback for the same identity cannot create a second account.

```sql
CREATE TABLE oauth_identities (
    id INTEGER PRIMARY KEY,
    provider VARCHAR(30) NOT NULL,
    provider_user_id VARCHAR(120) NOT NULL,
    user_id INTEGER NOT NULL,
    created_at VARCHAR(19) NOT NULL,
    UNIQUE (provider, provider_user_id)
);
```

## Adding a provider

Implement the interface; nothing else changes:

```php
interface Provider
{
    public function name(): string;
    public function usesPkce(): bool;
    public function authorizeUrl(string $state, string $codeChallenge): string;
    public function accessToken(string $code, string $codeVerifier): ?string;
    public function identity(string $accessToken): ?Identity;
}
```

`Identity` is the only shape the controller understands:
`provider`, `providerId`, `email`, `name`, `emailVerified`.

## Testing without a network

`GitHub` and `Google` take an `HttpClient` — one method, `request()`. A fake
client that returns canned JSON is all a suite needs; the package's own twelve
checks run exactly that way.

## Refusals

| Situation | Answer |
|---|---|
| unknown provider | `404` |
| `state` missing or different | `400`, nothing written |
| the provider refuses the code | `400` |
| address not verified | `403`, no identity written, no account created |
| identity already linked | signed in, no second row |

## Configuration

| Variable | Used by |
|---|---|
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `GitHub` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `Google` |

Callbacks to declare at the provider:
`https://example.com/auth/github/callback` and
`https://example.com/auth/google/callback`.

Apple and X are not implemented: Apple needs a signed client secret (a JWT key
to rotate), and X requires a paid tier for the endpoints this flow needs.
