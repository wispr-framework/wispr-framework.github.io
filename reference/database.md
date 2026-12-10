---
title: Database
description: PDO connections, a bound-value query builder, schema changes and migrations, without an ORM.
---

# Database

`wispr/database` is an optional package: one connection wrapper, one query
builder, one schema builder, one migrator. It adds no runtime dependency — PDO
is part of PHP — and it never becomes a model layer.

```php
$db = Connection::sqlite(__DIR__ . '/storage/app.sqlite');

$booking = $db->table('bookings')
    ->where('reference', 'BK-1042')
    ->first();
```

## Why there is no ORM

An ORM makes three promises, and this framework needs none of them.

- **A model class per table.** It looks like the domain, but it is a row with
  methods. The moment a booking has behaviour, the model and the table start
  disagreeing, and the mapping code becomes the application.
- **Lazy loading.** A loop over twenty bookings runs twenty-one queries. The
  cost is invisible in the code that triggers it, which is why every team
  eventually bans it by convention.
- **An identity map and a unit of work.** They are the right answer to a problem
  that appears only when objects are long-lived. A request-scoped repository
  does not have that problem.

A repository is a plain class the application writes. It takes the `Connection`
in its constructor, runs the queries it needs, and returns arrays or its own
value objects. Nothing in the database package knows what a Booking is, and that
is the point: the SQL is in one readable place per aggregate, not spread across
annotations and magic finders.

### Is that final?

Two different promises hide in that question, so here are two different answers.

**Final:** the kernel will never contain an ORM, `wispr/database` will never turn
into one, and this query builder will never gain lazy loading or a hidden query.
Those are the parts that make a small framework predictable, and they are not
negotiable.

**Open:** an ORM could exist one day as its own package — `wispr/orm` — built on
the same `Connection`, installed by the applications that want it, required by
nothing else. It would not be part of this package, and the day it exists, the
rules above would still apply to it: explicit loads, no query triggered by
reading a property, no static `find()`.

The distinction matters because "no ORM" is a design decision about *this*
package, not a rule imposed on everyone who uses the framework.

## The API in short

### Connection

```php
Connection::sqlite(string $path = ':memory:');
Connection::mysql(string $dsn, string $user, string $password);
Connection::pgsql(string $dsn, string $user, string $password);
Connection::open(string $dsn, ?string $user = null, ?string $password = null, array $options = []);
```

`mysql()` and `pgsql()` accept the DSN with or without its `mysql:`/`pgsql:`
prefix. `open()` requires the prefix because it is how the driver is detected.
An unrecognised prefix throws `E_SQL_DRIVER` before PDO is constructed. The
matching PDO driver (`pdo_sqlite`, `pdo_mysql`, `pdo_pgsql`) must be enabled;
the package does not bundle one.

The wrapper forces three PDO flags and does not let an options array weaken
them: `ERRMODE_EXCEPTION`, `FETCH_ASSOC`, and `EMULATE_PREPARES = false`. The
last one is not a performance tune-up: emulated prepares interpolate values
client-side, which is exactly the property this package exists to remove.

```php
$db->pdo();                       // the underlying PDO, for tooling and tests
$db->driver();                    // 'sqlite', 'mysql' or 'pgsql'
$db->table('bookings');           // Query
$db->schema();                    // Schema
$db->transaction($fn);            // mixed
$db->quoteIdentifier('bookings'); // '"bookings"' or '`bookings`'
```

`transaction($fn)` calls `$fn($db)`, commits on return, rolls back on any
throwable, and rethrows the original exception. A nested call does not open a
second transaction — PDO cannot — it creates a savepoint inside the open one, so
a nested failure can be undone while the outer work survives.

### Query

Built only by `Connection::table()`. A table name is validated and quoted when
the builder is created; every column is validated when it is passed.

| Method | Result |
|---|---|
| `select(string ...$columns)` | `self`; no arguments means `*` |
| `where(string $column, mixed $value)` | `self`; always `=`, `null` becomes `IS NULL` |
| `whereIn(string $column, array $values)` | `self`; an empty list matches nothing |
| `orderBy(string $column, SortDirection $direction = SortDirection::Ascending)` | `self` |
| `limit(int $limit, int $offset = 0)` | `self` |
| `get()` | `list<array<string, mixed>>` |
| `first()` | `array<string, mixed>|null` |
| `count()` | `int`; ignores `limit`, `offset` and `orderBy` |
| `pluck(string $column)` | `list<mixed>` |
| `insert(array $values)` | `int`, `lastInsertId()` |
| `insertMany(array $rows)` | `int`, affected rows |
| `update(array $values)` | `int`, affected rows |
| `delete()` | `int`, affected rows |

`SortDirection` is the PHP 8.6 enum, not a string and not a boolean:
`orderBy('starts_at', SortDirection::Descending)`. There is no way to pass
`"ASC"` from a request into a query.

The builder is reusable. `get()` does not consume a cursor or cache a statement;
it builds and runs the SQL again, so rows inserted after the first read are
visible to the same object.

### Schema and Table

```php
$schema->create('bookings', static function (Table $table): void {
    $table->id();
    $table->string('reference', 40);
    $table->text('note')->nullable();
    $table->integer('seats')->default(1);
    $table->unique('reference');
    $table->index('seats');
});

$schema->has('bookings');
$schema->dropIfExists('bookings');
```

Table methods: `id()`, `string($name, $length = 255)`, `text()`, `integer()`,
`boolean()`, `timestamp()`, `timestamps()`, `nullable()`, `default($value)`,
`unique(...$columns)`, `index(...$columns)`.

`nullable()` and `default()` apply to the column just declared. `default()`
takes a literal value, never an SQL expression: it is quoted or rendered as a
number, so `default('CURRENT_TIMESTAMP')` is the string, not the function.
`id()` is
`INTEGER PRIMARY KEY AUTOINCREMENT` on SQLite, `BIGINT UNSIGNED AUTO_INCREMENT
PRIMARY KEY` on MySQL, and `BIGSERIAL PRIMARY KEY` on PostgreSQL. `timestamps()`
adds nullable `created_at` and `updated_at`; it does not fill them, because the
clock belongs to the application, not to the schema.

There is no alter-table grammar in v1. A change of shape is a new migration.

### Migrator

```php
$migrator = new Migrator($db, __DIR__ . '/migrations');

$migrator->pending();       // list<string>, filename order
$migrator->applied();       // list<string>, oldest first
$migrator->migrate();       // list<string> applied by this call
$migrator->rollback(1);     // list<string> rolled back, newest first
```

A migration file returns two closures and is applied in filename order:

```php
return [
    'up' => static function (Connection $db): void { /* ... */ },
    'down' => static function (Connection $db): void { /* ... */ },
];
```

The ledger is the `schema_migrations` table: `migration` (primary key) and
`applied_at`. A migration is recorded inside the same transaction as its `up()`.
On SQLite and PostgreSQL that is atomic, DDL included. MySQL commits DDL
implicitly, so a migration that fails after `CREATE TABLE` can leave the table
behind even though no ledger row was written; make such a migration safe to
re-run, or drop the table by hand before retrying. `rollback()` with nothing
applied throws `E_NOTHING_TO_ROLLBACK`; asking for five steps when two are left
rolls back two.

### Errors

Failures the package itself detects are a `Wispr\Database\DatabaseError` (a
`RuntimeException`) with a stable `errorCode` and a `fix` string:

| Code | Meaning | Fix |
|---|---|---|
| `E_SQL_IDENTIFIER` | a table or column name failed `^[A-Za-z_][A-Za-z0-9_]*$` | use plain ASCII identifiers; the builder quotes them |
| `E_SQL_DRIVER` | the DSN prefix is not sqlite, mysql or pgsql | fix the DSN |
| `E_MIGRATION_FAILED` | `up()`/`down()` threw, or the file shape is wrong | fix the migration and run again |
| `E_NOTHING_TO_ROLLBACK` | no applied migration is left | check `applied()` first |

Errors raised by the driver itself — a unique violation, a missing column —
arrive unchanged as `PDOException`. Only the application knows whether a
duplicate reference is a bug or a business rule, so the package does not decide
for it.

## A complete example

Two files: one migration, and the script that connects, migrates and queries.
Create `storage/` and `migrations/` first.

`migrations/2026_12_08_000001_create_bookings.php`:

```php
<?php

declare(strict_types=1);

use Wispr\Database\Connection;
use Wispr\Database\Table;

return [
    'up' => static function (Connection $db): void {
        $db->schema()->create('bookings', static function (Table $table): void {
            $table->id();
            $table->string('reference', 40);
            $table->string('guest');
            $table->integer('seats')->default(1);
            $table->timestamp('starts_at');
            $table->text('note')->nullable();
            $table->timestamps();
            $table->unique('reference');
            $table->index('starts_at');
        });
    },
    'down' => static function (Connection $db): void {
        $db->schema()->dropIfExists('bookings');
    },
];
```

`app.php`:

```php
<?php

declare(strict_types=1);

use Wispr\Database\Connection;
use Wispr\Database\Migrator;

require __DIR__ . '/vendor/autoload.php';

$db = Connection::sqlite(__DIR__ . '/storage/app.sqlite');

$migrator = new Migrator($db, __DIR__ . '/migrations');
$migrator->migrate();

$id = $db->table('bookings')->insert([
    'reference' => 'BK-1042',
    'guest' => 'Ada Lovelace',
    'seats' => 2,
    'starts_at' => '2026-12-10 09:00:00',
]);

$db->table('bookings')->insertMany([
    [
        'reference' => 'BK-1043',
        'guest' => 'Grace Hopper',
        'seats' => 4,
        'starts_at' => '2026-12-09 14:00:00',
    ],
    [
        'reference' => 'BK-1044',
        'guest' => 'Alan Turing',
        'seats' => 2,
        'starts_at' => '2026-12-11 18:30:00',
    ],
]);

$booking = $db->table('bookings')->where('reference', 'BK-1042')->first();

$seated = $db->table('bookings')
    ->select('reference', 'guest', 'starts_at')
    ->whereIn('seats', [2, 4])
    ->orderBy('starts_at', SortDirection::Descending)
    ->limit(20)
    ->get();

$db->transaction(static function (Connection $db) use ($id): void {
    $db->table('bookings')->where('id', $id)->update(['seats' => 3]);
    $db->table('bookings')->insert([
        'reference' => 'BK-1045',
        'guest' => 'Edsger Dijkstra',
        'seats' => 1,
        'starts_at' => '2026-12-12 08:00:00',
    ]);
});

$count = $db->table('bookings')->count();
$references = $db->table('bookings')->orderBy('reference')->pluck('reference');
```

## Security rules

These are the contract, not implementation notes.

1. **Identifiers have a fixed shape.** Every table and column name is checked
   against `^[A-Za-z_][A-Za-z0-9_]*$` and quoted per driver: `"name"` on SQLite
   and PostgreSQL, `` `name` `` on MySQL. A name that does not match throws
   `E_SQL_IDENTIFIER` before any SQL is prepared. `bookings; DROP TABLE bookings`
   is refused, and the table is still there afterwards.
2. **Values are always bound.** No value is concatenated into SQL, ever. Quotes,
   newlines and emoji round-trip unchanged; the driver never parses them as
   syntax.
3. **No raw SQL, by design.** There is no `whereRaw()`, `selectRaw()`, `exec()`
   or string-query method. If a caller can pass a string into SQL, the package
   failed. The only free-form SQL in the package is internal, constant DDL.
4. **The operator is not a parameter.** `where()` means `=`, `whereIn()` means
   `IN`, and `null` means `IS NULL`. There is no third argument to smuggle
   `<`, `LIKE` or `OR 1=1` through.
5. **Sort direction is an enum.** `orderBy()` takes `SortDirection`, so a query
   string cannot choose the SQL keyword.

`Connection::pdo()` is public for tooling, tests and the rare repository that
needs a report query the builder cannot express. That code is outside the
package's guarantee: it is the application choosing to write SQL, not the
builder handing it a string.

## Identifiers

An application that does not want an auto-incrementing integer can generate its
own keys. Two column types and two generators, and nothing else:

```php
use Wispr\Database\Ulid;
use Wispr\Database\Uuid;

$db->schema()->create('events', static function ($table): void {
    $table->uuid('id');      // CHAR(36), UUID on PostgreSQL
    $table->ulid('stream');  // CHAR(26)
});

$db->table('events')->insert([
    'id' => Uuid::v7(),          // time-ordered, index-friendly
    'stream' => Ulid::generate(), // 26 characters, also time-ordered
]);
```

**Prefer `Uuid::v7()`.** Its first 48 bits are a millisecond timestamp, so the
values sort in creation order — which is what a primary-key index wants. `v4()`
is random and stays available for identifiers that must not reveal when the row
was written.

**A ULID is the same trade, sharper**: 26 Crockford base32 characters, no
dashes, and the creation time readable by anyone who sees the value.

Both are stored as text, not `binary(16)`: a query, a log line and a support
request stay readable without a conversion, and 20 bytes per row is a price worth
paying for that.

## Altering a table that already has rows

A migration that creates a table is easy. The one that runs against production is
not, so the grammar is three operations and no more:

```php
return [
    'up' => static function (Connection $db): void {
        $db->schema()->alter('users', static function (AlterTable $t): void {
            $t->string('email', 190)->nullable();
            $t->unique('email');
            $t->drop('legacy_column');
        });
    },
    'down' => static function (Connection $db): void {
        $db->schema()->alter('users', static function (AlterTable $t): void {
            $t->drop('email');
        });
    },
];
```

Two mistakes are refused **before** any SQL is sent, because both are silent data
loss on a live table:

- a `NOT NULL` column with no default — existing rows have no value for it, and
  MySQL would quietly invent `''`;
- an alteration that changes nothing.

A column added later is rendered by the same code as a column created with the
table (`ColumnSql`), so a fresh install and a migrated database cannot end up with
different types.

## What it deliberately does not do

- **No ORM.** No model classes, no ActiveRecord, no static `find()`, no lazy
  loading, no identity map, no change tracking. A repository is a class you
  write.
- **No relationships.** No `hasMany`, no eager loading, no join helper. Load the
  second aggregate with a second query, or write the join in a repository.
- **No rename, no type change, no constraint juggling.** `alter()` adds a
  column, drops one, and adds an index — the three operations that mean the same
  thing on SQLite, MySQL and PostgreSQL. Everything else is driver-specific, and a
  builder that pretends otherwise produces migrations that work on one engine.
- **No `GROUP BY`, `HAVING`, `UNION`, subqueries or joins** in the query
  builder. It covers row filters, ordering and pagination; the rest is a
  repository's job.
- **No table aliases or qualified names.** `bookings.reference` is not a valid
  identifier in v1, because accepting it would widen the grammar the security
  rule has to protect.
- **No connection pooling, retries or read/write splitting.** PDO opens a
  connection; the application decides its lifecycle.
- **No schema introspection beyond `has()`.** No column listing, no diffing, no
  "generate a migration from the models" — there are no models.
