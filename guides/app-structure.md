---
title: App structure
description: One folder per feature, and the five steps of the front controller.
---

# App structure

```
myapp/
├── boot.php                 autoload + scan
├── autoload.php             the PSR-4 loader
├── app.map.php              compiled, committed
├── app/
│   ├── Home/
│   │   ├── HomeController.php
│   │   └── home.latte
│   └── Shared/
│       ├── View.php
│       └── layout.latte
├── public/
│   ├── index.php
│   └── style.css
├── var/
│   └── sessions/
└── bin/
    └── wispr
```

## Why by feature

`app/Home/` holds the route, the form handling and the template of one feature.
Not because it looks tidy — because of what it makes mechanical:

- **Deleting a feature is one folder.** `rm -rf app/Home`, then `wispr map`.
- **Coupling becomes visible.** When `Home` uses something from `Booking`, it is
  an import between two folders, which a reader sees.
- **An agent reads one folder.** Asked to change a page, it reads three files
  instead of scanning a directory of two hundred controllers.

The cost is real and accepted: shared things need a home, and `app/Shared/`
becomes a dumping ground unless you decide what may enter it.

## The two lists in boot.php

```php
return [
    'autoload' => [
        'App\\' => __DIR__ . '/app/',
        'Wispr\\' => dirname(__DIR__, 2) . '/src/',
    ],
    'scan' => [
        'App\\' => __DIR__ . '/app/',
    ],
];
```

`autoload` is everything the code may reference. `scan` is what `wispr map`
reads for attributes: the application only. Keeping the framework out of `scan`
means editing the kernel does not invalidate the application's map.

## The front controller, in five steps

```php
$path = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);

// 1. a file that exists is handed back to the dev server
if (is_file(__DIR__ . $path)) {
    return false;
}

require dirname(__DIR__) . '/autoload.php';

// 2. the session, lazily; nothing touches the disk until it is used
$session = Session::load($_COOKIE[Session::COOKIE] ?? null, new FileStore($root . '/var/sessions'));

// 3. CSRF, before any handler, so no route can forget it
(new Csrf($session))->guard($request);

// 4. dev discovers, production reads the committed map and verifies it
$kernel = Kernel::discover($boot['scan']);

// 5. handle, save, send
$kernel->handle($request)->send();
```

That is the whole wiring. There is no bootstrap class, no service provider list,
no configuration file to learn.
