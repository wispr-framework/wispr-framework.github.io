---
title: Palette
description: Colour maths, an accessible day/night palette from one seed, and a colour field with no dependency.
---

# Palette

`wispr/palette` has two jobs: derive a coherent day + night palette from one seed
colour with measured WCAG contrast, and render a colour field that works without
JavaScript and without breaking a strict CSP.

```bash
composer require wispr/palette
```

## Colour maths

`Wispr\Palette\Color` is a small immutable colour value:

```php
use Wispr\Palette\Color;

$green = Color::requireHex('#1f5c48');
$green->luminance();
$green->contrast('#ffffff');       // WCAG ratio, e.g. 7.83
$green->mix('#ffffff', 0.2);       // 20 % white
$ok = $green->toOklch();           // ['l' => …, 'c' => …, 'h' => …]
Color::fromOklch(0.55, 0.8, 145);  // back to sRGB
```

`fromHex()` returns `null` on an invalid value; `requireHex()` throws an
`InvalidArgumentException`. `fromRgb()` clamps channels to `0..255`.

## A palette from one seed

```php
use Wispr\Palette\Palette;

$palette = Palette::fromSeed('#1f5c48');
$palette->tokens();
// accent_day, accent_night, soft_day, soft_night, hero_a, hero_b
$palette->report();
// each token with ['ratio' => …, 'aa' => bool, 'large' => bool]
```

The hue is preserved and only OKLCH lightness and chroma move. The guarantees are:

- `accent_day` ≥ 4.5:1 on white;
- `accent_night` ≥ 4.5:1 on the night ink `#08170f`;
- `accent_day` on `soft_day` and `accent_night` on `soft_night` ≥ 4.5:1;
- `hero_a` ≥ 6:1 on white and `hero_b` ≥ 4.5:1 on white.

The solver adds a small margin before searching, because 8-bit hex rounding can
shave a hundredth off a ratio. Same seed, same tokens — deterministic.

`Palette::accessibleOn($foreground, $background, 4.5)` leaves a colour untouched
when it already passes, and otherwise moves its OKLCH lightness just enough to pass.
Theme sheets use it for `--accent-on-soft`, so a saved theme never paints unreadable
text on its own tint.

## The colour field

```php
use Wispr\Palette\Field;

echo Field::html('accent', '#1f5c48', '#ffffff');
```

`Field::html($name, $value, $against = '#ffffff')` renders a native
`<input type="color">` paired with a hex text input that carries `name` (the value
the form posts, and the one that still works without JavaScript), plus a WCAG
contrast badge when `$against` is not empty. There is no inline `style=`.

A page holding a field serves the package assets:

```php
Field::STYLESHEET; // /assets/palette.css
Field::SCRIPT;     // /assets/palette.js
```

An application publishes them with its own assets command, copying the files
`palette.css` and `palette.js` from the package's `public/` directory. The script
keeps the picker and hex input in step and updates the badge; without it the text
input and the server-side validation remain complete.

## Tests

`packages/palette/tests/palette.php` holds 31 checks: parsing, contrast, OKLCH,
deterministic tokens, the guarded pairs and `accessibleOn`.
