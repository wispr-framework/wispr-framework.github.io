---
title: Images
description: Derive AVIF, WebP and JPEG variants from an upload, and serve them with one <picture> tag.
---

# Images

`wispr/images` takes an uploaded file and produces the widths a page needs, in
two modern formats and a real fallback. It also refuses the things you should
never accept: a file that is not an image, a decompression bomb, a 40 MB photo.

```php
$set = Deriver::open($request->file('photo'), $config)->derive('/var/media/gifts/42', 'gift.png');

echo $set->picture('/media/gifts/42', 'A cast-iron pan');
```

That prints one `<picture>` element:

```html
<picture>
  <source type="image/avif" srcset="/media/gifts/42/gift-320.avif 320w, …" sizes="100vw">
  <source type="image/webp" srcset="/media/gifts/42/gift-320.webp 320w, …" sizes="100vw">
  <img src="/media/gifts/42/gift-1280.jpeg" srcset="…" width="1280" height="633"
       alt="A cast-iron pan" loading="lazy" decoding="async">
</picture>
```

AVIF first, WebP second, JPEG as the fallback — the order is fixed, not the
order of your configuration file. In practice AVIF comes out three to four times
lighter than WebP at matched quality.

## Configuration

`config/images.php`, in the application:

```php
return [
    // A size switched off keeps its number: you will want it back.
    'widths' => [
        320  => true,
        640  => true,
        960  => true,
        1280 => true,
        1920 => true,
    ],

    'formats' => [
        'avif' => true,
        'webp' => true,
        'jpeg' => true,   // the fallback: without it, an old browser sees nothing
    ],

    'max_source_width' => 2000,
    'max_pixels'       => 40_000_000,

    // false = derive during the upload; a queue name = derive in a job.
    'queue' => false,
];
```

Read it with `ImagesConfig::fromArray(require 'config/images.php')`. Three
refusals at construction, because a silent default is a bug: an unknown key, no
width enabled, and no format enabled.

## What it does, and what it refuses

| | |
|---|---|
| Reads the header first | size and type come from `getimagesize()`, so a 40 000 × 40 000 image is refused **before** being decoded |
| Re-encodes everything | which is what removes EXIF — GPS coordinates included — and neutralises a file that is both an image and a script |
| Never upscales | a 1200 px source produces a 1200 px variant, not a 1920 px one stretched |
| Caps the source | no variant exceeds `max_source_width`; a 8000 px phone photo is not a web asset |
| Flattens transparency for JPEG | otherwise a PNG logo becomes a black rectangle |

## Store the variants, not the upload

Every file the deriver writes has been re-encoded and stripped. The original
upload has not: it may still carry EXIF. **Keep the widest variant as your
archive copy and delete the temporary upload** — otherwise the GPS coordinates
you removed from the page are still sitting in `var/`.

## Cost

Measured on a 2000×1500 source, four widths, two formats: **about one second**
for eight files, and 0.54 s for twelve files from a 1024 px source. Deriving
during the upload is fine for a handful of sizes. Above that, or for very large
sources, put the name in `queue` and let `wispr/queue` do the work: the job
reopens the temporary file, derives, and deletes it.

## Errors

| Code | Meaning | Fix |
|---|---|---|
| `E_IMAGE_UNREADABLE` | the file cannot be read | check `upload_max_filesize` and the form's `MAX_FILE_SIZE` |
| `E_IMAGE_NOT_IMAGE` | `getimagesize()` returned nothing | the file is not an image, whatever its name says |
| `E_IMAGE_TYPE` | the types are jpg, png, webp, gif, avif | convert before uploading |
| `E_IMAGE_TOO_LARGE` | above `max_pixels` | resize before uploading |
| `E_IMAGE_DECODE` | not decodable by ImageMagick | re-save it from an editor |
| `E_IMAGE_WRITE` | the output directory is not writable | check permissions on the media directory |

## Requirements

`ext-imagick`, built against ImageMagick 7, with AVIF support. Check both in one
command:

```bash
php -r 'echo Imagick::queryFormats("AVIF") ? "avif: yes" : "avif: no", PHP_EOL;'
```

If AVIF is missing, set `'avif' => false` and the package produces WebP and JPEG
only — nothing else changes.
