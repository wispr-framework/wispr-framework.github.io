---
title: Authentication
description: Sessions, Argon2id, and the two-factor flow.
---

# Authentication

The authenticator asks the application two questions, through two interfaces:

```php
interface UserRepository
{
    public function findOneBy(string $column, string $value): ?User;
    public function findById(int|string $id): ?User;
}

interface User
{
    public function id(): int|string;
    public function passwordHash(): string;
    public function twoFactorSecret(): ?string; // null when 2FA is off
}
```

No SQL, no ORM: a test binds them to an array, an application to its database.

## Logging in

```php
if (!$auth->attempt($email, $password)) {
    // 401
}

if ($auth->requiresTwoFactorConfirmation()) {
    // 202: ask for the code, then $auth->confirmTwoFactor($code)
}
```

`attempt()` verifies the password even when no user matches, against a real
Argon2id dummy hash. Refusing instantly would turn the login form into a user
enumerator — the difference between 0 ms and 21 ms is the answer.

`login()` renews the session id first. A session id that survived authentication
is a session fixation waiting to happen, and `regenerate()` keeps the data while
changing the id.

## Hashing

Argon2id, 19 MiB, t=2 — the OWASP baseline: 21 ms here, against 184 ms for PHP's
defaults of 64 MiB and t=4. `needsRehash()` tells you when stored hashes predate
the current parameters.

## Two factor

TOTP, RFC 6238, SHA-1, six digits, thirty seconds, one step of window on each
side. A login on an account with a secret stays **pending**: `attempt()` returns
true, `check()` stays false, and `confirmTwoFactor()` completes it. A pending
login is a session key, not a half-authenticated user.

## Logging out

`logout()` clears the keys and renews the id. It does not destroy the session
file: the same request may still want to flash a message.
