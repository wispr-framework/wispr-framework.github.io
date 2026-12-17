---
title: QR
description: A pure-PHP QR Code encoder and a modern SVG renderer with rounded modules and a centre logo.
---

# QR

`wispr/qr` turns a string into a QR Code without GD, Imagick, a CDN or a network
call. The renderer draws an SVG: rounded modules, rounded finder patterns, a light
quiet zone, and an optional logo in a centred badge. The encoder is pure PHP.

```bash
composer require wispr/qr
```

## At a glance

```php
use Wispr\Qr\Qr;

$svg = Qr::svg('otpauth://totp/Shop:ada@example.com?secret=…', [
    'label' => 'QR code for two-factor authentication',
]);

echo $svg; // inline <svg>, no external request
```

The SVG carries `role="img"` and an `aria-label` (from `label`), so it is readable
to assistive technology and to a text-only reader.

## Options

| Key | Default | Effect |
|---|---|---|
| `dark` | `#1f5c48` | Foreground colour, `#rrggbb` only; an invalid value falls back |
| `light` | `#ffffff` | Background and badge colour |
| `quiet` | `4` | Quiet zone in modules (`0`–`12`) |
| `size` | `220` | Pixel size of the SVG (`64`–`1024`) |
| `label` | `QR code` | Accessible label and SVG title |
| `ecc` | `high` | Error correction: `low`, `medium`, `quartile`, `high` |
| `logo` | empty | Trusted SVG fragment drawn in a centred light badge |

## A mark in the centre

`logo` is the **inside** of a 24×24 SVG — paths, circles — supplied by the
application. It is trusted markup, never user input. The renderer wraps it in a
nested SVG and draws it in the foreground colour, on a light rounded badge.

```php
$svg = Qr::svg($uri, [
    'logo' => '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z"/>',
    'dark' => '#1f5c48',
    'size' => 232,
]);
```

At `ecc: high` the symbol recovers about 30 % of its codewords; the badge hides
less than 2 % of the modules and an odd number of modules wide, so the mark sits on
the grid. Keep the SVG on a light background in both day and night themes: a QR
Code reversed to light-on-dark is not reliably scannable.

## Matrix

`Qr::matrix($text, $ecc = 'high')` returns the raw modules as a list of rows of
booleans (`true` is dark). It is what a custom renderer or a test should use when it
does not want the styled SVG.

## What it refuses

The code does as the options ask; invalid colours fall back to the defaults rather
than reaching the SVG. Text too long for a QR Code throws the encoder's exception:
there is no silent truncation. No script, image or external URL is emitted.

## Tests

`packages/qr/tests/qr.php` covers the matrix (finder patterns, separators, timing),
a TOTP-sized URI, the styled SVG, the centre badge, escaping and the no-external
rule. The SVG produced with a real logo is decoded back to the original URI in the
application that uses it.
