---
title: Validation
description: Rules, messages, and why an unknown rule is an error.
---

# Validation

```php
$errors = $validator->validate(
    ['startsAt' => $request->post['startsAt'] ?? null],
    ['startsAt' => ['required', 'string', 'date']],
);

if (!$errors->isEmpty()) {
    // $errors->all() is field => list of messages
}
```

`Validator` is a plain object with no static state. Inject it; the container
builds it because it has no constructor arguments.

## Rules

- `required` — present. `0` and `false` are values, `null`, `''` and `[]` are not
- `string`, `int`, `float`, `bool` — types; `int` accepts `"42"` but not `"4.2"`
- `email` — `filter_var` with `FILTER_VALIDATE_EMAIL`
- `date` — ISO 8601 date and time, not just a date
- `min:N`, `max:N` — characters, so they apply to strings
- `in:a,b,c` — one of the listed values
- `confirmed` — equals the sibling field `<name>_confirmation`

## An unknown rule throws

A rule name the framework does not know raises `UnknownRule` when the rules are
read. It is never a quiet `true`.

That is the whole point of this module: the legacy validator returned `true` for
anything it did not recognise, so a typo in `required` validated everything. A
validator that fails open is worse than no validator, because it is trusted.

## Messages

One message per field, and the field name is humanised: `startsAt` and
`starts_at` both read as "Starts at". The message never contains the raw field
name, which reads like a bug to whoever sees it.
