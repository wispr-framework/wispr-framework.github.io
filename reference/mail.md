---
title: Mail
description: A mail port — the log transport in development, Symfony Mailer when you need real SMTP.
---

# Mail

`wispr/mail` is an optional package, and it is deliberately small: one immutable
message, one interface, two transports.

```php
$mailer = MailerFactory::log(__DIR__ . '/storage/logs/mail.log');

$mailer->send(
    (new Message())
        ->to('ada@example.com', 'Ada Lovelace')
        ->from('bookings@example.com', 'Bookings')
        ->subject('Your booking')
        ->text('Two seats on 10 December.'),
);
```

In development that writes one line to a log file. In production the same call
goes to SMTP, because only the constructor changed.

## A port, not an engine

SMTP is not a feature this framework should own. Authenticating, STARTTLS, MIME
encoding, quoted-printable, line-length folding, DKIM signing and bounce
handling are years of edge cases, and the ecosystem has already paid for them.
Wispr binds an interface to Symfony Mailer instead of rebuilding it.

So the package ships almost no code:

- `Message` — a value object. What a handler has already computed.
- `Mailer` — `send(Message $message): void`. The only type an application
  type-hints.
- `Transport\Log` — development: a line in a file, no dependency, no network.
- `Transport\Symfony` — production: `symfony/mailer`, addressed by DSN.

There is no template engine, no `Mail::to()->send()` façade and no queue. A
handler builds a message from the values it already has and hands it over.

## Install

```bash
composer require wispr/mail
```

`symfony/mailer` is a runtime dependency of the package, because the production
transport is the reason the package exists. Nothing loads it until you construct
`Transport\Symfony`: `MailerFactory::log()` works in a checkout with no
`composer install` at all, which is how the package's own suites run.

## Message

`Message` is immutable. Every setter returns a new instance, so a message can be
built once at the top of a handler and passed down without a callee mutating it.

```php
$message = (new Message())
    ->to('ada@example.com', 'Ada Lovelace')  // Address
    ->from('bookings@example.com', 'Bookings')
    ->subject('Your booking')
    ->text('Two seats on 10 December.')
    ->html('<p>Two seats on 10 December.</p>');

$message->to->email;      // 'ada@example.com'
$message->to->name;       // 'Ada Lovelace'
$message->to->label();    // 'Ada Lovelace <ada@example.com>'
$message->subject;        // 'Your booking'
$message->text;           // 'Two seats on 10 December.'
$message->bodyLength();   // bytes of text + html
```

`to` is the property and `to()` is the setter; properties and methods have
separate names in PHP, which lets the getter and the fluent call read the same.

Two parts, `text` and `html`, no more. An application that wants to send both
writes both; a transport never renders a template on your behalf.

### Addresses

`to()` and `from()` build an `Address`, and an `Address` is validated where it is
created — the one place a request value enters the message.

| Refused | Why |
|---|---|
| the empty string | there is nothing to send to |
| `not-an-address` | no `@`, or nothing on one side of it |
| `a@b@c` | more than one `@` |
| anything containing CR, LF, NUL, `,`, `;`, `<`, `>`, `"` | a header is written by concatenation: a line break is a forged `Bcc`, a comma is a second recipient |

The same rule applies to the subject and to a display name. A refusal is a
`MailException` with `E_MAIL_RECIPIENT`, never a silently stripped value: the
developer sees which string was refused and why.

## The two transports

### Log — the development default

```php
$mailer = MailerFactory::log(__DIR__ . '/storage/logs/mail.log');
```

One line per message:

```
2026-12-08T10:14:02+01:00 to=Ada Lovelace <ada@example.com> from=Bookings <bookings@example.com> subject="Your booking" text=25 html=42
```

The address, the subject and the **length** of each body part. The body itself is
never written: a dev machine that logs a password-reset link is a dev machine
leaking it into a file that outlives the request. When you need the body, open
the mail catcher your team already runs; when you need to know a mail was sent,
this line is enough.

The directory is created when it is missing. A path that cannot be written —
read-only container, no permission — does not fail the request: the line goes to
`error_log()` instead, so a development environment never turns "the mail could
not be logged" into a 500.

### Symfony — real delivery

```php
$mailer = MailerFactory::smtp('smtp://user:pass@mail.example.com:587');
$mailer = MailerFactory::smtp('smtps://user:pass@mail.example.com:465');
$mailer = MailerFactory::smtp('null://null', 'bookings@example.com'); // discards, tests
```

The DSN is Symfony's, unchanged and undocumented here beyond that sentence: its
format is Symfony's contract, not this package's. The optional second argument is
the default sender, used when the message carries no `from` — one line in the
bootstrap instead of the same address in every handler.

The transport is constructed only after `class_exists()` succeeds on Symfony's
three public names. Without the library you get a `MailException` with
`E_MAIL_TRANSPORT` and a fix that says exactly what to install, not a fatal
"class not found". Everything the library leaves uninstalled stays unloaded; the
log transport does not know the library exists.

Anything the library throws — refused connection, bad credentials, a message with
no `From` — arrives as `E_MAIL_TRANSPORT` with the library's message as the
previous exception. A `MailException` raised by the port itself is rethrown
untouched, so a missing recipient keeps `E_MAIL_RECIPIENT`.

## A development mailbox

The log transport records no body, on purpose. When you *need* to read the mail —
a reset link, a magic link — use the mailbox instead: it writes one `.eml` per
message, plus a JSON sidecar, into a directory.

```php
$mailer = new Mailbox(__DIR__ . '/var/mail');
```

And a reader, so you do not need Mailpit, Mailhog or an SMTP port:

```bash
php vendor/bin/mailbox.php                    # list, with the links in each message
php vendor/bin/mailbox.php --serve 8025       # the same, in a browser
```

It binds to `127.0.0.1` by default. To read it from another machine on your
network, say so explicitly: `--serve 8025 --host 0.0.0.0`.

This transport keeps the body, which is the opposite trade from the log transport:
the directory belongs in `var/`, must stay out of version control, and is for a
development machine. Nothing about it is suitable for a server.

## Errors

| Code | Meaning | Fix |
|---|---|---|
| `E_MAIL_RECIPIENT` | the message has no recipient, or an address/subject that cannot go in a header | build the address with `local@domain`; strip CR, LF and separators |
| `E_MAIL_TRANSPORT` | the DSN is unusable, the library is absent, or the server refused the message | check the DSN and the server; use `MailerFactory::log()` in development |

Both are `Wispr\Mail\MailException`, a `RuntimeException` carrying `errorCode`
and `fix`, in the same spirit as the kernel's error catalogue.

## A complete example

`app.php`:

```php
<?php

declare(strict_types=1);

use Wispr\Mail\Mailer;
use Wispr\Mail\MailerFactory;
use Wispr\Mail\Message;

require __DIR__ . '/vendor/autoload.php';

// Development writes a line; production sets MAIL_DSN and sends for real.
$dsn = getenv('MAIL_DSN');
$mailer = $dsn === false
    ? MailerFactory::log(__DIR__ . '/storage/logs/mail.log')
    : MailerFactory::smtp($dsn, 'bookings@example.com');

$booking = [
    'reference' => 'BK-1042',
    'guest' => 'Ada Lovelace',
    'guest_email' => 'ada@example.com',
];

$notify = static function (Mailer $mailer) use ($booking): void {
    $mailer->send(
        (new Message())
            ->to($booking['guest_email'], $booking['guest'])
            ->subject(sprintf('Booking %s confirmed', $booking['reference']))
            ->text(sprintf("Hello %s,\n\nYour seats are confirmed.\n", $booking['guest']))
            ->html(sprintf('<p>Hello %s,</p><p>Your seats are confirmed.</p>', htmlspecialchars($booking['guest'], ENT_QUOTES)))
    );
};

$notify($mailer);
```

The handler receives a `Mailer`, never a `Transport\Log` or a `Transport\Symfony`:
that is what makes the development-to-production switch a bootstrap concern.

## What it deliberately does not do

- **No SMTP client.** The library owns the protocol. This package owns the port.
- **No templates.** A message carries strings. The view layer already renders
  Latte into a string; a second template pipeline inside the mail package would
  be a second view layer.
- **No attachments.** v1 is text and HTML. A PDF is a route that streams a file
  or a link in the body, until attachments have a real use case.
- **No queue.** `send()` is synchronous. An application that must not wait sends
  from a queue worker, which calls the same `Mailer`.
- **No retries, no bounce handling, no tracking.** Those are a delivery product,
  not a port. Symfony's events and its SMTP transport already expose the hooks.
- **No `Mail::to()` façade.** One constructor, one interface, no static state.

## Reading the mails in development

```sh
php vendor/bin/mailbox.php --serve 8025     # http://127.0.0.1:8025
php vendor/bin/mailbox.php                  # a plain list in the terminal
```

The viewer shows the sender, the recipient, and the date **with its timezone** — a
local time without a zone is a time nobody can compare. Unread messages are bold
and counted; opening one writes a `.read` marker beside the message, and `Delete`
removes the message, its `.eml` and its marker.

Two bugs worth knowing, because they will come back if the viewer is rewritten:
the list used to print escaped markup (`class=\"item\"`), and the date column
showed the raw value for messages written with a bare `His-random` stamp instead
of a `Date:` header. The date is now read from the id when the header does not
parse.

The viewer is a hand-written socket server, not `php -S`: it writes its own HTTP
response, so `header()` does nothing useful there and a redirect is a written
status line.
