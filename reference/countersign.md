---
title: Countersign
description: Login, optional sign-up, password reset, magic links and social sign-in, on top of the kernel's primitives.
---

# Countersign

`wispr/countersign` is the screens. The kernel already has the primitives —
`Authenticator::attempt()`, Argon2id with a decoy hash, session regeneration,
TOTP — and this package turns them into pages somebody can use.

`wispr/oauth` adds GitHub and Google on top, and stays a separate package because
providers change, cost credentials and are wanted by half the projects.

## Install

```bash
composer require wispr/countersign
```

Requires `wispr/core ^0.2` and `wispr/database ^0.2`.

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

`AuthConfig` also carries `passwordPolicy` (length, breach lookup), `onLogin` and
`onPasswordChange` hooks (contexts `password`, `twofactor`, `magic`, `verify`,
`register`, `reset`), `recovery` (an application callback that consumes its own
single-use recovery code), `locale`, `reservedNames`, `layout` and per-locale
translator. `layout: fn (string $title, string $html): string` wraps each auth
screen in the application's shell; `translate` supplies the sentences.

```php
new AuthConfig(
    signup: true,
    verify: true,
    magicLink: true,
    reset: true,
    url: 'https://example.com',
    afterLogin: '/my/collect',
    passwordPolicy: new PasswordPolicy(breached: new BreachLookup()),
    layout: static fn (string $title, string $content): string => Design::page($title, $content),
    translate: static fn (string $key, array $replace = []): string => I18n::t('auth.' . $key, $replace),
);
```

## Routes

| Route | What it does |
|---|---|
| `GET /login` | form, plus the magic-link form when enabled |
| `POST /login` | verifies, regenerates the session, 303 |
| `POST /logout` | destroys the session |
| `GET/POST /register` | only when `signup` is on; 404 otherwise |
| `GET/POST /forgot` | sends a reset link |
| `GET/POST /reset/{token}` | sets a new password, once |
| `GET/POST /login/2fa` | the second factor: TOTP code or a recovery code |
| `POST /magic` | sends a sign-in link |
| `GET /magic/{token}` | confirmation page; it does not spend the link |
| `POST /magic/{token}` | consumes the link and signs in |
| `GET /verify/{token}` | proves an address once and signs in (when `verify: true`) |
| `POST /verify/resend` | mails a new confirmation link (throttled) |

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

## Where the reader was going (`next`)

A sign-in link may carry a local `next` destination, for example the page a
bookmarklet opened. The path is accepted only when it is local (`/…`, not `//`, no
backslash, no line break) and at most 4096 bytes — enough for a bookmarklet's
prefilled query (`url`, `name`, `price`, `image`, `description`) — and is carried
through every step:

- the login form keeps `next` in a hidden field;
- the destination is also stored in the session (`_auth_next`) when the form is
  rendered, so a second request without the field — a 2FA POST, a magic link
  opened from the mail, a verification link, a password reset — still lands on the
  page the reader asked for instead of `afterLogin`;
- the magic-link mail carries `next` in its URL and its confirmation form carries
  it as a hidden field;
- the stored destination is consumed once, after a successful sign-in.

`AuthController` takes an optional `?Session $session = null` (injected by the
container) for that session copy. A destination is never read from a header or a
body outside this local-path rule; an off-site `next` falls back to `afterLogin`.

## Signing in with two factors

When the account has a TOTP secret, a correct password returns 200 with the
`/login/2fa` form instead of opening a session: the browser stays pending
(`_auth_pending`), `check()`/`id()` stay anonymous, and only a valid TOTP code or
a recovery code opens the account. Attempts are limited per account with the same
`RateLimiter` as the password form; a wrong code answers 422. The `twofactor`
context reaches `onLogin`; a success consumes `next` like a password login.

The account application owns the enrolment screens and the recovery-code table;
the package supplies `Totp` and the pending-session contract, not a QR image or a
back-up-code UI. A QR generator such as `wispr/qr` can draw the `otpauth://` URI.

## Passwords and sessions

`PasswordPolicy` enforces 12–128 characters (by `mb_strlen`, not bytes) and can
ask a breach lookup (HIBP k-anonymity, with a shipped common-password list and a
null answer when the network is down). Passwords are read **untrimmed**; leading
and trailing spaces are part of the secret. A reset checks the policy before it
spends the token, closes every existing session with
`Authenticator::logoutEverywhere()`, opens a fresh session and calls
`onPasswordChange`. Changing a password from an account screen should do the same:
`logoutEverywhere()` closes the attacker's browser too.

## Magic links survive mail scanners

`GET /magic/{token}` only **peeks** at the token and renders a real confirmation
page with a POST button. A mail scanner or antivirus that pre-fetches the URL
cannot spend the link; only the button's POST inside `assertToken` consumes it and
signs in. A forged, expired or already-used token answers 400 on both verbs.

## What it does not do

- No remember-me cookie, no device list, no session management screen.
- No Apple or X provider yet.
- No account deletion or email-change flow.
- No rate limiting behind a proxy: the limiter keys on `REMOTE_ADDR`, and a
  reverse proxy in front of the application must forward the address in a way the
  application is told to trust.

## Proving the address

With `verify: true`, registration creates the account **and opens the session**,
then mails a single-use token valid for 15 minutes. The session is what lets the
person read their own space; the token is what lets them act.

```php
new AuthConfig(signup: true, verify: true, url: 'https://example.com', afterLogin: '/my/collect');
```

Why open the session before the proof: signing somebody in twice to show them a
banner they cannot act on teaches nothing. What the unproved session may not do is
written at the actions, by the application, and it answers one code:

```php
Verified::require($auth, $db, 'promise on a list');   // 403 E_EMAIL_UNVERIFIED
```

The application reads `Account::emailVerifiedAt()` — null until the link is
followed — and writing the date is `Accounts::markEmailVerified()`, called from
`/verify/{token}` once. A second confirmation changes nothing.

`POST /verify/resend` mails a new link, at most **one per five minutes per
account**: a resend button is a way to mail a stranger's address from your domain.
It answers `afterLogin?verify=sent` or `afterLogin?verify=wait`, and never mails an
account whose address is already proved.

| Situation | Answer |
|---|---|
| signup, verification on | account created, session open, link mailed, `303` to `afterLogin` |
| acting while unproved | `403 E_EMAIL_UNVERIFIED`, same sentence for all four actions |
| valid token | date written, session opened, `303` to `afterLogin` |
| expired or replayed token | `303 /login?expired=1`, nothing written |
| resend within five minutes | `303` to `afterLogin?verify=wait`, nothing mailed |
