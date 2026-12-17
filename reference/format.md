---
title: Format
description: Money, dates, numbers and strings, locale-aware and without intl.
---

# Format

`wispr/format` formats values for a reader: integer cents as money, ISO dates as
readable dates or relative phrases, plural counts, percentages, slugs and
truncation. The locale is explicit or resolved from the argument; nothing reads a
hidden clock.

```bash
composer require wispr/format
```

## Money

Amounts are **integer cents**, never floats:

```php
use Wispr\Format\Money;

Money::format(4550, 'EUR', 'fr'); // "45,50 €"
Money::format(4550, 'USD', 'en'); // "$45.50"
Money::parse('45,00');            // 4500
Money::parse('45.00');            // 4500
Money::parse('1,234.56');         // 123456 — the last separator wins
```

Supported symbols are EUR, USD, GBP and CHF; another code is printed as its
uppercase code. French puts the symbol after the amount with a narrow no-break
space; English puts it before.

## Dates

```php
use Wispr\Format\Date;

Date::human('2026-12-25', 'fr');                   // "25 décembre 2026"
Date::human('2026-12-25');                         // uses the current locale
Date::relative('2026-12-27', '2026-12-25', 'fr');  // "dans 2 jours"
Date::relative('2026-12-24', '2026-12-25', 'fr');  // "hier"
```

An unparseable date is returned unchanged. Relative phrases need a reference date:
the clock is the caller's business.

## Numbers and strings

```php
use Wispr\Format\Number;
use Wispr\Format\Str;

Number::plural(0, 'cadeau', 'cadeaux', 'fr');   // "0 cadeau"
Number::plural(2, 'gift', 'gifts', 'en');        // "2 gifts"
Number::percent(0.42, 0, 'fr');                  // "42 %"
Str::slug('Noël à Paris');                      // "noel-a-paris"
Str::truncate('Une phrase un peu trop longue', 18);
```

French keeps the singular below two; English pluralises zero. `Locale::resolve()`
falls back to English for an unknown locale, and `Locale::hasIntl()` reports
whether the `intl` extension is available — detection, never requirement.

## Tests

`packages/format/tests/format.php` covers currency parsing/formatting, dates and
relative phrases, plurals, percentages, slugs and truncation.
