---
title: Testing
description: An in-process HTTP client that boots a real Wispr application and keeps its session.
---

# Testing

Requires `wispr/core ^0.2`.

`wispr/testing` sends requests through the kernel without a web server. It boots
the application the same way `public/index.php` does, dispatches through the same
`Kernel`, and carries the session cookie from one response to the next, so the
CSRF flow a browser performs is a plain test.

```php
$app = new TestApp(__DIR__ . '/..');

$app->get('/')->assertStatus(200);
```

## Why an in-process client

A test that shells out to `php -S` pays for a port, a process, a readiness check
and a teardown. At that point nobody runs it on every save, and the failures it
would have caught arrive in production instead.

This client removes the server, not the fidelity:

- **The same boot.** `boot.php` is required, its PSR-4 prefixes are registered,
  the kernel helpers are loaded, and the kernel is built from `app.map.php` — or
  from the sources with `discover`, exactly like `APP_ENV=dev`.
- **The same guard.** `Csrf::guard()` runs before dispatch, from the client, so a
  POST without a token is a 403 in the test and not a silent pass.
- **The same session.** Each response's session cookie is sent with the next
  request. A flash written by a POST is readable by the GET that follows the 303.
- **Nothing written in the application.** Session files live under
  `sys_get_temp_dir()` and are removed when the client goes out of scope. The
  directory passed to the constructor is only read.

## The API in short

### TestApp

```php
new TestApp(string $root, ?Container $container = null, array $options = []);
```

`$root` holds `boot.php` and `app.map.php`. `$container` is where application
services are bound; the client adds the request's `Session` and `Csrf` to it.
Options:

| Option | Default | Effect |
|---|---|---|
| `discover` | `false` | compile the sources at boot instead of reading `app.map.php` |
| `verbose` | `true` | include the exception detail in rendered 5xx bodies |

Requests:

| Method | Signature |
|---|---|
| `get` | `get(string $path, array $headers = [])` |
| `post` | `post(string $path, array $data = [], array $headers = [])` |
| `put` | `put(string $path, array $data = [], array $headers = [])` |
| `patch` | `patch(string $path, array $data = [], array $headers = [])` |
| `delete` | `delete(string $path, array $headers = [])` |

Every method returns a `TestResponse`. `$data` becomes the request's form values.
Headers are case-insensitive. A query string is split from the path and parsed
into `$request->query`, exactly as PHP fills `$_GET`, so `/search?q=map` routes
to `/search` with `q` available to the handler.

### TestResponse

| Method | Result |
|---|---|
| `status()` | `int` |
| `body()` | `string` |
| `json()` | `mixed`; decoded array, throws `RuntimeException` when the body is not JSON |
| `header(string $name)` | `?string`, case-insensitive |
| `location()` | `?string`, the `Location` header |
| `assertStatus(int $code)` | `self`; throws `RuntimeException` naming the expected status, the actual one and a body excerpt |

## A complete CSRF round trip

The page renders `$csrf->field()`; the test reads the token out of the HTML and
posts it back with the same client. This is the whole flow, no mocks:

```php
<?php

declare(strict_types=1);

use Wispr\Testing\TestApp;

require __DIR__ . '/../vendor/autoload.php';

$app = new TestApp(dirname(__DIR__));

$page = $app->get('/')->assertStatus(200);

preg_match('/name="_csrf_token" value="([a-f0-9]{64})"/', $page->body(), $matches);
$token = $matches[1] ?? throw new RuntimeException('The page rendered no CSRF field.');

$posted = $app->post('/contact', [
    '_csrf_token' => $token,
    'email' => 'ada@example.tld',
    'message' => 'A message that is long enough.',
]);

$posted->assertStatus(303);

if ($posted->location() !== '/') {
    throw new RuntimeException('The redirect did not point at /.');
}

$after = $app->get('/');

if (!str_contains($after->body(), 'Thanks')) {
    throw new RuntimeException('The flash did not survive the redirect.');
}
```

Two properties are covered by that one test and cannot be covered by calling the
handler directly: the guard accepts a real session token, and the session that
issued it is the session that reads the flash.

A JSON route is read with `json()`:

```php
$data = $app->get('/api/ping')->assertStatus(200)->json();
$data['status']; // 'ok'
```

`json()` throws when the body is HTML. That is deliberate: a typo in `Accept`, or
a route that started returning an error page, fails at the assertion instead of
returning `null` into the rest of the test.

## What it deliberately does not do

- **No browser.** There is no JavaScript, no CSS, no DOM and no asset loading.
  The body is a string; an interactive page is outside this tool.
- **No redirect following.** A 303 is a status and a `Location`; the next request
  is written out. That is the point — the flash is checked between the two.
- **No database fixtures.** The application's real container and storage are
  used. The package does not migrate, seed, wrap in a transaction or reset a
  database; those belong to the application's own test setup.
- **No HTTP transport details.** There is no status text, no chunking, no
  content negotiation beyond what the kernel itself does. If the behaviour
  depends on the wire, it is an integration test, not this one.
