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

Production boots from `app.map.php` and verifies a fingerprint of the sources
before the first request. If the map no longer describes the code, the process
refuses to start with `E_MAP_STALE` instead of serving a 404 nobody expected.
The fingerprint hashes contents, never timestamps: a deploy that rewrites mtimes
changes nothing.

`wispr map` is the publishing step. It writes the file, and `wispr map --check`
fails in CI when it has drifted.

## boot.php says what is scanned

`boot.php` returns two lists, and the difference matters:

- `autoload` — everything the code may reference at runtime, the framework
  included
- `scan` — what the map compiler reads for attributes: the application only

The framework is deliberately absent from `scan`. Editing the kernel therefore
does not change the application's fingerprint, so its map stays valid.

## What it costs

- The map is a generated file in your repository, and generated files deserve
  the same review as any other.
- Development pays for the scan at boot: a few milliseconds, once per boot —
  and once per worker when the app runs in worker mode.

## The rule

The map is not a cache that can go missing. It is part of the source, and a
production boot that disagrees with it refuses to start.
