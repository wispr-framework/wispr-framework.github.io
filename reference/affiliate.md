---
title: Affiliate
description: Rewrite outbound shop links with your affiliate identifiers, at render time.
---

# Affiliate

`wispr/affiliate` takes a shop URL and returns a tracked one. It rewrites **when
the link is rendered**, never when the row is saved — so changing a tag applies
to every gift already in the database.

```php
$merchants = Merchants::fromArray(require 'config/affiliate.php');

echo $merchants->link($gift->url);   // the tracked link, or the URL unchanged
```

## Configuration

```php
// config/affiliate.php
return [
    'enabled' => true,

    'merchants' => [
        'amazon.fr' => [
            'kind' => 'param',
            'param' => 'tag',
            'value' => 'happytodev067-21',
            'canonical' => 'https://www.amazon.fr/dp/{asin}/',
        ],

        'fnac.com' => [
            'kind' => 'wrap',
            'template' => 'https://www.awin1.com/cread.php?awinmid=12665&awinaffid={affiliate_id}&ued={url}',
            'affiliateId' => '99001',
        ],
    ],
];
```

Two shapes cover every network in practice:

| `kind` | What it does | Who |
|---|---|---|
| `param` | keeps the URL, sets a query parameter | Amazon, eBay, some brands |
| `wrap` | puts the whole URL inside a redirect | Awin, Rakuten, Effiliation, Kwanko |

`canonical` is optional: it normalises the noisy part of a shop URL (`/ref=…`,
tracking, locale) and keeps `{asin}`.

## What it will not do

- **Rewrite twice.** A link already carrying the tag, or already wrapped by the
  same network, comes back untouched. Idempotence is the difference between a
  link that earns and a redirect loop.
- **Match a lookalike.** `notamazon.fr` does not match `amazon.fr`; a subdomain
  (`smile.amazon.fr`) does.
- **Touch what is not a web link.** `javascript:`, `mailto:`, a relative path:
  returned as they are.
- **Rewrite when disabled.** One flag turns the whole thing off for a test run.

## Disclosure

Affiliate links must be **disclosed**: "some links on this page are affiliate
links" is a legal requirement, not a courtesy. Put it where the links are, not
buried in the terms.

## The revenue, for scale

| Shop | Typical commission |
|---|---|
| Amazon Partenaires | 1 % → 6 % by category |
| Fnac, Darty | 3 % → 10 % |
| Cdiscount | up to 8 % |
| Decathlon | 6 % → 9 % |

Rates vary by network and by category, and they change: verify against the
network's own interface before promising a number to anyone.

## Refusals

| Code | When |
|---|---|
| `E_AFFILIATE_CONFIG` | an unknown key, an unknown kind, a param merchant without a value, a wrap merchant without a template |

## Testing it

`link()` is a pure function of the URL and the config, so a suite needs neither a
network nor a database: give it a URL, compare the string.
