---
title: Inflector
description: Heuristic English and French plurals and singulars, with declared exceptions and a refusal when a word has two plurals.
---

# Inflector

`wispr/inflector` is a deliberately small heuristic inflector for English and
French. It is right on regular forms and declared exceptions, and it **refuses to
guess** when a word has two plurals with different meanings (`ciel` → `ciels` /
`cieux`, `ail` → `ails` / `aulx`).

```bash
composer require wispr/inflector
```

## Use

```php
use Wispr\Inflector\Inflector;

Inflector::plural('cadeau', 'fr');   // 'cadeaux'
Inflector::plural('cheval', 'fr');   // 'chevaux'
Inflector::plural('child', 'en');    // 'children'
Inflector::plural('city', 'en');     // 'cities'
Inflector::singular('chevaux', 'fr');// 'cheval'
```

An unknown locale is treated as English. Case is preserved to the extent the
source had it: an all-caps word keeps its capitals, a capitalised word keeps its
first capital.

## Ambiguous words

```php
Inflector::plural('ciel', 'fr');
// throws InflectorError
// errorCode: E_INFLECT_AMBIGUOUS
// message: "ciel" has 2 plurals (ciels, cieux): the context decides, not the inflector.
```

The exception carries `errorCode` and a `fix` sentence, the same shape as the
kernel's other failures. The caller knows the context; the inflector does not.
This is why nothing calls it automatically: a formatter formats, an inflector
guesses, and a guess must be visible at the call site.

## Invariable and irregular words

Both lists live in `Inflector` as constants: French `prix`, `nez`, `choix`, … do
not change; `œil` → `yeux`, `travail` → `travaux`, `festival` → `festivals` (the
exceptions to `-al` → `-aux` are declared, not derived). English has `sheep`,
`fish`, `information`, `child` → `children`, `person` → `people`, etc.

## Tests

`packages/inflector/tests/inflector.php` covers both locales, case preservation,
the invariable lists, the irregular table and the two-plural refusal.
