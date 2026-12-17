---
title: Why a compiled map
description: What the map buys you, and what it costs.
---

# Why a compiled map

Most frameworks discover your code at boot: they scan directories, read
attributes, and cache the result. Wispr compiles that work into `app.map.php`
and commits it.

## What it buys

- **Zero discovery cost per request.** The kernel reads one array.
- **A reviewable artefact.** A new route is a line in a diff, visible in a pull
  request, before it runs anywhere.
- **A target for gates.** A checker can read the map and refuse a route whose
  handler takes an unvalidated scalar, because the map records that.
- **A briefing for agents.** `wispr describe --json` prints the whole surface of
  the application in one call.

## How it stays fresh

Development never reads the file. With `APP_ENV=dev` the kernel scans the
sources at boot and builds the table in memory, so a route added in the editor
is live on the next boot. No command, no watcher, nothing to remember.

Production boots from `app.map.php` and does **not** re-hash the sources. A map
that no longer describes the code is a deployment error, and the build is where
it gets caught:

```bash
wispr map --check   # recompiles from the attributes and diffs; exit 1 on drift
```

Put that line in the pipeline and a stale map never reaches a server. It costs
nothing at runtime — the alternative costs about 4 µs per source file on every
request: 772 µs for a 200-file application, which measured as an eleven-fold drop
in throughput on a one-core-per-worker server.

If your deployment cannot run a build step, set `WISPR_VERIFY_MAP=1` and the
kernel verifies the fingerprint at boot again, refusing a stale map with
`E_MAP_STALE` before the first request. Do that on a runtime that boots once per
worker, where the check is paid once — not per request.

The fingerprint hashes contents, never timestamps: a deploy that rewrites mtimes
changes nothing. What it detects is a fingerprint that disagrees with the code,
which means someone changed the sources without rebuilding the map. It is not a
defence against an attacker who can write to your source tree — such a person can
regenerate the map.

`wispr map` is the publishing step. It writes the file; `--check` only reports.

## boot.php says what is scanned

`boot.php` returns two lists, and the difference matters:

- `autoload` — everything the code may reference at runtime, the framework
  included
- `scan` — what the map compiler reads for attributes: the application only

The framework is deliberately absent from `scan`. Editing the kernel therefore
does not change the application's fingerprint, so its map stays valid.

**Package prefixes are read, never copied.** A package that contributes routes is
named in `scan`, and its PSR-4 prefix comes from that package's own
`composer.json`:

```php
'scan' => [
    'App\\' => __DIR__ . '/app/',
    ...\Wispr\Packages::scan($vendor, 'admin', 'countersign', 'oauth'),
],
```

A hand-copied prefix is the one mistake this file cannot report on its own: after a
package renames its namespace, Composer keeps autoloading it — it reads the same
`composer.json` — the classes resolve, and the map simply stops seeing the
controllers. The routes disappear, and the page answers 404 with nothing in the log.
`boot.php` is the file that defines the autoload map, so it loads `Packages.php`
itself, by path: one class, no dependency.

`wispr map` says so out loud when a declared prefix resolves nothing:

```
warning: scan prefix Wispr\Ghost\ maps no class under /app/
warning: scan prefix Wispr\Nowhere\ points at /nowhere/, which does not exist
map written: 33 routes, 7 commands
```

Warnings do not fail the command — a map is still written — but they are the only
signal that a prefix has stopped matching anything.

## What it costs

- The map is a generated file in your repository, and generated files deserve
  the same review as any other.
- Development pays for the scan at boot: a few milliseconds, once per boot —
  and once per worker when the app runs in worker mode.

## The rule

The map is not a cache that can go missing. It is part of the source, and a
production boot that disagrees with it refuses to start.
