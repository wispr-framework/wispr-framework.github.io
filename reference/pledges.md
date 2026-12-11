---
title: Pledges
description: Promises you can count — pledges against a target, with no money ever held by the application.
---

# Pledges

`wispr/pledges` records **promises**: who said they would pay how much toward a
gift, and what actually arrived.

It never moves money. That is not a limitation, it is the design: an application
that holds funds for other people is a payment service, with the licence,
the KYC and the disputes that come with it. An application that keeps a ledger of
promises is a wishlist.

```php
$pledges = new Pledges($pdo, minimumMinor: 500);

$pledges->pledge(targetId: 42, targetMinor: 10000, amountMinor: 1500, name: 'Marie');
$pledges->summary(42, 10000)->percent();   // 15
```

## The three states

| State | Who sets it | What it means |
|---|---|---|
| `pledged` | the contributor | "I will pay €15" — counts toward the bar, blocks nothing else |
| `paid` | the organiser | the money arrived, confirmed by hand |
| `cancelled` | either | the promise is withdrawn, and the amount is free again |

A pledge goes `pledged → paid` or `pledged → cancelled`, never backwards. The
transitions are `UPDATE … WHERE status = 'pledged'`, so two clicks cannot pay the
same promise twice.

## Rules that protect the arithmetic

- **A minimum** (€5 by default). Below that, the fixed part of a card fee costs
  more than it brings — and the package refuses rather than records a loss.
- **A cap.** A pledge may not exceed what is left; over-funding is a different
  feature, and silently accepting it makes the bar lie.
- **No pledge on a covered gift** → `E_PLEDGES_FULL`.
- **Integer cents everywhere.** A float never touches an amount.

## Offering the money is not this package's job

When the target is reached, the contributors still have to pay. Two honest paths:

1. **A person-to-person channel** — Wero, Revolut, a SEPA transfer with an EPC QR
   code. The organiser shares one channel, per list, visible only to the
   contributors of a gift after it is covered.
2. **A payment provider** — Stripe Connect, where the organiser is the merchant
   and does the KYC.

In both cases the application's part is the same: show the amount, wait for the
organiser to confirm, and never hold the funds.

## Confirming what arrived, without knowing who

The organiser confirms a gift's total, not a person's payment:

```php
$pledges->confirmTarget($giftId);   // every promise on that gift → paid
$pledges->findByToken($token);      // the contributor's own page
```

That is deliberate: a list owner who sees "Marie has not paid yet" has lost the
surprise the product exists to protect.

## Expiring the promises nobody honours

```php
// in a scheduled task, once a day
$pledges->expire(new DateTimeImmutable('-30 days'));
```

A promise that sits for a month is not a promise; withdrawing it frees the gift
for somebody who will actually pay.

## Wiring it

| Piece | Role |
|---|---|
| `wispr/scheduler` | runs `expire()` daily |
| `wispr/mail` | sends the individual "pay now" link, one per contributor |
| `wispr/quarry` | optional: reading the gifts the pledges point at |

The amount owed by each contributor is their own pledge, never a share of a
total: nobody should be surprised by a different number than the one they chose.

## Refusals

| Code | When |
|---|---|
| `E_PLEDGES_MINIMUM` | under the minimum |
| `E_PLEDGES_FULL` | the gift is already covered |
| `E_PLEDGES_OVER` | the amount exceeds what is left |
| `E_PLEDGES_TARGET` | no target |
| `E_PLEDGES_AMOUNT` | a non-positive amount |
| `E_PLEDGES_WRITE` | the row could not be written |
| `E_PLEDGES_READ` | the pledges could not be read |
| `E_PLEDGES_TABLE` | a table name that could carry SQL |
