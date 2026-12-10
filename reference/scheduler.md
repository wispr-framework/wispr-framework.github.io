---
title: Scheduler
description: Cron expressions, a schedule you can read, and one line in the system crontab.
---

# Scheduler

`wispr/scheduler` answers one question: *what is due at this minute?* It does not
start daemons, and it does not sleep. One crontab entry calls it every minute.

```php
use Wispr\Scheduler\{Cron, Runner, Schedule};

$schedule = new Schedule();
$schedule->add('prices', Cron::hourly(), fn () => $prices->checkAll());
$schedule->add('purge', Cron::dailyAt('03:30'), fn () => $gifts->purge(30));

(new Runner($schedule, __DIR__ . '/../var/run/scheduler.lock'))->run(new DateTimeImmutable());
```

And in `bin/wispr`, a command that wraps those three lines:

```
* * * * * cd /home/site/app && php bin/wispr schedule:run >> /home/site/log/scheduler.log 2>&1
```

## Expressions

Five fields, the cron you already know:

| Field | Values |
|---|---|
| minute | 0-59 |
| hour | 0-23 |
| day of month | 1-31 |
| month | 1-12 |
| day of week | 0-6, where 0 **and** 7 are Sunday |

`*`, `5`, `1-5`, `*/15`, `8-18/2`, and lists `9,18` all work. Six fields (with
seconds) are refused: a task that needs sub-minute precision is a loop, not a
schedule.

The helpers name the common cases so a schedule reads like a list of intentions:

| Helper | Expression |
|---|---|
| `Cron::everyMinute()` | `* * * * *` |
| `Cron::everyFiveMinutes()` | `*/5 * * * *` |
| `Cron::hourly()` | `0 * * * *` |
| `Cron::hourlyAt(15)` | `15 * * * *` |
| `Cron::dailyAt('03:30')` | `30 3 * * *` |
| `Cron::weeklyOn(1, '09:00')` | `0 9 * * 1` |
| `Cron::monthlyOn(1, '00:00')` | `0 0 1 * *` |

## Never twice at once

The runner takes an exclusive lock on a file before running anything. A second
process that starts while the first is still working throws `E_SCHEDULE_RUNNING`
instead of running the same purge twice — which is exactly what happens when a
task outlives its minute.

A failing task is logged and does not stop the others:

```php
$runner = new Runner($schedule, $lockFile, function (string $name, ?Throwable $error): void {
    error_log($error === null ? "{$name}: ok" : "{$name}: {$error->getMessage()}");
});
```

`$runner->failures()` lists what failed, in order.

## Testing a schedule

Nothing sleeps: `due()` takes the moment as an argument.

```php
$schedule->due(new DateTimeImmutable('2026-12-10 03:30:00'));  // the purge
$schedule->due(new DateTimeImmutable('2026-12-10 14:17:00'));  // nothing
```

## Running it

**A VM, a VPS, a container** — the one crontab line above, plus `systemd` for the
queue worker if you have one:

```ini
# /etc/systemd/system/wispr-worker.service
[Unit]
Description=Wispr queue worker
After=network.target

[Service]
User=www-data
WorkingDirectory=/home/site/app
ExecStart=/usr/bin/php bin/wispr queue:work --once
Restart=always

[Install]
WantedBy=multi-user.target
```

`Restart=always` is the supervisor: crash, restart. `--once` makes each run
bounded, so a stuck job cannot hold the worker forever.

**Shared hosting** usually gives you one thing: a crontab (often through the
control panel) — which is enough for the scheduler, since it is a single line.
It usually gives you **no** long-running process, so `systemd` is out of reach.
The workaround is the same command with `--once`, called every minute by cron
instead of being kept alive: a job waits up to a minute, which is fine for a
newsletter and not fine for a queue that must drain in seconds.

| | Scheduler | Queue worker |
|---|---|---|
| VPS / VM / container | 1 crontab line | systemd, long-running |
| Shared hosting | 1 crontab line | `queue:work --once` per minute, or nothing |

## Pricing checks, politely

A price job hits other people's servers on your behalf. Three rules that keep it
polite, and keep you unblocked:

1. **Only what has a URL**, and never the same link twice in a day.
2. **One request per domain every few seconds**, not a burst of two hundred.
3. **Store `checked_at` and `last_price`**: a job that did nothing is still
   information, and it stops the next run from re-fetching.

## Refusals

| Code | When |
|---|---|
| `E_SCHEDULE_EXPRESSION` | not five fields, a word, a value out of range |
| `E_SCHEDULE_TIME` | a clock that is not `HH:MM` |
| `E_SCHEDULE_RANGE` | a day or minute outside its range |
| `E_SCHEDULE_DUPLICATE` | two tasks with the same name |
| `E_SCHEDULE_LOCK` | the lock file cannot be created or opened |
| `E_SCHEDULE_RUNNING` | another run still holds the lock |
