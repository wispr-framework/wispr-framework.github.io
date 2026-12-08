---
title: Wispr
description: Small kernel, explicit map, no magic at boot. A PHP 8.6 framework.
---

# Wispr

Wispr is a PHP framework with one idea: **the application describes itself in a
file you can read.** You write attributes on your classes, `wispr map` compiles
them into `app.map.php`, and the framework boots from that file. No scanning at
runtime, no reflection per request, no container you have to configure.

## Three rules

- **Small.** The kernel fits in a handful of files. Every feature you add is a
  feature you have to keep secure.
- **Secure by default.** Escaping is not optional, cookies are hardened, and a
  failure carries a code plus the fix.
- **Predictable.** One map, one CLI, one way to do each thing. An agent reading
  the map knows the whole surface of the app.

## Your first route

```php
#[Get('/bookings/{booking}')]
public function show(BookingRepository $bookings, int $booking): Response
{
    $found = $bookings->find($booking);

    if ($found === null) {
        throw new HttpError(404, 'E_BOOKING_NOT_FOUND', 'No such booking.', 'List them first: GET /bookings.');
    }

    return Response::json($found);
}
```

Then `wispr map`, and the route exists. The repository arrives through the
constructor, the id is cast from the path, and the failure carries a code and a
fix.

## What an app looks like

```
app/Home/HomeController.php    #[Get('/')] and its template
app/Shared/                    layout, view
boot.php                       autoload + scan
app.map.php                    committed
public/index.php               five steps, nothing more
```

See [the app structure](/guides/app-structure.html) for the layout and why it is
organised by feature.

## What Wispr is not

No ORM, no template engine, no admin panel in the core. Those are packages, and
you install the ones you need.
