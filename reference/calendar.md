---
title: Calendar
description: A month as a grid, and a date field you can type in or click — no native date picker, no dependency.
---

# Calendar

`wispr/calendar` separates the arithmetic from the popover. `Month` is a pure grid
you can test; `Field` is a text input that still works without JavaScript, with a
calendar button that opens a month grid.

```bash
composer require wispr/calendar
```

## A month as a grid

```php
use Wispr\Calendar\Month;

$month = new Month(2026, 12, weekStart: 1); // France: Monday
$month->days();        // 31
$month->weeks();       // list of weeks, each a list of days or null
$month->dates();       // ['2026-12-01', '2026-12-02', …]
$month->iso();         // '2026-12'
$month->label('fr');   // 'décembre'
$month->weekdays('fr');// Monday first
$month->previous()->next();
Month::of('2026-12-25'); // Month|null
Month::daysIn(2024, 2);  // 29, Gregorian rule
Month::weeksInYear(2026); // 53
```

The constructor refuses a month outside `1..12`, a year outside `1..9999`, and a
week start outside `0..6` (`0` Sunday, `1` Monday). `weeks()` puts `null` before
the first day and after the last when the grid rows need padding. No method reads
the clock unless you call `Month::current()`.

## The date field

```php
use Wispr\Calendar\Field;

echo Field::assets(); // once per page: stylesheet + deferred script
echo (new Field('event_date', '2026-12-25', locale: 'fr'))->html();
```

`Field` renders a text input named for the form, a button that opens the calendar,
and a `data-calendar` hook. The input is the truth: it is what the form posts and
what the calendar writes into. A native `<input type="date">` was rejected on
purpose — its calendar cannot jump by year, and every browser draws a different one.

| Argument | Default | Effect |
|---|---|---|
| `name` | required | The form field name and the label target |
| `value` | `''` | ISO date already in the field |
| `locale` | `'fr'` | Month names and week start (`fr` Monday, `en` Sunday) |
| `yearsBack` / `yearsForward` | `10` | Range of the year list |
| `id` | `f-<name>` | Explicit id when a page needs one |

`Field::STYLESHEET` is `/assets/calendar.css`, `Field::SCRIPT` is
`/assets/calendar.js`; copy both from the package's `public/` directory into the
application's assets. Without the script the input stays a plain text field.

## Tests

`packages/calendar/tests/month.php` walks the grid arithmetic: leap years, week
starts, padding, previous/next, ISO weeks.
