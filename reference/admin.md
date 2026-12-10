---
title: Admin
description: A small server-rendered panel — list, create, edit and delete rows you declare, with no JavaScript and no ORM.
---

# Admin

`wispr/admin` is the beginning of a panel, and it is honest about being small: six
routes, one table per screen, no relations, no file upload, no bulk actions.

```bash
composer require wispr/admin
```

## Nothing is discovered

A Filament resource introspects the schema. This one is **declared**, like the
map: five fields described, three shown, and the rest of the table unreachable
from the browser.

```php
$panel = (new Panel($db))
    ->add(new Resource(
        name: 'gifts',
        table: 'gifts',
        label: 'Gifts',
        fields: [
            new Field('name', 'Name', 'text', ['required', 'max:200']),
            new Field('price_cents', 'Price', 'money'),
            new Field('event_id', 'Event id', 'int', ['required', 'int']),
        ],
        columns: ['name', 'price_cents', 'event_id'],
    ))
    ->allow(fn (Request $request): bool => $auth->check());
```

`offered_at` and `created_at` exist in the table and appear nowhere: a field that
is not declared cannot be written, so a request cannot reach a column nobody
described.

## The routes

| Route | |
|---|---|
| `GET /admin` | the resources this panel exposes |
| `GET /admin/{resource}` | 50 rows, newest first |
| `GET /admin/{resource}/new` | the form |
| `POST /admin/{resource}` | creates, 303 on success, 422 on validation |
| `GET /admin/{resource}/{id}` | the same form, filled |
| `POST /admin/{resource}/{id}` | updates |
| `POST /admin/{resource}/{id}/delete` | deletes |

An unknown resource name is a **404**, never a table name taken from the URL.
Field names come from the resource, so no browser input becomes an identifier.

## The gate

There is no default: **a panel with no gate refuses everyone.**

```php
$panel->allow(fn (Request $request): bool => $auth->check());
```

A signed-out visitor asking for `/admin` should be sent to the login form, not
shown a 401 — the front controller can do that by turning the 401 into a
redirect.

## Two rules worth knowing

- **CSRF is required on every POST**, even when the request carries no session
  cookie. `Csrf::guard()` deliberately lets a cookieless request through, which is
  right for a public form and wrong for a panel behind an account.
- **Money is integer cents.** A `money` field accepts `89,50` or `89.50` and stores
  `8950`; no float ever touches an amount.

## Prefilling the create form

`/admin/gifts/new?url=https://shop.example/pan` opens the form with the `url`
field already filled. Only **declared fields** are read, and the value is escaped
like any other input — which is what makes a bookmarklet possible:

```js
javascript:(function(){var u=encodeURIComponent(location.href);
window.open('https://example.com/admin/gifts/new?url='+u,'_blank');})();
```

That is the whole browser integration: no extension, no CORS, no scraping in the
browser. The extraction still runs on the server.

A form that comes back with errors keeps what was typed. Losing a filled form
because one field was wrong is a bug, not a validation rule.

## What it does not do

No relations, so an event id is a number typed into a field rather than a select.
No pagination beyond the first 50 rows. No filters, no search, no bulk actions, no
file upload, no audit log. It is a way to look at and fix rows, not a back-office.
