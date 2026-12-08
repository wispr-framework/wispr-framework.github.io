---
title: Session and CSRF
description: Lazy sessions, hardened cookies, and when a token is required.
---

# Session and CSRF

## Nothing happens until you use it

```php
$session = Session::load($_COOKIE[Session::COOKIE] ?? null, new FileStore($root . '/var/sessions'));
$session->set('cart', $items);
$session->save();

$cookie = $session->cookie(); // null until the session was actually used
```

No file is written and no cookie is emitted for a request that never touches the
session. That is deliberate: an earlier kernel started a session on every
request, which divided the throughput and left a file behind for every JSON
client.

## The cookie

`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`. Loosening any of them is an
explicit argument, never a global switch.

`Secure` is on whenever the request is https, and always in production. Over
plain http the browser would silently drop the cookie, so the flag follows the
transport instead of pretending.

## CSRF

```php
$csrf->guard($request); // called by the front controller, before any handler
```

The guard refuses any state-changing request that **arrives with a session
cookie** and carries no valid token — in the `_token` field or the
`X-CSRF-Token` header.

A request with no session cookie is left alone: a forged form has no session
state to reuse, so the JSON API keeps working without a token dance. That is the
one rule that makes CSRF both automatic and invisible.

`GET /csrf` in the demo issues a token and therefore starts the session. A real
form embeds `$csrf->field()`.

## Locking, when you need it

```php
$session->lock();   // exclusive, held for the rest of the request
// read, compute, write
$session->unlock();
```

Writes are already atomic, so a lock is not needed to avoid a half-written file.
It is needed when a lost update would be a bug: a cart, a counter, a
read-modify-write. It is not automatic, because holding it serialises every
request of one user — the classic reason AJAX feels slow.

## Housekeeping

`FileStore::gc()` deletes expired sessions, and one write in a hundred runs it.
Dead sessions from browsers that never come back are collected without a cron
job; lock files older than a day go with them.
