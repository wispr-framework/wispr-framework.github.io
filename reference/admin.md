---
title: Admin
description: A declared server-rendered panel — list, search, create, edit, delete and restore rows, with file uploads, soft delete and translations.
---

# Admin

`wispr/admin` is a small panel that stays honest about being a panel: every
resource declares its fields and columns in PHP, and the browser never discovers a
table schema. It renders without JavaScript, escapes on output, and scopes rows to
the signed-in owner when the application asks.

```bash
composer require wispr/admin
```

Requires `wispr/core ^0.2`, `wispr/database ^0.2` and `wispr/calendar ^0.2`.

## Nothing is discovered

A Filament resource introspects the schema. This one is **declared**, like the
map: the fields written here are the ones a form can post, and the rest of the
table is unreachable from the browser.

```php
$panel = (new Panel($db))
    ->add(new Resource(
        name: 'gifts',
        table: 'gifts',
        label: 'Gifts',
        singular: 'Gift',
        fields: [
            new Field('name', 'Name', 'text', ['required', 'max:200']),
            new Field('price_cents', 'Price', 'money', ['required']),
            new Field('description', 'Note', 'textarea', ['max:500']),
            new Field('event_id', 'Event', 'select', ['int'], [
                ['value' => 2, 'label' => 'Christmas 2026'],
            ]),
            new Field('image_local', 'Photo', 'file', [], accept: 'image/jpeg,image/png,image/webp',
                store: static function (int $id, array $file, ?array $row): string {
                    // write the file; return '' on success or an error sentence
                }),
        ],
        columns: ['name', 'description', 'price_cents', 'event_id'],
        orderBy: 'name',
        searchable: 'name',
        mandatoryColumns: ['name'],
        ownerColumn: 'user_id',
        softDelete: true,
        defaults: ['public_id' => static fn (): string => Ulid::generate()],
    ))
    ->allow(fn (Request $request) => $auth->check());
```

A `select` is the answer to “nobody should have to know that the owner is user
6”: the application builds the options from its own tables, the form shows
labels, the list shows labels, and **the options are the whitelist** — a request
carrying an id the application did not list gets a field error, not a write. An
optional select carries an empty choice. Option arrays may carry scalar `data-*`
keys (emitted as escaped attributes) and the list keeps the label of a `''` option
instead of adding a second empty choice.

A field that is not declared cannot be written, so a request cannot reach a column
nobody described. `listedOnly: true` fields (a computed thumbnail, for example)
are shown in the list but skipped by the form and by `clean()`; their `display`
callable returns trusted HTML built from the row. `defaults` are server-owned
values filled on create when the column is absent or empty (a `public_id` ULID, a
default state), never form inputs.

## Field types and hooks

| Type | Input | Notes |
|---|---|---|
| `text` | text input | `max:n`, `required` rules |
| `textarea` | textarea | long notes |
| `select` | select | options are the whitelist |
| `money` | text with decimal input | accepts `89,50` or `89.50`, stores integer cents |
| `bool` | checkbox | `default: '0'` when nullable/default needed |
| `date` | text/date | `date` rule refuses a day that never existed |
| `file` | file input | multipart form; `accept` is a picker hint; `store` writes the file |

`Field` options worth knowing:

- **`after: callable(string $value, array $row): string`** renders trusted HTML under
  the field in the same cell and becomes full-width. Existing one-argument closures
  keep working; a preview can read a sibling column (`image_url`) from `$row`.
  `afterWide: false` keeps a short hint in its own column.
- **`store: callable(int $id, array $file, ?array $row): string`** runs for `file`
  fields. Files are stored **after** text values are written, so a store callback
  may clear another column (an uploaded photo clears the old URL and wins); a
  refused upload on create deletes the just-inserted row. `Panel::create/update`
  and `PanelController` pass `$request->files`.
- `default` is an explicit value for an empty optional field (an empty text field
  otherwise stays `''` and a nullable column needs `NULL`).

## File uploads

`file` fields are multipart, never text columns, and have a real
`<input type="file">` that works without JavaScript. A drag-and-drop skin is a
progressive enhancement: the package ships `public/admin-uploads.js` and
`public/admin-uploads.css`, copied by the application's asset command into
`/assets/admin-uploads.js` and `/assets/admin-uploads.css`; `Views::form()` emits
those two tags once when a form holds a file field. Without the script the input
stays visible and usable.

```php
use Wispr\Admin\Field;
use Wispr\Admin\Upload;

new Field(
    'photos',
    'Photos',
    'file',
    [],
    profile: Upload::IMAGE,
    multiple: true,
    maxFiles: 4,
    maxBytes: 5_242_880,
    store: static function (int $id, array $file, ?array $row): string {
        // validate/encode/store one file, then return '' or a sentence
    },
);
```

| Option | Default | Meaning |
|---|---|---|
| `accept` | profile hint | Browser picker hint only, never a validation rule |
| `multiple` | `false` | Render `multiple` and post `name="photos[]"` |
| `maxFiles` | `1` | Refuse a request carrying more entries before `store` |
| `maxBytes` | `0` (profile default) | Refuse a file above this many bytes |
| `profile` | `''` | Server-side byte check: `Upload::IMAGE`, `Upload::PDF`, `Upload::TEXT` |

Profiles check the bytes in `tmp_name` — not the browser's MIME type, not the
file extension:

- **`Upload::IMAGE`** — JPEG, PNG, WebP, GIF or AVIF (when the PHP build knows
  AVIF), at most 10,000 px per side and 50 megapixels; default bound 5 MB. It
  does **not** re-encode: the application's `store()` must run the WebP/EXIF/GPS
  pass (as GiftKeepr's `GiftImages` does).
- **`Upload::PDF`** — the file must start with `%PDF-`; default bound 10 MB. Store
  it outside `public/` and serve it as an attachment (`Content-Disposition` +
  `X-Content-Type-Options: nosniff`); no inline PDF preview is rendered.
- **`Upload::TEXT`** — valid UTF-8 without a NUL byte; default bound 1 MB. Serve
  it as a download; never inline HTML/SVG/JS.
- **`''` (no profile)** — no byte-type check; an explicit `maxBytes` still
  applies. The `store()` callback owns all validation.

An empty `profile` keeps the historical hook: `store()` is called with each
uploaded file exactly as before. With a profile, `Panel` checks every file first
and calls `store()` once per accepted file; a `multiple` field arrives as PHP's
nested `$_FILES` shape and is normalized before the count check. `store()` is
where the application writes the file and its row/child-table reference; a
refused create deletes the just-inserted row, while files already written by a
partially completed `store()` chain remain the application's cleanup. Client-side
size/type checks in `admin-uploads.js` are only feedback — the server check is
the gate.

CSP notes: `admin-uploads.js` and `.css` are external (no inline script/style);
an image thumbnail uses `FileReader`'s `data:` URL, so it appears only when the
page's `img-src` allows `data:` — otherwise the file name and size still show.
No `blob:` URL and no PDF `<embed>`/iframe is used, so `object-src 'none'` and a
`script-src 'self'` policy need no relaxation. Every upload copy string is under
the `upload.*` translation keys (`Views::translate()` exposes the same strings
to `Panel`).

## Sorting, search and columns

`Resource::$orderBy` sets the sort column; **`orderByNullsLast: true`** puts empty
values last with `CASE WHEN column IS NULL THEN 1 ELSE 0 END` — SQLite otherwise
orders NULL first, which put undated events above dated ones.

If `searchable` names a column (or default is chosen by the resource), the list
carries `?q=` and the query uses a bound `LIKE`. `cols[]=` chooses the visible
columns; `mandatoryColumns` are put back even when a request omits them, so a list
can never hide the row’s own name. The list’s own form is not a form: it keeps its
table layout, and on portrait phones the table scrolls inside `.table-scroll`
rather than widening the page.

## Routes and actions

| Route | |
|---|---|
| `GET /admin` | the resources this panel exposes |
| `GET /admin/{resource}` | rows, newest first unless `orderBy` says otherwise |
| `GET /admin/{resource}/new` | create form |
| `POST /admin/{resource}` | creates; 303 on success, 422 with field errors |
| `GET /admin/{resource}/{id}` | edit form |
| `POST /admin/{resource}/{id}` | updates |
| `GET /admin/{resource}/{id}/delete` | confirmation page |
| `POST /admin/{resource}/{id}/delete` | deletes (or soft-deletes) |
| `POST /admin/{resource}/{id}/restore` | brings a soft-deleted row back |
| `POST /admin/{resource}/bulk` | bulk delete/restore over chosen rows |

The form footer is one `<div class="form-actions">` inside the form: **Save**
flush left and **Delete** flush right on the same line (only on an edit, and the
delete link still goes through the confirmation page). A create form has Save
alone.

A row is deleted where it is edited; the list also offers bulk actions. With
`softDelete: true`, the bin is a filter (`?trash=1`) showing only deleted rows,
not “everything”, and `restore` clears the deletion stamp. `Panel::beforeDelete`
receives `(Resource $resource, int|string $id, array $row)` and may throw a
refusal; single delete and **every** row of a bulk delete are checked before the
first row is written, and a refusal returns to the list with `?protected=N` and a
readable notice instead of stopping halfway.

Server-owned columns (`ownerColumn`, `defaults`, timestamps) stay out of `fields`;
an explicit `select` for an owner or event only lists the application’s rows, and
when the panel is personal the application scopes by `ownerColumn` itself.

## Gate, CSRF and escaping

There is no default gate: **a panel with no gate refuses everyone.**

```php
$panel->allow(fn (Request $request): bool => $auth->check());
```

`Csrf` is required on every POST, including a request with no session cookie; a
cookieless request is refused rather than allowed through. Every value in the list,
form and confirmation page goes through `e()`; field names come from the resource,
never from the URL. An unknown resource is a 404.

## Translations and the shell

The package ships English defaults and lets the application replace every visible
word. Register a translator once before building the router/panel:

```php
Views::translator(fn (string $key, array $vars = []): string => I18n::t('admin.' . $key, $vars));
```

Headings, breadcrumbs, empty/search notices, row counters, saved/restored banners,
the `— deleted` suffix, aria labels, the index lede and the document title suffix
all go through `Views::t()`. Pass `Resource::singular` when the plural label names
a table (`Gifts` / `Gift`): `New Gift` reads right where `New Gifts` does not. A
document title equal to the panel name is not repeated.

The application can wrap the panel in its own shell (`Views` layout / `Views::page`
passed by the panel controller wiring), so header, footer and stylesheet are the
site’s own. The panel’s `admin.css` is served at `/admin.css`; a page that ships
its own script asks for it with the same `mtime` stamp as every asset.

## What it does not do

Relations are a `select` fed from the application’s tables, not a typed id; a
many-to-many pivot field is yours to model. Pagination is one page of rows (no
cursor), and there is no audit log. It is a way to look at and fix rows, not a
back-office.
