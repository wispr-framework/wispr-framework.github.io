---
title: Auth
description: Login, optional sign-up, password reset, magic links and social sign-in, on top of the kernel's primitives.
---

# Auth

`wispr/auth` is the screens. The kernel already has the primitives —
`Authenticator::attempt()`, Argon2id with a decoy hash, session regeneration,
TOTP — and this package turns them into pages somebody can use.

`wispr/oauth` adds GitHub and Google on top, and stays a separate package because
providers change, cost credentials and are wanted by half the projects.

## Install

```bash
composer require wispr/auth
```

The application implements two interfaces, because it owns its schema:

```php
final class UserAccounts implements Accounts
{
    public function findOneBy(string $column, string $value): ?Account;
    public function findById(int|string $id): ?Account;
    public function create(string $email, string $name, string $passwordHash): Account;
    public function updatePassword(User $user, string $passwordHash): void;
}
```

## What it switches on

```php
new AuthConfig(
    signup: false,      // an open form on a public site is a spam funnel
    magicLink: true,
    reset: true,
    afterLogin: '/',
    sendMail: $mailer->send(...),
);
```

`signup` and `reset` default to **off**: publishing a registration form is a
decision, so it is written down rather than discovered.

## Routes

| Route | What it does |
|---|---|
| `GET /login` | form, plus the magic-link form when enabled |
| `POST /login` | verifies, regenerates the session, 303 |
| `POST /logout` | destroys the session |
| `GET/POST /register` | only when `signup` is on; 404 otherwise |
| `GET/POST /forgot` | sends a reset link |
| `GET/POST /reset/{token}` | sets a new password, once |
| `POST /magic` | sends a sign-in link |
| `GET /magic/{token}` | signs in, once |

## The rules that make it safe

Each of these is a test, not a comment:

- an unknown address and a wrong password produce **the same 422 and the same
  sentence** — the form never says who is registered;
- `/forgot` answers the same page either way;
- a link is **consumed inside a conditional update**, so two parallel requests
  cannot both win, and a replay answers 400;
- tokens are stored **hashed**: a dump of the table is not a set of working links;
- every timestamp is written in UTC and **read as UTC** — reading a 15-minute
  expiry as local time made links expire 45 minutes before they were issued;
- five attempts per account and per address, then 429 (`RateLimiter`).

## Emailed links follow the request

The base URL is optional. Without it, a link takes the scheme and host of the
request that asked for it, so a page served over HTTPS never mails an `http://`
link. Set `url` in production: a `Host` header is client input, and a reset link
is not where to trust it.

## Social sign-in

```php
$providers = [
    'github' => new GitHub($http, $clientId, $clientSecret, $callback),
    'google' => new Google($http, $clientId, $clientSecret, $callback),
];
```

`state` is compared then deleted; PKCE is used where the provider supports it.
The rule that matters: **an identity only attaches to an existing account when the
provider says the address is verified**. An unverified address is refused with
403, writes no identity, and signs nobody in — otherwise a provider that hands out
unverified addresses is a way into somebody else's account.

GitHub's address is read from `/user/emails` (primary **and** verified), never
from the profile field a user can type.

## What it does not do

- No remember-me cookie, no device list, no session management screen.
- No Apple or X provider yet.
- No account deletion or email-change flow.
- No rate limiting behind a proxy: the limiter keys on `REMOTE_ADDR`, and a
  reverse proxy in front of the application must forward the address in a way the
  application is told to trust.

## Proving the address

With `verify: true`, registration creates the account **without signing anybody
in**: a single-use token is mailed, valid for 15 minutes, and `/verify/{token}`
opens the session once.

```php
new AuthConfig(signup: true, verify: true, url: 'https://example.com', afterLogin: '/');
```

Without it, a bot registers a thousand accounts with a thousand invented
addresses, and the first password reset mails a stranger. With it, the token is
the proof: consuming it is the only way in.

| Situation | Answer |
|---|---|
| signup, verification on | account created, no session, `303 /login?verify=1` |
| valid token | session opened, `303` to `afterLogin` |
| expired or replayed token | `303 /login?expired=1`, no session |
