---
title: Container
description: Constructor autowiring, ports and adapters, one instance per request.
---

# Container

No definitions file, no service providers. The container reads constructor types
and builds what it can.

```php
final class BookingController
{
    public function __construct(private readonly BookingRepository $bookings)
    {
    }
}
```

## The rule

Every constructor parameter must be **class-typed**. A scalar — a string, an
int, a path — is refused with a clear message, because a container that guesses
a string is a container that wires the wrong path in production.

An application that needs a configuration value passes it where it creates the
object, not through the container.

## Ports and adapters

```php
$container->bind(Mailer::class, SmtpMailer::class);
```

A handler that asks for `Mailer` receives `SmtpMailer`. That is the whole
hexagonal story: a domain class depends on an interface, and the front
controller picks the adapter. In tests, `bind(Mailer::class, FakeMailer::class)`.

`set($instance, $abstract)` registers an existing instance under an interface —
that is how the session and the CSRF service reach handlers.

## Resolution order

1. an instance registered for the requested name
2. the bound implementation, or an instance registered for it
3. a new one, built from its constructor

One instance per class per request: two handlers asking for the same repository
share it.

## What it is not

No lazy proxies, no tags, no decorators, no scopes. Those solve problems a
kernel this small does not have, and every one of them would need a definition
file to read.
