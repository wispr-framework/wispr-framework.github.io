---
title: Queue
description: A small PDO-backed job queue: store a job, pull it, run it, retry on failure.
---

# Queue

`wispr/queue` is an optional package for work that must not happen inside the
request that caused it: sending a welcome mail, rendering a thumbnail, calling a
slow third party. One table, one worker, two storages.

```php
$storage->push('mail.welcome', ['to' => 'ada@example.com']);

// later, from a console command or cron
(new Worker($storage, $handlers))->work(25);
```

The PDO storage writes into a `jobs` table. The in-memory storage keeps the same
jobs in a PHP array, for tests and for a single-request demo.

## Why a queue

A request has a budget measured in milliseconds. An SMTP server that takes
eight seconds is not an error the user can do anything about, but it is eight
seconds they wait for. A queue turns that wait into a row and returns.

The other half is scheduling. A reminder that must go out tomorrow has nowhere
to wait inside a request-scoped process: a queue row with `available_at` is
where it waits, and a worker run by cron is what picks it up.

```php
$storage->push('mail.reminder', ['booking' => 1042], delaySeconds: 86400);
```

## A deliberate boundary: PDO, not `wispr/database`

The queue talks to PDO directly. It does not require `wispr/database`, does not
import its `Connection`, and does its own driver dispatch and DDL.

That is the point. A worker is a long-running command that may run on a box
where the application's database package is not installed; making the queue
depend on it would make the dependency graph a web. `wispr/database` is still
the natural way to build the rest of the app, and passing its `pdo()` into
`PdoStorage` is supported — the queue just never asks for the package.

## Install

```bash
composer require wispr/queue
```

The package has no runtime dependency beyond PHP and PDO. The matching PDO
driver (`pdo_sqlite`, `pdo_mysql`, `pdo_pgsql`) must be enabled.

## API

### Job

An immutable value, always produced by `reserve()`; `id()` is null only for a
job an application constructed itself.

```php
$job->id();          // ?int
$job->name();        // string
$job->payload();     // array<string, mixed>
$job->attempts();    // int, the attempt currently running, starting at 1
$job->maxAttempts(); // int
$job->queue();       // string
```

### Storage

```php
interface Storage
{
    public function push(
        string $name,
        array $payload,
        int $delaySeconds = 0,
        string $queue = 'default',
        int $maxAttempts = 3,
    ): string;

    public function reserve(string $queue = 'default'): ?Job;
    public function ack(Job $job): void;
    public function fail(Job $job, string $reason): void;
    public function release(Job $job, int $delaySeconds = 0): void;
    public function size(string $queue = 'default'): int;
    public function purge(string $queue = 'default'): int;
}
```

| Method | What it does |
|---|---|
| `push()` | Stores a job and returns its id as a string; `delaySeconds` postpones availability, `queue` picks a lane, `maxAttempts` bounds retries |
| `reserve()` | Claims the oldest available job, increments its attempt count, or returns null |
| `ack()` | Deletes a finished job |
| `fail()` | Marks a job permanently failed and records the reason |
| `release()` | Puts a reserved job back, available after `delaySeconds` |
| `size()` | Counts jobs a worker could reserve now: not reserved, not failed, delay elapsed |
| `purge()` | Deletes every job in a queue, failed ones included, and returns the count |

`queue` is just a string on the row. `mail`, `images` and `default` share one
table and one schema; a worker selects the lane it drains:

```php
$worker->work(25, 'mails');
```

Job names are 1–190 characters. Queue names are 1–64 letters, digits, dots,
dashes or underscores. A payload must be JSON-representable: scalars, null and
arrays of those. A resource cannot be encoded and `push()` refuses it; an object
is reduced to its public properties, so pass a plain array when the payload has
to arrive unchanged.

### PdoStorage

```php
$pdo = new PDO('sqlite:' . __DIR__ . '/storage/app.sqlite');
$storage = new PdoStorage($pdo);           // table: 'jobs' by default
$storage->migrate();                       // CREATE TABLE + index, safe to re-run
```

`migrate()` creates:

| Column | Type | Meaning |
|---|---|---|
| `id` | auto-increment integer | the job id |
| `name` | text | the handler key |
| `payload` | text | the JSON payload |
| `queue` | text | the lane, `default` by default |
| `attempts` | integer | reservations so far |
| `max_attempts` | integer | the retry budget |
| `available_at` | integer | Unix time before which the job is invisible |
| `reserved_at` | integer, nullable | when a worker claimed it |
| `failed_at` | integer, nullable | when it was given up on |
| `last_error` | text, nullable | the handler's message, or the missing-handler reason |

The table name is checked against `^[A-Za-z_][A-Za-z0-9_]*$` and quoted per
driver. It is the only caller-supplied identifier in the package; every value is
bound.

### InMemoryStorage

```php
$storage = new InMemoryStorage();
```

Same contract, same behaviour, no database. Use it in a test or when a script
must queue and drain work before the response. Nothing survives the process;
that is what `PdoStorage` is for.

### Worker

```php
$worker = new Worker($storage, $handlers, $onFailure);

$ran = $worker->work(25);          // default queue
$ran = $worker->work(25, 'mails'); // one lane
```

`$handlers` maps a job name to `callable(array $payload): void`. `work()` pulls
and runs at most `$maxJobs` jobs, oldest first, and returns how many it pulled —
a retry counts again. It has no clock and no loop of its own: a command calls it
once, cron calls the command, the process exits.

The failure rules:

- A handler that throws does not stop the batch. The job is released for another
  attempt while `attempts() < maxAttempts()`; the same call may pick it up again.
- At `attempts() >= maxAttempts()` the job is marked failed with the exception
  message, and the next row is tried.
- A job name with no handler is failed immediately: a handler cannot appear
  while the process is running, so retrying it would only burn the budget.
- `$onFailure(new JobFailed($job, $reason))` is called once per abandoned job.
  It is the only notification; a worker that returns 0 has nothing left to say.

`JobFailed` exposes `$job` and `$reason`. `QueueError` carries a stable
`errorCode` and a `fix` for the failures the package detects itself:

| Code | Meaning |
|---|---|
| `E_QUEUE_TABLE` | the table name is not a plain SQL identifier |
| `E_QUEUE_DRIVER` | the PDO handle is not sqlite, mysql or pgsql |
| `E_QUEUE_PAYLOAD` | the payload is not JSON-representable |
| `E_QUEUE_ARGUMENT` | a name, queue, delay or attempt count broke its rule |
| `E_QUEUE_ROW` | a row disappeared between the claim and the read |

## A complete example

Two pieces: the command that drains the queue, and the handler it runs.

`app/Queue/WorkQueue.php`:

```php
<?php

declare(strict_types=1);

namespace App\Queue;

use PDO;
use Wispr\Console\Args;
use Wispr\Console\Command;
use Wispr\Console\Output;
use Wispr\Mail\MailerFactory;
use Wispr\Mail\Message;
use Wispr\Map\ConsoleCommand;
use Wispr\Queue\JobFailed;
use Wispr\Queue\Storage\PdoStorage;
use Wispr\Queue\Worker;

final class WorkQueue implements Command
{
    #[ConsoleCommand(name: 'queue:work', description: 'Run queued jobs')]
    public function run(Args $args, Output $output): int
    {
        $pdo = new PDO('sqlite:' . __DIR__ . '/../../storage/app.sqlite');
        $storage = new PdoStorage($pdo);
        $storage->migrate();

        $worker = new Worker(
            $storage,
            [
                'mail.welcome' => static function (array $payload): void {
                    MailerFactory::log(__DIR__ . '/../../storage/logs/mail.log')->send(
                        (new Message())
                            ->to((string) $payload['to'])
                            ->from('bookings@example.com', 'Bookings')
                            ->subject('Your booking')
                            ->text('Two seats on 10 December.'),
                    );
                },
            ],
            static function (JobFailed $failed) use ($output): void {
                $output->error(sprintf('job %s failed: %s', $failed->job->name(), $failed->reason));
            },
        );

        $ran = $worker->work((int) ($args->option('max') ?? '25'));
        $output->line("{$ran} job(s) run");

        return 0;
    }
}
```

The request that creates the account pushes the job instead of sending the mail:

```php
$storage = new PdoStorage(new PDO('sqlite:' . __DIR__ . '/../storage/app.sqlite'));
$storage->push('mail.welcome', ['to' => $user->email], 0, 'default');
```

Then `wispr queue:work --max=50` drains a batch. In production cron owns the
clock:

```cron
* * * * * cd /srv/app && php bin/wispr queue:work --max=50 >> storage/logs/queue.log 2>&1
```

Push and worker can also live in one script when the work is small and the
response can wait a few milliseconds:

```php
$storage = new InMemoryStorage();
$storage->push('thumbnail', ['path' => '/tmp/upload-1042.jpg']);

$worker = new Worker($storage, [
    'thumbnail' => static function (array $payload): void {
        // ... resize, synchronously, before the response
    },
]);

$worker->work();
```

## The concurrency guarantee

Two workers must never run the same job at the same time. The storage makes that
true per driver, not by luck:

- **SQLite** — `reserve()` opens `BEGIN IMMEDIATE` before selecting a candidate.
  That takes the database write lock, so two connections or two processes
  serialize at the claim: the second one sees the row already reserved. The test
  suite exercises this with two PDO handles on one file.
- **MySQL 8.0+ / PostgreSQL 9.5+** — `reserve()` opens a transaction, selects
  one candidate with `SELECT ... FOR UPDATE SKIP LOCKED`, and takes it with a
  conditional `UPDATE ... WHERE id = ? AND reserved_at IS NULL` inside the same
  transaction. A worker skips rows another worker has locked instead of
  blocking on them. MySQL before 8.0 has no `SKIP LOCKED`; the storage targets
  the current LTS.

What that guarantee does **not** cover: a worker that dies after reserving and
before calling `ack()` or `fail()`. Its row stays reserved forever, because
`reserve()` never reclaims a reservation on a timer. Delivery is therefore
**at-most-once after a crash**: no duplicate run, but no automatic second
attempt either. The row is visible — `reserved_at` is set, `failed_at` is null —
and an operator can requeue it deliberately:

```sql
UPDATE jobs SET reserved_at = NULL WHERE reserved_at IS NOT NULL AND failed_at IS NULL;
```

There is no visibility timeout and no heartbeat, because adding one changes the
contract from "never two workers" to "sometimes two workers, and the handler
must be idempotent". That trade belongs to an application that needs
at-least-once, not to this package.

`purge()` deletes reserved rows too. It is an operator tool, not a cleanup job:
never run it while a worker is draining the same queue.

## What it deliberately does not do

- **No Redis, SQS or AMQP driver.** The interface is small enough for a package
  to add one, but none ships here.
- **No priorities.** Jobs run oldest first within a queue. Separate lanes are
  the workaround, and they are explicit.
- **No recurring jobs.** A cron entry that pushes a job is the scheduling story;
  a queue is not a scheduler.
- **No backoff.** A retry is released with delay 0 and may run in the same
  `work()` call. `maxAttempts` bounds the number of tries, not the time between
  them.
- **No uniqueness or deduplication.** Pushing the same payload twice stores two
  rows. A unique index or a check before `push()` is the application's call.
- **No web dashboard, no command, no MCP tool.** The package is a library.
  `queue:work` is five lines in the application, where its database and its
  handlers already live.
- **No transactional outbox.** Pushing a job and writing a row in the same
  business transaction is possible only if both use the same PDO handle; the
  package does not coordinate it. Enqueue after commit, or accept the gap.
