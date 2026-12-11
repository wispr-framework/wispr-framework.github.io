---
title: Configuration
description: Read the .env file once, cache it, clear it.
section: reference
---

# Configuration

A framework user rarely owns the server. Assuming "the environment is injected
for me" works for whoever runs systemd, and fails on shared hosting, on a managed
PaaS, and on the container somebody else wrote. So Wispr reads a `.env` file, the
way Laravel and Symfony do — with `vlucas/phpdotenv`, because a parser is not a
thing to reinvent.

```sh
composer require wispr/env
```

```php
require __DIR__ . '/vendor/autoload.php';

\Wispr\Env\Env::load(dirname(__DIR__));
```

Call it before anything reads configuration. It is idempotent and silent when no
file exists.

## Three states, in the order the application meets them

| State | What happens |
|---|---|
| `var/cache/env.php` exists | it is the truth; the `.env` is not read |
| no cache, `.env` exists | parsed with phpdotenv |
| neither | nothing happens, defaults apply |

Caching is not a speed trick — parsing a small file is already cheap. It is a
**contract**: a cached deployment cannot be changed by editing a file left on the
server. A `.env` forgotten in a restore then cannot silently take over.

```sh
php bin/wispr env:cache     # freeze
php bin/wispr env:clear     # change, then re-cache
```

The cache is a PHP file, so OPcache keeps it in memory and the first request after
a deploy pays the parsing once. It is written `0600`.

## Only the declared keys are cached

The cache holds the keys the `.env` file declares — not the whole process
environment. Dumping `$_ENV` would freeze system variables (`PATH`, `HOME`,
credentials exported by the host) into a project file readable by whoever can
reach `var/cache/`.

```
$ php bin/wispr env:cache
Configuration cached: 4 keys in var/cache/env.php
```

## Typed reads

`getenv()` returns a string or `false`, never a boolean: a naive read of
`DEBUG=false` yields `true`. Use the helpers.

```php
Env::string('APP_URL', 'http://localhost:8000');
Env::int('QUEUE_MAX_ATTEMPTS', 3);
Env::bool('AFFILIATE_ENABLED', false);
Env::has('AMAZON_TAG');
```

## The trap worth knowing

`Dotenv::createImmutable()` fills `$_ENV` but never calls `putenv()`. Every
`getenv()` in the application then keeps returning `false` while the file looks
correctly loaded. Wispr uses `createUnsafeImmutable()` on purpose: *unsafe* here
refers to thread-safety, not to security.

## Production checklist

- `.env` stays **outside** the public directory (`public/` is the document root).
- `.env` is never committed; `.env.example` is.
- Run `env:cache` at deploy, `env:clear` before changing a value.
- `APP_ENV=prod` requires an `https` `APP_URL` — the application refuses to boot
  otherwise, because the session cookie and every mail link would travel in clear.
