---
title: Archetypes
description: Three installable application shapes, and how to choose one.
---

# Archetypes

An archetype is a complete application, published as a Composer project. Start
one with `wispr new`, a guarded shorthand for `composer create-project`:

```bash
wispr new blog ../my-blog
```

The archetypes are the folders under `apps/` in this repository, published as
packages with the same contents. There is no generator and no template variable:
what Composer downloads is what you can read here.

## The three archetypes

| Archetype | Package | Shape | What it demonstrates |
| --- | --- | --- | --- |
| `blank` | `wispr/app` | HTML pages, one feature folder | The blank/default app (`apps/reference/`): a route, a Latte template, a form with session and CSRF. Start here for a site. |
| `api` | `wispr/api` | JSON only, stateless | A JSON API with no session and no CSRF: health probe, a collection, validation, 201 and 422 responses. |
| `blog` | `wispr/blog` | HTML pages + SQLite | A small publishing app on `wispr/database`: migrations, a repository, escaped HTML, a 404 domain error. |

`apps/example/` is not an archetype. It is the Booking demo, the suite the
kernel is tested against; copy it only to see a larger application.

## Installing one

Each archetype has two equivalent commands: `wispr new`, and the Composer call
it wraps. Both create a project in a directory that must not exist yet, or must
be empty.

**Blank — a site with pages, a session and a form.**

```bash
wispr new blank my-app
composer create-project wispr/app my-app --stability=alpha
```

**API — a stateless JSON API, no session and no CSRF.**

```bash
wispr new api my-api
composer create-project wispr/api my-api --stability=alpha
```

**Blog — pages over SQLite, migrations included.**

```bash
wispr new blog my-blog
composer create-project wispr/blog my-blog --stability=alpha
```

`--stability=alpha` lasts as long as there is no stable release: the archetypes
are pre-releases, and Composer refuses one by default. `wispr new` passes it for
you. Each project's `post-create-project-cmd` runs `bin/wispr map`, and the blog
also runs `bin/wispr db:migrate`, so the map and the database exist before the
first request.

`wispr new` refuses a missing argument, an unknown archetype, a directory that
already holds files, and any path that resolves outside the working directory.
A typo cannot quietly produce a blank project.

## Which one to choose

- **Blank** when the app serves pages to people, needs a session, or has a
  form. It carries the full front controller: static files, session, CSRF,
  boot, send.
- **API** when the only client is a program. There is no session to load and no
  CSRF token to verify, so the front controller stays three steps: boot, handle,
  send. Add persistence yourself; the skeleton keeps nothing between requests.
- **Blog** when you need storage and want the whole path shown once: a
  migration that creates a table, a seed, a repository that maps rows to a
  domain shape, a console command that runs the migrator, and a controller that
  reads through the repository. Replace `Blog` with your feature.

If you need pages *and* a database, start from the blog and add the reference
app's session and CSRF to its front controller.

## Running one from the workshop

Inside this repository the apps boot from `src/` and `packages/` directly, with
no install step. Each README says what its archetype demonstrates:

```bash
php8.6 apps/api/bin/wispr map
php8.6 apps/api/bin/wispr serve 127.0.0.1:8081

php8.6 apps/blog/bin/wispr map
php8.6 apps/blog/bin/wispr db:migrate
php8.6 apps/blog/bin/wispr serve 127.0.0.1:8082
```

Copying a folder still works, and is how these packages are cut: `cp -r
apps/api ../my-api`, then change `"name"` in `composer.json` and run
`composer install`. `boot.php` finds the kernel beside the repository or in
`vendor/wispr/core/`, so the copy needs no edit either way.

## What they share

All three have the same skeleton: `boot.php` with its two lists (`autoload` and
`scan`), `autoload.php`, `public/index.php`, `bin/wispr`, `app.map.php`, a
README and the repository's MIT LICENSE. `boot.php` finds the kernel at
`../../src/` in the workshop and at `vendor/wispr/core/src/` once installed;
the blog does the same for `vendor/wispr/database/src/`.

Nothing in an archetype is privileged. The kernel has no application base
class, no config file and no service provider list, so choosing a shape is the
whole ceremony.
