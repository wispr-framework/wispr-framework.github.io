---
title: Install
description: Two working paths today, and the one command that replaces them both.
---

# Install

Wispr is pre-alpha. There is no `composer create-project` to run yet, because
nothing is published on Packagist. This page is honest about what works now, and
what will replace it.

PHP 8.6 is required. Every `boot.php` refuses an older binary before anything
else loads, so a wrong version fails with a sentence rather than a parse error.

## Path 1 — see it running

```bash
git clone https://github.com/happytodev/wispr.git
cd wispr
composer install
php apps/example/bin/wispr map
php apps/example/bin/wispr db:migrate
php apps/example/bin/wispr serve
```

`composer install` brings Latte and PHPStan. The kernel itself has no runtime
dependency, which is why the app works with `vendor/` half empty.

`wispr map` compiles `app.map.php` — the file that says what the application is.
`db:migrate` applies the two demo migrations to a SQLite file in `var/`.
`serve` starts PHP's built-in server on port 8000, with `APP_ENV=dev`, so the
kernel discovers routes at boot instead of reading the map.

Open `/bookings`: the page is Latte, and the same route answers JSON when the
client sends `Accept: application/json`.

## Path 2 — start your own application

```bash
composer create-project wispr/app my-app --stability=alpha
cd my-app
php bin/wispr serve
```

The `--stability=alpha` flag lasts as long as there is no stable release: the
skeleton is a pre-release, and Composer refuses one by default.

The generated project requires `wispr/core` and Latte, and its
`post-create-project-cmd` compiles the map for you. Nothing else to wire.

Without Packagist access — or to see what the skeleton is before installing it —
`apps/reference/` in this repository is the same folder, and copying it needs no
edit: its `boot.php` finds the kernel beside the repository or in
`vendor/wispr/core/`.

## What replaces both

`composer create-project wispr/app my-app`, once `0.1.0-alpha` is published. It
will do exactly what path 2 describes, without the copying. The steps that have
to happen before that — the Packagist account, the vendor name, the split
repositories — are written in `PUBLISHING.md` in the repository, not in this
page.

## What does not exist yet

- `wispr/mail`, `wispr/queue`, `wispr/storage`, `wispr/scheduler`.
- An installer binary. `composer create-project` covers it until there is a
  reason for more.
- Archetypes beyond `reference`: `api`, `blog` (waiting on nothing now that
  `wispr/database` exists), `docs`.
