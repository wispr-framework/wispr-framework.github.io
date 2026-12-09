---
title: Install
description: Two working paths today, and the commands behind them.
---

# Install

Wispr is pre-alpha and published as an alpha, so every Composer command carries
`--stability=alpha`; `wispr new` passes it for you. Nothing here is a mock-up:
both paths below work against Packagist today.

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
wispr new blank my-app     # blank, api or blog
cd my-app
php bin/wispr serve
```

`wispr new` is a guard, not a second installer: it checks the archetype name,
refuses a missing argument, a non-empty directory and any path outside the
working directory, then runs Composer for you. The command it runs is the
underlying one, and typing it yourself is exactly equivalent:

```bash
composer create-project wispr/app my-app --stability=alpha
```

Swap the package for another shape — `wispr/api` for a stateless JSON API,
`wispr/blog` for pages over SQLite. The generated project requires `wispr/core`
(and `wispr/database` for the blog), and its `post-create-project-cmd` compiles
the map — and, for the blog, applies the migrations. Nothing else to wire.

The `--stability=alpha` flag lasts as long as there is no stable release: the
archetypes are pre-releases, and Composer refuses one by default.

Without Packagist access — or to see what an archetype is before installing it —
the folders under `apps/` in this repository are the same packages, and copying
one needs no edit: its `boot.php` finds the kernel beside the repository or in
`vendor/wispr/core/`.

## What does not exist yet

- `wispr/mail`, `wispr/queue`, `wispr/storage`, `wispr/scheduler`.
- A `docs` archetype. The three shapes are `blank`, `api` and `blog`.
- A separate installer binary. `wispr new` is three lines of argument checking
  in front of `composer create-project`, and that is the whole installer.
