# Deploying a Wispr application

The short version: run `wispr map --check` in the build, and make sure your front
controller catches a boot failure. Everything else is ordinary PHP deployment.

## The map is a build artefact

`app.map.php` is generated from the attributes in your code. It is committed, so a
reviewer can read the diff of the routing in a pull request — but it is also a
cache, and a cache that disagrees with the code is a bug waiting for a quiet
moment.

The build is where that disagreement is caught:

```bash
composer install --no-dev --optimize-autoloader
php bin/wispr map --check     # exit 1 if the committed map no longer matches
```

`--check` recompiles from your sources and compares the result with the file on
disk. It does not modify anything, so it is safe in CI. Wire it as a step before
the artefact is published; a red build is cheaper than a 404 in production.

## Booting does not re-hash the sources

By design, `Kernel::fromMap()` reads the map and starts. Verifying the fingerprint
on every boot costs roughly 4 µs per source file — 772 µs for a 200-file
application — and in the classic PHP lifecycle (PHP-FPM, `php -S`) that is paid on
every request. Measured on the same code: 2 020 req/s with the check, 23 439
without.

If you cannot run a build step, or you run a runtime that boots once per worker
(FrankenPHP worker mode, RoadRunner), turn the check back on:

```bash
WISPR_VERIFY_MAP=1 php bin/wispr serve
```

or, per call:

```php
$kernel = Kernel::fromMap($map, $root, $container, false, verify: true);
```

A stale map then refuses to boot with `E_MAP_STALE`, before the first request.

## Catch the boot failure

A boot failure happens outside the request cycle: PHP has already started sending
the response in some SAPIs, so an uncaught exception becomes a fatal error page
with a **200** status — the worst of both worlds. Every front controller must
close that hole:

```php
$root = dirname(__DIR__);

try {
    $kernel = Kernel::fromMap(require $root . '/app.map.php', $root);
    $response = $kernel->handle(Request::fromGlobals());
} catch (HttpError $e) {
    $response = Kernel::renderError(Request::fromGlobals(), $e, false);
}

$response->send();
```

The `api` and `blog` archetypes already do this; the reference app adds the
development branch on top.

## What the map guard does and does not protect

It catches one operator error: the sources changed, the map did not, so the
application would serve routes that no longer exist and miss routes that do.
Severity varies from a silent 404 to a route that was deliberately removed still
answering.

It is not a defence against someone who can write to your source tree. Such a
person edits the code, or regenerates the map. Treat it as a correctness check,
not as a security boundary.

## Checklist

- [ ] `php bin/wispr map --check` in the pipeline, before publishing
- [ ] `APP_ENV` unset or set to `prod` on the server — `dev` scans at boot
- [ ] the front controller catches `HttpError` around the boot
- [ ] `WISPR_VERIFY_MAP=1` if the deployment cannot run the check
- [ ] `var/` writable if the application uses sessions or files
