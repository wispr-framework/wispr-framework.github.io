---
title: Console
description: Four framework commands, and how to add your own.
---

# Console

## The framework commands

- `wispr map [--check]` — compile the attributes into `app.map.php`
- `wispr describe [--json]` — the whole surface of the app, routes and commands
- `wispr explain CODE` — what a failure means and how to fix it
- `wispr serve [addr]` — start the development server

Everything else is a command the map discovered. There is no `list`, no
completion, no third command runner: the CLI you have is the CLI your code
declares.

## Writing one

```php
final class BookingReminder implements Command
{
    #[ConsoleCommand(name: 'booking:remind', description: 'Queue the reminders')]
    public function run(Args $args, Output $output): int
    {
        $days = (int) ($args->option('days') ?? '1');
        $output->line("{$days} day(s)");

        return 0;
    }
}
```

Then `wispr map`, and `wispr booking:remind --days 3` works. The `int` return is
the exit code: 0 for success, anything else for a failure a script can see.

## Arguments

`Args` is parsed once and handed to the command:

- `--name=value` and `--name value` both set an option
- `--flag` alone is a boolean, `flag()` reads it
- bare tokens are positional, `argument(0)` reads them
- `--` stops option parsing, so a value starting with a dash still arrives

## Output, not echo

`output->line()` writes to stdout, `output->error()` to stderr. A command that
writes to its `Output` is testable without capturing the process streams, which
is why the demo command has a test and not a manual check.

## A command without arguments

If the method takes nothing, the attribute is enough: the kernel calls it as is.
`Command` is the contract you take when you want input, output, or an exit code.
