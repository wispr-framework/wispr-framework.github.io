---
title: Quarry
description: An explicit data mapper — you take the blocks you need, and reading an object never queries.
---

# Quarry

`wispr/quarry` is an optional package. It maps rows to objects, and it refuses the
three mechanisms that make an ORM surprising: lazy loading, an identity map, and
a unit of work.

> A quarry is where stone is extracted. It does not build the house.
>
> The database is a quarry: you go there, you take the blocks you need, and you
> carry them back yourself. Reading an object never sends a truck to fetch more.
> `->with('event')` is the trip; the property is what you already have in your
> hands.

The rule a reader, a `grep` or an agent can check: **if the line does not say
`with`, nothing was loaded.**

## An entity

```php
use Wispr\Quarry\{BelongsTo, Column, Entity, HasMany, Id};

#[Entity('events')]
final readonly class Event
{
    public function __construct(
        #[Id] public int $id,
        public string $name,
        #[HasMany(Gift::class, 'event_id')] public array $gifts = [],
    ) {
    }
}

#[Entity('gifts')]
final readonly class Gift
{
    public function __construct(
        #[Id] public int $id,
        public string $name,
        #[Column('price_cents')] public int $priceCents = 0,
        #[Column('event_id')] public ?int $eventId = null,
        #[BelongsTo(Event::class, 'event_id')] public ?Event $event = null,
    ) {
    }
}
```

No base class, no `extends Model`, no `__get`. A property without an attribute is
a column named in snake_case.

The foreign key is **its own property** (`eventId`), separate from the relation
(`event`). That is what lets you read the key without loading the object.

## Reading

```php
$gifts = new Repository($pdo, Gift::class);

$all     = $gifts->all()->orderBy('created_at', 'desc')->limit(20)->get();
$one     = $gifts->find(42);               // ?Gift
$matching = $gifts->all()->where('name', 'Cast-iron pan')->first();
$total   = $gifts->all()->count();
```

`where()` and `orderBy()` take **property names**, never column names: the mapping
is the only place a column is named.

## Relations

```php
$gifts->all()->with('event')->get();     // one extra query, for every row
$events->all()->with('gifts')->get();    // same, in the other direction
```

- `BelongsTo` loads the target by its id: `WHERE id IN (…)`.
- `HasMany` loads the children by their foreign key: `WHERE event_id IN (…)`, then
  groups them in PHP.
- Twenty rows cost **two** queries. Not twenty-one.
- Without `with()`, a `BelongsTo` is `null` and a `HasMany` is `[]`. Never a handle
  that queries when you touch it.

## Writing

There is no cascade, and that is a decision rather than an omission.

```php
$eventId = $events->insert(['name' => 'Christmas 2026']);
$gifts->insert(['name' => 'Cast-iron pan', 'priceCents' => 4500, 'eventId' => $eventId]);

$gifts->update($id, ['name' => 'Cast-iron skillet']);
$gifts->delete($id);

$gifts->insertMany([
    ['name' => 'Mug', 'priceCents' => 900, 'eventId' => null],
    ['name' => 'Torch', 'priceCents' => 1200, 'eventId' => null],
]);   // one statement
```

A cascade save writes rows you did not name, in an order you did not choose, and
can resurrect an object deleted elsewhere. So a graph is written by naming each
row, inside a transaction you control:

```php
$gifts->transaction(function () use ($events, $gifts, $order) {
    $eventId = $events->insert(['name' => $order->title]);

    foreach ($order->lines as $line) {
        $gifts->insert(['name' => $line->name, 'priceCents' => $line->cents, 'eventId' => $eventId]);
    }
});
```

Everything commits or nothing does. A nested call becomes a savepoint, so a step
that fails can be rolled back without losing the outer work.

When the shape is exactly "a parent and its children", the transaction above is
one call:

```php
$events->insertWith(
    ['name' => 'Christmas 2026'],
    ['gifts' => [
        ['name' => 'Cast-iron pan', 'priceCents' => 4500],
        ['name' => 'Wool scarf', 'priceCents' => 2900],
    ]],
);   // returns the new event id
```

The key `'gifts'` is the declaration: the package fills `event_id` because you
named the relation, not because it guessed one. Nothing is guessed, and every
relation is checked **before** anything is written, so a typo cannot leave half a
graph in the table. Anything the shape cannot express — a condition, a computed
value, a different order — goes back to `transaction()`.

## Refusals

| Code | When |
|---|---|
| `E_ORM_NOT_ENTITY` | the class has no `#[Entity]` |
| `E_ORM_NO_ID` | no property is marked `#[Id]` |
| `E_ORM_UNKNOWN_COLUMN` | `where()` or `orderBy()` names a property that does not exist |
| `E_ORM_UNKNOWN_RELATION` | `with()` names something that is not a relation |
| `E_ORM_FK_PROPERTY` | a relation's foreign key is not exposed as a property |
| `E_ORM_BAD_IDENTIFIER` | a table or column name that could carry SQL |
| `E_ORM_BAD_ORDER` | an order direction other than `asc` or `desc` |
| `E_ORM_HYDRATE` | a column value cannot be cast to the property type |
| `E_ORM_UNEVEN_ROWS` | `insertMany()` rows with different columns |

## What it does not do

- **No identity map.** Two `find()` calls give two objects. There is no hidden
  shared instance to mutate by accident.
- **No unit of work.** Nothing is written until you call `insert()`, `update()` or
  `delete()`.
- **No schema generation from entities.** Migrations stay files; the entity
  describes the mapping, never the DDL.
- **No inheritance mapping.** Two tables, two entities.
- **No writes through a relation.** `HasMany` loads; it never writes. See the
  transaction above.

An application that needs proxies, cascades, mapping inheritance and a mature
ecosystem should use Doctrine. Quarry is for code where a query you did not write
is a bug.
