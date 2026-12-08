---
title: Archetypes
description: Three application shapes to copy, and how to choose one.
---

# Archetypes

An archetype is a complete application folder under `apps/` that you copy to
start a project. It is not a generator: there is no `wispr new` scaffolding a
tree for you, no template variables, no hidden step. You copy the folder, change
the name in `composer.json`, and edit files you can already read.

That is deliberate. A folder you can open in an editor is the documentation; a
generator is a second implementation that drifts from it.

## The three archetypes

| Folder | Shape | What it demonstrates |
| --- | --- | --- |
| `apps/reference/` | HTML pages, one feature folder | The blank/default app: a route, a Latte template, a form with session and CSRF. Start here for a site. |
| `apps/api/` | JSON only, stateless | A JSON API with no session and no CSRF: health probe, a collection, validation, 201 and 422 responses. |
| `apps/blog/` | HTML pages + SQLite | A small publishing app on `wispr/database`: migrations, a repository, escaped HTML, a 404 domain error. |

`apps/example/` is not an archetype. It is the Booking demo, the suite the
kernel is tested against; copy it only to see a larger application.

## Which one to choose

- **Reference** when the app serves pages to people, needs a session, or has a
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

## Copying one

From the repository root:

```bash
cp -r apps/api ../my-api
cd ../my-api
```

Then:

1. Change `"name"` in `composer.json` (for example `acme/my-api`).
2. Run `composer install` once the packages are published. Inside this
   repository the apps boot from `src/` and `packages/` directly, with no
   install step.
3. Run `php bin/wispr map` after adding or changing an attribute, and commit
   `app.map.php`. Development boots discover sources; production reads the map.

Each archetype's README says what it demonstrates and how to run it:

```bash
php8.6 apps/api/bin/wispr map
php8.6 apps/api/bin/wispr serve 127.0.0.1:8081

php8.6 apps/blog/bin/wispr map
php8.6 apps/blog/bin/wispr db:migrate
php8.6 apps/blog/bin/wispr serve 127.0.0.1:8082
```

## What they share

All three have the same skeleton: `boot.php` with its two lists (`autoload` and
`scan`), `autoload.php`, `public/index.php`, `bin/wispr`, `app.map.php`, a
README and the repository's MIT LICENSE. `boot.php` finds the kernel at
`../../src/` in the workshop and at `vendor/wispr/core/src/` once installed;
the blog does the same for `vendor/wispr/database/src/`.

Nothing in an archetype is privileged. The kernel has no application base
class, no config file and no service provider list, so copying a folder is the
whole ceremony.
