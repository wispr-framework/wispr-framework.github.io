# Error codes

Generated from `Wispr\ErrorCatalogue`. A code cannot exist in the framework without appearing here.

## E_ROUTE_NOT_FOUND

Status **404** - No route matches this path.

Fix: Run `wispr map` after adding an attribute, and check the path.

## E_METHOD_NOT_ALLOWED

Status **405** - Wrong verb for this path.

Fix: Use the verb declared in the attribute.

## E_MAP_STALE

Status **500** - app.map.php is older than the code.

Fix: Run `wispr map` and commit the result.

## E_MAP_SCAN_UNREADABLE

Status **500** - A directory listed in boot.php cannot be read.

Fix: Check the path and its permissions: a scan prefix must point at a readable directory.

## E_PACKAGE_NOT_INSTALLED

Status **500** - A package named in boot.php is not installed.

Fix: Run `composer require wispr/<name>`, then `composer dump-autoload`, or remove the package from boot.php.

## E_MAP_MISSING

Status **500** - app.map.php is missing, and this is not a development boot.

Fix: Run `wispr map`, or set APP_ENV=dev to discover the sources at boot.

## E_MAP_INVALID

Status **500** - app.map.php is malformed: an entry is missing a field the kernel needs.

Fix: Run `wispr map` to rebuild it, commit the result, and check nothing edited it by hand.

## E_REQUEST_TARGET

Status **400** - The request target is not an absolute path.

Fix: Send an origin-form request line, for example GET /bookings; a target such as //host/path is refused.

## E_CSRF

Status **403** - The form token is missing or does not match this session.

Fix: Send the token from GET /csrf in the _csrf_token field or the X-CSRF-Token header.

## E_HANDLER_INVALID

Status **500** - A route handler did not return a Response.

Fix: A handler must return Wispr\Response; check the return type.

## E_CONTAINER

Status **500** - A dependency could not be built.

Fix: Give the class a class-typed constructor, or no constructor at all.

## E_INTERNAL

Status **500** - Internal error.

Fix: Read the server log.
