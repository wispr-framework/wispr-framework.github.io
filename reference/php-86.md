---
title: PHP 8.6
description: What the kernel uses, what it will use, and what it deliberately ignores.
---

# PHP 8.6

8.6 is the floor of this framework, not a badge. The guard at the top of every
`boot.php` refuses an older binary before anything else loads, so a downgrade
fails with a sentence instead of a parse error three files later.

Using *every* feature of a release is not a goal. A feature earns its place when
it removes a bug, a dependency, or a line of code that could be written wrong.
The rest is decoration.

## What the kernel uses today

| Feature | Where | Why |
|---|---|---|
| `Uri\Rfc3986\Uri` and `UriType` | `Request::fromGlobals()` | A request target of `//evil.example/path` is a network-path reference, not a path. `getUriType()` tells the two apart without a regex, so the kernel can refuse the ambiguous ones. |
| Readonly property defaults | `Session\Cookie`, `HttpError`, `Map\ConsoleCommand` | The safe cookie flags — `Secure`, `HttpOnly`, `SameSite=Lax`, path `/` — are the default value of the property, so a caller cannot construct a cookie without them. |
| First-class callable syntax | map compiler, `Surface` | Passing `strtoupper(...)` compiles to a direct call instead of wrapping a closure, and 8.6 optimises `array_map()` with it into a loop. |
| `readonly` promoted properties, enums, `match`, `never` | throughout | The reason the kernel is readable at all. |

`apps/example/tests/php86.php` pins these: if the runtime loses one of them, the
suite fails by name before anything else runs.

## What we will adopt when the need arrives

- **`SortDirection`** — the moment `wispr/database` lands. `orderBy('starts_at',
  SortDirection::Descending)` instead of a string or a boolean, and a shape other
  libraries can accept without adapter code.
- **`Time\Duration`** — for the session lock TTL and the scheduler. A duration
  with nanosecond precision and no calendar units is exactly right for a timeout;
  `DateInterval` is not.
- **Partial function application** — for callbacks passed to `array_filter` and
  `array_map` in the compiler, where a `?` reads better than an arrow function.
- **`Uri\Rfc3986\UriBuilder`** — when the framework generates URLs, so assembly
  is not string concatenation.
- **`#[\Override]` on constants** — for package interfaces that pin constants.
- **JSON error locations** — the MCP server reports a parse error; pointing at the
  offset is one line better.

## What does not apply here

The polling API, TLS session resumption and 0-RTT, post-quantum sodium, the Intl
range formatter, `pack()` endianness modifiers, `ZipArchive::openString()`,
SNMP and SOAP additions. A secure-by-default HTTP kernel has no use for them, and
claiming otherwise would be cargo cult. When a package needs one — an event loop,
say — it depends on it there, not here.

## The rule

A new PHP feature is adopted with a test and a line of documentation in the same
commit, like any other capability. "Because it is new" is not a reason, and
neither is a feature list.
