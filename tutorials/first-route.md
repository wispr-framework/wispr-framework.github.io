---
title: First route
description: A route, a dependency, and a typed parameter, in five minutes.
---

# Your first route

## 1. Describe the route

A controller is a plain class. A route is an attribute on a public method.

```php
final class BookingController
{
    #[Get('/bookings/{booking}')]
    public function show(BookingRepository $bookings, int $booking): Response
    {
        return Response::json($bookings->find($booking));
    }
}
```

The parameter names in the path **must** match the parameter names in the
method. `wispr map` refuses anything else.

## 2. Compile the map

```
$ wispr map
```

It prints how many routes and commands it wrote. The counts are your app's, not
a fixed number to match.

`app.map.php` is a normal PHP file. Read it, review it, commit it.

## 3. Serve

```
$ wispr serve 127.0.0.1:8000
$ curl 127.0.0.1:8000/bookings/1
```

## What just happened

- The kernel found the route in the map, without scanning your code.
- The container built `BookingRepository` because it has no constructor
  arguments to resolve.
- `int $booking` was cast from the path, and the handler received an integer.

If the handler throws, the response carries an error code and a fix:

```json
{"error": {"code": "E_BOOKING_NOT_FOUND", "message": "...", "fix": "List the existing bookings first: GET /bookings."}}
```
